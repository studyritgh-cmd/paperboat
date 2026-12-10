import { generateRoomCode, isValidRoomCode } from './crypto.ts';

export type RoomMode = 'random' | 'private';

export interface RoomRecord {
  roomId: string;
  mode: RoomMode;
  participants: string[];
  sharedTopics: string[];
  createdAt: number;
}

interface QueueEntry {
  clientId: string;
  topics: string[];
  enqueuedAt: number;
}

interface ClientState {
  clientId: string;
  ipKey: string;
  roomId: string | null;
  blockedPeers: Set<string>;
  messageTimestamps: number[];
}

export const RATE_LIMIT_MAX_MESSAGES = 10;
export const RATE_LIMIT_WINDOW_MS = 5000;
export const REPORT_BAN_THRESHOLD = 3;

export class MatchmakingEngine {
  private clients = new Map<string, ClientState>();
  private queue: QueueEntry[] = [];
  private rooms = new Map<string, RoomRecord>();
  private reportCounts = new Map<string, number>();

  registerClient(clientId: string, ipKey: string): void {
    this.clients.set(clientId, {
      clientId,
      ipKey,
      roomId: null,
      blockedPeers: new Set(),
      messageTimestamps: [],
    });
  }

  isRestricted(clientId: string): boolean {
    const client = this.clients.get(clientId);
    if (!client) return false;
    return (this.reportCounts.get(client.ipKey) ?? 0) >= REPORT_BAN_THRESHOLD;
  }

  getOnlineCount(): number {
    return this.clients.size;
  }

  getQueueCount(): number {
    return this.queue.length;
  }

  getRoom(roomId: string): RoomRecord | undefined {
    return this.rooms.get(roomId);
  }

  getClientRoom(clientId: string): RoomRecord | undefined {
    const client = this.clients.get(clientId);
    if (!client || !client.roomId) return undefined;
    return this.rooms.get(client.roomId);
  }

  getPeerId(clientId: string): string | null {
    const room = this.getClientRoom(clientId);
    if (!room) return null;
    const other = room.participants.find((id) => id !== clientId);
    return other ?? null;
  }

  removeFromQueue(clientId: string): void {
    this.queue = this.queue.filter((entry) => entry.clientId !== clientId);
  }

  private areBlocked(clientAId: string, clientBId: string): boolean {
    const a = this.clients.get(clientAId);
    const b = this.clients.get(clientBId);
    if (!a || !b) return false;
    return a.blockedPeers.has(clientBId) || b.blockedPeers.has(clientAId);
  }

  private computeSharedTopics(topicsA: string[], topicsB: string[]): string[] {
    const setB = new Set(topicsB.map((t) => t.toLowerCase()));
    return topicsA.filter((t) => t.toLowerCase() !== 'anything' && setB.has(t.toLowerCase()));
  }

  enqueueRandom(
    clientId: string,
    rawTopics: string[] = []
  ):
    | { status: 'restricted' }
    | { status: 'queued' }
    | { status: 'matched'; room: RoomRecord; peerId: string } {
    const client = this.clients.get(clientId);
    if (!client) {
      return { status: 'queued' };
    }
    if (this.isRestricted(clientId)) {
      return { status: 'restricted' };
    }

    this.leaveRoom(clientId);
    this.removeFromQueue(clientId);

    const normalizedTopics = rawTopics
      .map((t) => t.trim())
      .filter((t) => t.length > 0 && t.length <= 24)
      .slice(0, 5);

    let bestIndex = -1;
    let bestShared: string[] = [];

    for (let i = 0; i < this.queue.length; i++) {
      const candidate = this.queue[i];
      if (candidate.clientId === clientId) continue;
      if (!this.clients.has(candidate.clientId)) continue;
      if (this.areBlocked(clientId, candidate.clientId)) continue;

      const shared = this.computeSharedTopics(normalizedTopics, candidate.topics);
      if (shared.length > 0) {
        bestIndex = i;
        bestShared = shared;
        break;
      }
      if (bestIndex === -1) {
        bestIndex = i;
      }
    }

    if (bestIndex !== -1) {
      const [partnerEntry] = this.queue.splice(bestIndex, 1);
      const roomId = generateRoomCode();
      const room: RoomRecord = {
        roomId,
        mode: 'random',
        participants: [partnerEntry.clientId, clientId],
        sharedTopics: bestShared,
        createdAt: Date.now(),
      };
      this.rooms.set(roomId, room);
      const partnerClient = this.clients.get(partnerEntry.clientId);
      if (partnerClient) partnerClient.roomId = roomId;
      client.roomId = roomId;

      return { status: 'matched', room, peerId: partnerEntry.clientId };
    }

    this.queue.push({
      clientId,
      topics: normalizedTopics,
      enqueuedAt: Date.now(),
    });
    return { status: 'queued' };
  }

