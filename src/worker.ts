import { DurableObject } from 'cloudflare:workers';
import { MatchmakingEngine } from './utils/matchmaking.ts';

const MAX_WS_PAYLOAD_BYTES = 16 * 1024;
const WS_OPEN = 1;

function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function hashIp(salt: string, rawIp: string): Promise<string> {
  const encoded = new TextEncoder().encode(`${salt}:${rawIp}`);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest).slice(0, 8), (b) =>
    b.toString(16).padStart(2, '0')
  ).join('');
}

function shortPeerLabel(peerId: string): string {
  return `Stranger #${peerId.slice(0, 4).toUpperCase()}`;
}

function sendJson(ws: WebSocket | undefined, payload: Record<string, unknown>): void {
  if (!ws || ws.readyState !== WS_OPEN) return;
  ws.send(JSON.stringify(payload));
}

export class PaperboatHub extends DurableObject<Env> {
  private engine = new MatchmakingEngine();
  private sockets = new Map<string, WebSocket>();
  private ipSalt = randomHex(16);

  private broadcastOnlineCount(): void {
    const onlineCount = this.engine.getOnlineCount();
    const payload = JSON.stringify({ type: 'stats:update', onlineCount });
    for (const ws of this.sockets.values()) {
      if (ws.readyState === WS_OPEN) {
        ws.send(payload);
      }
    }
  }

  private handleMessage(clientId: string, ws: WebSocket, rawText: string): void {
    if (rawText.length > MAX_WS_PAYLOAD_BYTES) {
      ws.close(1009, 'Message too large');
      return;
    }

    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      sendJson(ws, { type: 'error', message: 'Invalid message payload.' });
      return;
    }

    const type = typeof msg.type === 'string' ? msg.type : '';

    if (type === 'ping') {
      sendJson(ws, { type: 'pong' });
      return;
    }

    if (type === 'queue:join') {
      const topics = Array.isArray(msg.topics)
        ? msg.topics.filter((t): t is string => typeof t === 'string')
        : [];
      const result = this.engine.enqueueRandom(clientId, topics);
      if (result.status === 'restricted') {
        sendJson(ws, {
          type: 'error',
          message: 'Your session has been temporarily restricted due to safety reports.',
        });
        return;
      }
      if (result.status === 'queued') {
        sendJson(ws, { type: 'queue:waiting' });
        return;
      }
      const { room, peerId } = result;
      sendJson(ws, {
        type: 'room:matched',
        roomId: room.roomId,
        mode: room.mode,
        sharedTopics: room.sharedTopics,
        peerLabel: shortPeerLabel(peerId),
        initiator: true,
      });
      sendJson(this.sockets.get(peerId), {
        type: 'room:matched',
        roomId: room.roomId,
        mode: room.mode,
        sharedTopics: room.sharedTopics,
        peerLabel: shortPeerLabel(clientId),
        initiator: false,
      });
      return;
    }

    if (type === 'queue:leave') {
      this.engine.removeFromQueue(clientId);
      return;
    }

    if (type === 'room:create') {
      const res = this.engine.createPrivateRoom(clientId);
      if (!res.ok) {
        sendJson(ws, { type: 'error', message: res.error });
        return;
      }
      sendJson(ws, {
        type: 'room:waiting',
        roomId: res.room.roomId,
        mode: 'private',
      });
      return;
    }

    if (type === 'room:join') {
      const roomId = typeof msg.roomId === 'string' ? msg.roomId.trim() : '';
      const res = this.engine.joinPrivateRoom(clientId, roomId);
      if (!res.ok) {
        sendJson(ws, { type: 'error', message: res.error });
        return;
      }
      if (!res.peerId) {
        sendJson(ws, {
          type: 'room:waiting',
          roomId: res.room.roomId,
          mode: 'private',
        });
        return;
      }
      sendJson(ws, {
        type: 'room:matched',
        roomId: res.room.roomId,
        mode: 'private',
        sharedTopics: [],
        peerLabel: shortPeerLabel(res.peerId),
        initiator: true,
      });
      sendJson(this.sockets.get(res.peerId), {
        type: 'room:matched',
        roomId: res.room.roomId,
        mode: 'private',
        sharedTopics: [],
        peerLabel: shortPeerLabel(clientId),
        initiator: false,
      });
      return;
    }

