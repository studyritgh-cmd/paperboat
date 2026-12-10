import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import { MatchmakingEngine } from './src/utils/matchmaking.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production' || process.argv.includes('--prod');
const IP_SALT = crypto.randomBytes(16).toString('hex');

const engine = new MatchmakingEngine();
const sockets = new Map<string, WebSocket>();

function hashIp(rawIp: string): string {
  return crypto.createHash('sha256').update(`${IP_SALT}:${rawIp}`).digest('hex').slice(0, 16);
}

function sendJson(ws: WebSocket | undefined, payload: Record<string, unknown>): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify(payload));
}

function broadcastOnlineCount(): void {
  const onlineCount = engine.getOnlineCount();
  const payload = JSON.stringify({ type: 'stats:update', onlineCount });
  for (const ws of sockets.values()) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(payload);
    }
  }
}

function shortPeerLabel(peerId: string): string {
  return `Stranger #${peerId.slice(0, 4).toUpperCase()}`;
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      onlineCount: engine.getOnlineCount(),
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: 16 * 1024,
  });

  wss.on('connection', (ws, req) => {
    const clientId = crypto.randomBytes(8).toString('hex');
    const forwarded = req.headers['x-forwarded-for'];
    const rawIp =
      typeof forwarded === 'string'
        ? forwarded.split(',')[0].trim()
        : req.socket.remoteAddress || 'unknown';
    const ipKey = hashIp(rawIp);

    sockets.set(clientId, ws);
    engine.registerClient(clientId, ipKey);

    sendJson(ws, {
      type: 'session:ready',
      clientId,
      onlineCount: engine.getOnlineCount(),
    });
    broadcastOnlineCount();

    ws.on('message', (rawData) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(rawData.toString()) as Record<string, unknown>;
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
        const result = engine.enqueueRandom(clientId, topics);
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
        const peerSocket = sockets.get(peerId);
        sendJson(ws, {
          type: 'room:matched',
          roomId: room.roomId,
          mode: room.mode,
          sharedTopics: room.sharedTopics,
          peerLabel: shortPeerLabel(peerId),
          initiator: true,
        });
        sendJson(peerSocket, {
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
        engine.removeFromQueue(clientId);
        return;
      }

      if (type === 'room:create') {
        const res = engine.createPrivateRoom(clientId);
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
        const res = engine.joinPrivateRoom(clientId, roomId);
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
        const peerSocket = sockets.get(res.peerId);
        sendJson(ws, {
          type: 'room:matched',
          roomId: res.room.roomId,
          mode: 'private',
          sharedTopics: [],
          peerLabel: shortPeerLabel(res.peerId),
          initiator: true,
        });
        sendJson(peerSocket, {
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
        const left = engine.leaveRoom(clientId);
        if (left?.remainingPeerId) {
          sendJson(sockets.get(left.remainingPeerId), {
            type: 'peer:left',
            reason: 'left',
          });
        }
        return;
      }

      if (type === 'signal:pubkey') {
        const peerId = engine.getPeerId(clientId);
        const publicKey = typeof msg.publicKey === 'string' ? msg.publicKey : '';
        if (!peerId || !publicKey || publicKey.length > 512) return;
        sendJson(sockets.get(peerId), {
          type: 'signal:pubkey',
          publicKey,
        });
        return;
      }

      if (type === 'chat:typing') {
        const peerId = engine.getPeerId(clientId);
        if (!peerId) return;
        sendJson(sockets.get(peerId), {
          type: 'chat:typing',
          isTyping: Boolean(msg.isTyping),
        });
        return;
      }

      if (type === 'chat:message') {
        const peerId = engine.getPeerId(clientId);
        if (!peerId) {
          sendJson(ws, { type: 'error', message: 'Not currently in an active conversation.' });
          return;
        }
        if (!engine.checkRateLimit(clientId)) {
          sendJson(ws, {
            type: 'error',
            message: 'You are sending messages too quickly. Please pause briefly.',
          });
          return;
        }
        const ciphertext = typeof msg.ciphertext === 'string' ? msg.ciphertext : '';
        const iv = typeof msg.iv === 'string' ? msg.iv : '';
        const id = typeof msg.id === 'string' ? msg.id : crypto.randomBytes(6).toString('hex');
        const sentAt = typeof msg.sentAt === 'number' ? msg.sentAt : Date.now();
        if (!ciphertext || !iv || ciphertext.length > 8192 || iv.length > 128) {
          sendJson(ws, { type: 'error', message: 'Invalid encrypted message envelope.' });
          return;
        }
        sendJson(sockets.get(peerId), {
          type: 'chat:message',
          id,
          ciphertext,
          iv,
          sentAt,
        });
        return;
      }

      if (type === 'peer:report') {
        const peerId = engine.getPeerId(clientId);
        if (!peerId) return;
        engine.blockAndReportPeer(clientId, peerId);
        const left = engine.leaveRoom(clientId);
        if (left?.remainingPeerId) {
          sendJson(sockets.get(left.remainingPeerId), {
            type: 'peer:left',
            reason: 'reported',
          });
        }
        return;
      }
    });

    ws.on('close', () => {
      sockets.delete(clientId);
      const left = engine.unregisterClient(clientId);
      if (left?.remainingPeerId) {
        sendJson(sockets.get(left.remainingPeerId), {
          type: 'peer:left',
          reason: 'disconnected',
        });
      }
      broadcastOnlineCount();
    });
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    app.get('*', async (req, res, next) => {
      try {
        const templatePath = path.resolve(__dirname, 'index.html');
        const template = fs.readFileSync(templatePath, 'utf-8');
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (err) {
        next(err);
      }
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Paperboat server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