  createPrivateRoom(clientId: string, preferredCode?: string): { ok: true; room: RoomRecord } | { ok: false; error: string } {
    const client = this.clients.get(clientId);
    if (!client) {
      return { ok: false, error: 'Client not connected.' };
    }
    if (this.isRestricted(clientId)) {
      return { ok: false, error: 'Your session is temporarily restricted due to safety reports.' };
    }

    this.leaveRoom(clientId);
    this.removeFromQueue(clientId);

    let roomId = preferredCode && isValidRoomCode(preferredCode) ? preferredCode : generateRoomCode();
    while (this.rooms.has(roomId)) {
      roomId = generateRoomCode();
    }

    const room: RoomRecord = {
      roomId,
      mode: 'private',
      participants: [clientId],
      sharedTopics: [],
      createdAt: Date.now(),
    };
    this.rooms.set(roomId, room);
    client.roomId = roomId;
    return { ok: true, room };
  }

  joinPrivateRoom(
    clientId: string,
    roomId: string
  ):
    | { ok: true; room: RoomRecord; peerId: string | null }
    | { ok: false; error: string } {
    const client = this.clients.get(clientId);
    if (!client) {
      return { ok: false, error: 'Client not connected.' };
    }
    if (this.isRestricted(clientId)) {
      return { ok: false, error: 'Your session is temporarily restricted due to safety reports.' };
    }
    if (!isValidRoomCode(roomId)) {
      return { ok: false, error: 'Invalid room link code.' };
    }

    const existing = this.rooms.get(roomId);
    if (existing && existing.participants.includes(clientId)) {
      const peerId = existing.participants.find((id) => id !== clientId) ?? null;
      return { ok: true, room: existing, peerId };
    }

    this.leaveRoom(clientId);
    this.removeFromQueue(clientId);

    const targetRoom = this.rooms.get(roomId);
    if (!targetRoom) {
      const created: RoomRecord = {
        roomId,
        mode: 'private',
        participants: [clientId],
        sharedTopics: [],
        createdAt: Date.now(),
      };
      this.rooms.set(roomId, created);
      client.roomId = roomId;
      return { ok: true, room: created, peerId: null };
    }

    if (targetRoom.mode !== 'private') {
      return { ok: false, error: 'This room is not open for link access.' };
    }

    if (targetRoom.participants.length >= 2) {
      return { ok: false, error: 'This private room already has two participants.' };
    }

    const peerId = targetRoom.participants[0] ?? null;
    if (peerId && this.areBlocked(clientId, peerId)) {
      return { ok: false, error: 'Unable to join this room.' };
    }

    targetRoom.participants.push(clientId);
    client.roomId = roomId;
    return { ok: true, room: targetRoom, peerId };
  }

  leaveRoom(clientId: string): { roomId: string; remainingPeerId: string | null } | null {
    const client = this.clients.get(clientId);
    if (!client || !client.roomId) return null;

    const roomId = client.roomId;
    const room = this.rooms.get(roomId);
    client.roomId = null;

    if (!room) return null;

    room.participants = room.participants.filter((id) => id !== clientId);
    const remainingPeerId = room.participants[0] ?? null;

    if (room.mode === 'random') {
      if (remainingPeerId) {
        const peer = this.clients.get(remainingPeerId);
        if (peer) peer.roomId = null;
      }
      this.rooms.delete(roomId);
    } else {
      if (room.participants.length === 0) {
        this.rooms.delete(roomId);
      }
    }

    return { roomId, remainingPeerId };
  }

  unregisterClient(clientId: string): { roomId: string; remainingPeerId: string | null } | null {
    this.removeFromQueue(clientId);
    const left = this.leaveRoom(clientId);
    this.clients.delete(clientId);
    return left;
  }

  blockAndReportPeer(
    reporterId: string,
    targetId: string
  ): { reported: boolean; targetRestricted: boolean } {
    const reporter = this.clients.get(reporterId);
    const target = this.clients.get(targetId);
    if (!reporter || !target || reporterId === targetId) {
      return { reported: false, targetRestricted: false };
    }

    reporter.blockedPeers.add(targetId);
    target.blockedPeers.add(reporterId);

    const nextCount = (this.reportCounts.get(target.ipKey) ?? 0) + 1;
    this.reportCounts.set(target.ipKey, nextCount);

    return {
      reported: true,
      targetRestricted: nextCount >= REPORT_BAN_THRESHOLD,
    };
  }

  checkRateLimit(clientId: string, nowMs: number = Date.now()): boolean {
    const client = this.clients.get(clientId);
    if (!client) return false;
    client.messageTimestamps = client.messageTimestamps.filter(
      (ts) => nowMs - ts < RATE_LIMIT_WINDOW_MS
    );
    if (client.messageTimestamps.length >= RATE_LIMIT_MAX_MESSAGES) {
      return false;
    }
    client.messageTimestamps.push(nowMs);
    return true;
  }
}