    if (type === 'room:leave') {
      const left = this.engine.leaveRoom(clientId);
      if (left?.remainingPeerId) {
        sendJson(this.sockets.get(left.remainingPeerId), {
          type: 'peer:left',
          reason: 'left',
        });
      }
      return;
    }

    if (type === 'signal:pubkey') {
      const peerId = this.engine.getPeerId(clientId);
      const publicKey = typeof msg.publicKey === 'string' ? msg.publicKey : '';
      if (!peerId || !publicKey || publicKey.length > 512) return;
      sendJson(this.sockets.get(peerId), {
        type: 'signal:pubkey',
        publicKey,
      });
      return;
    }

    if (type === 'chat:typing') {
      const peerId = this.engine.getPeerId(clientId);
      if (!peerId) return;
      sendJson(this.sockets.get(peerId), {
        type: 'chat:typing',
        isTyping: Boolean(msg.isTyping),
      });
      return;
    }

    if (type === 'chat:message') {
      const peerId = this.engine.getPeerId(clientId);
      if (!peerId) {
        sendJson(ws, { type: 'error', message: 'Not currently in an active conversation.' });
        return;
      }
      if (!this.engine.checkRateLimit(clientId)) {
        sendJson(ws, {
          type: 'error',
          message: 'You are sending messages too quickly. Please pause briefly.',
        });
        return;
      }
      const ciphertext = typeof msg.ciphertext === 'string' ? msg.ciphertext : '';
      const iv = typeof msg.iv === 'string' ? msg.iv : '';
      const id = typeof msg.id === 'string' ? msg.id : randomHex(6);
      const sentAt = typeof msg.sentAt === 'number' ? msg.sentAt : Date.now();
      if (!ciphertext || !iv || ciphertext.length > 8192 || iv.length > 128) {
        sendJson(ws, { type: 'error', message: 'Invalid encrypted message envelope.' });
        return;
      }
      sendJson(this.sockets.get(peerId), {
        type: 'chat:message',
        id,
        ciphertext,
        iv,
        sentAt,
      });
      return;
    }

    if (type === 'peer:report') {
      const peerId = this.engine.getPeerId(clientId);
      if (!peerId) return;
      this.engine.blockAndReportPeer(clientId, peerId);
      const left = this.engine.leaveRoom(clientId);
      if (left?.remainingPeerId) {
        sendJson(this.sockets.get(left.remainingPeerId), {
          type: 'peer:left',
          reason: 'reported',
        });
      }
    }
  }

  private handleDisconnect(clientId: string): void {
    if (!this.sockets.has(clientId)) return;
    this.sockets.delete(clientId);
    const left = this.engine.unregisterClient(clientId);
    if (left?.remainingPeerId) {
      sendJson(this.sockets.get(left.remainingPeerId), {
        type: 'peer:left',
        reason: 'disconnected',
      });
    }
    this.broadcastOnlineCount();
  }

  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/health') {
      return Response.json({
        ok: true,
        onlineCount: this.engine.getOnlineCount(),
      });
    }

    if (url.pathname !== '/ws') {
      return new Response('Not found', { status: 404 });
    }

    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Expected WebSocket upgrade', { status: 426 });
    }

    const rawIp =
      request.headers.get('CF-Connecting-IP') ??
      request.headers.get('X-Forwarded-For')?.split(',')[0].trim() ??
      'unknown';
    const ipKey = await hashIp(this.ipSalt, rawIp);
    const clientId = randomHex(8);

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    server.accept();

    this.sockets.set(clientId, server);
    this.engine.registerClient(clientId, ipKey);

    sendJson(server, {
      type: 'session:ready',
      clientId,
      onlineCount: this.engine.getOnlineCount(),
    });
    this.broadcastOnlineCount();

    server.addEventListener('message', (event) => {
      const text = typeof event.data === 'string' ? event.data : '';
      if (!text) return;
      this.handleMessage(clientId, server, text);
    });

    server.addEventListener('close', () => {
      this.handleDisconnect(clientId);
    });

    server.addEventListener('error', () => {
      this.handleDisconnect(clientId);
    });

    return new Response(null, { status: 101, webSocket: client });
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/ws' || url.pathname === '/api/health') {
      const id = env.PAPERBOAT_HUB.idFromName('global-hub');
      const stub = env.PAPERBOAT_HUB.get(id);
      return stub.fetch(request);
    }
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
