var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/worker.ts
import { DurableObject } from "cloudflare:workers";

// src/utils/crypto.ts
var ROOM_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
function generateRoomCode() {
  const randomValues = new Uint8Array(9);
  globalThis.crypto.getRandomValues(randomValues);
  let raw = "";
  for (let i = 0; i < randomValues.length; i++) {
    raw += ROOM_ALPHABET[randomValues[i] % ROOM_ALPHABET.length];
  }
  return `${raw.slice(0, 3)}-${raw.slice(3, 6)}-${raw.slice(6, 9)}`;
}
__name(generateRoomCode, "generateRoomCode");
function isValidRoomCode(code) {
  return /^[a-zA-Z0-9_-]{6,32}$/.test(code);
}
__name(isValidRoomCode, "isValidRoomCode");

// src/utils/matchmaking.ts
var RATE_LIMIT_MAX_MESSAGES = 10;
var RATE_LIMIT_WINDOW_MS = 5e3;
var REPORT_BAN_THRESHOLD = 3;
var MatchmakingEngine = class {
  constructor() {
    this.clients = /* @__PURE__ */ new Map();
    this.queue = [];
    this.rooms = /* @__PURE__ */ new Map();
    this.reportCounts = /* @__PURE__ */ new Map();
  }
  static {
    __name(this, "MatchmakingEngine");
  }
  registerClient(clientId, ipKey) {
    this.clients.set(clientId, {
      clientId,
      ipKey,
      roomId: null,
      blockedPeers: /* @__PURE__ */ new Set(),
      messageTimestamps: []
    });
  }
  isRestricted(clientId) {
    const client = this.clients.get(clientId);
    if (!client) return false;
    return (this.reportCounts.get(client.ipKey) ?? 0) >= REPORT_BAN_THRESHOLD;
  }
  getOnlineCount() {
    return this.clients.size;
  }
  getQueueCount() {
    return this.queue.length;
  }
  getRoom(roomId) {
    return this.rooms.get(roomId);
  }
  getClientRoom(clientId) {
    const client = this.clients.get(clientId);
    if (!client || !client.roomId) return void 0;
    return this.rooms.get(client.roomId);
  }
  getPeerId(clientId) {
    const room = this.getClientRoom(clientId);
    if (!room) return null;
    const other = room.participants.find((id) => id !== clientId);
    return other ?? null;
  }
  removeFromQueue(clientId) {
    this.queue = this.queue.filter((entry) => entry.clientId !== clientId);
  }
  areBlocked(clientAId, clientBId) {
    const a = this.clients.get(clientAId);
    const b = this.clients.get(clientBId);
    if (!a || !b) return false;
    return a.blockedPeers.has(clientBId) || b.blockedPeers.has(clientAId);
  }
  computeSharedTopics(topicsA, topicsB) {
    const setB = new Set(topicsB.map((t) => t.toLowerCase()));
    return topicsA.filter((t) => t.toLowerCase() !== "anything" && setB.has(t.toLowerCase()));
  }
  enqueueRandom(clientId, rawTopics = []) {
    const client = this.clients.get(clientId);
    if (!client) {
      return { status: "queued" };
    }
    if (this.isRestricted(clientId)) {
      return { status: "restricted" };
    }
    this.leaveRoom(clientId);
    this.removeFromQueue(clientId);
    const normalizedTopics = rawTopics.map((t) => t.trim()).filter((t) => t.length > 0 && t.length <= 24).slice(0, 5);
    let bestIndex = -1;
    let bestShared = [];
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
      const room = {
        roomId,
        mode: "random",
        participants: [partnerEntry.clientId, clientId],
        sharedTopics: bestShared,
        createdAt: Date.now()
      };
      this.rooms.set(roomId, room);
      const partnerClient = this.clients.get(partnerEntry.clientId);
      if (partnerClient) partnerClient.roomId = roomId;
      client.roomId = roomId;
      return { status: "matched", room, peerId: partnerEntry.clientId };
    }
    this.queue.push({
      clientId,
      topics: normalizedTopics,
      enqueuedAt: Date.now()
    });
    return { status: "queued" };
  }
  createPrivateRoom(clientId, preferredCode) {
    const client = this.clients.get(clientId);
    if (!client) {
      return { ok: false, error: "Client not connected." };
    }
    if (this.isRestricted(clientId)) {
      return { ok: false, error: "Your session is temporarily restricted due to safety reports." };
    }
    this.leaveRoom(clientId);
    this.removeFromQueue(clientId);
    let roomId = preferredCode && isValidRoomCode(preferredCode) ? preferredCode : generateRoomCode();
    while (this.rooms.has(roomId)) {
      roomId = generateRoomCode();
    }
    const room = {
      roomId,
      mode: "private",
      participants: [clientId],
      sharedTopics: [],
      createdAt: Date.now()
    };
    this.rooms.set(roomId, room);
    client.roomId = roomId;
    return { ok: true, room };
  }
  joinPrivateRoom(clientId, roomId) {
    const client = this.clients.get(clientId);
    if (!client) {
      return { ok: false, error: "Client not connected." };
    }
    if (this.isRestricted(clientId)) {
      return { ok: false, error: "Your session is temporarily restricted due to safety reports." };
    }
    if (!isValidRoomCode(roomId)) {
      return { ok: false, error: "Invalid room link code." };
    }
    const existing = this.rooms.get(roomId);
    if (existing && existing.participants.includes(clientId)) {
      const peerId2 = existing.participants.find((id) => id !== clientId) ?? null;
      return { ok: true, room: existing, peerId: peerId2 };
    }
    this.leaveRoom(clientId);
    this.removeFromQueue(clientId);
    const targetRoom = this.rooms.get(roomId);
    if (!targetRoom) {
      const created = {
        roomId,
        mode: "private",
        participants: [clientId],
        sharedTopics: [],
        createdAt: Date.now()
      };
      this.rooms.set(roomId, created);
      client.roomId = roomId;
      return { ok: true, room: created, peerId: null };
    }
    if (targetRoom.mode !== "private") {
      return { ok: false, error: "This room is not open for link access." };
    }
    if (targetRoom.participants.length >= 2) {
      return { ok: false, error: "This private room already has two participants." };
    }
    const peerId = targetRoom.participants[0] ?? null;
    if (peerId && this.areBlocked(clientId, peerId)) {
      return { ok: false, error: "Unable to join this room." };
    }
    targetRoom.participants.push(clientId);
    client.roomId = roomId;
    return { ok: true, room: targetRoom, peerId };
  }
  leaveRoom(clientId) {
    const client = this.clients.get(clientId);
    if (!client || !client.roomId) return null;
    const roomId = client.roomId;
    const room = this.rooms.get(roomId);
    client.roomId = null;
    if (!room) return null;
    room.participants = room.participants.filter((id) => id !== clientId);
    const remainingPeerId = room.participants[0] ?? null;
    if (room.mode === "random") {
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
  unregisterClient(clientId) {
    this.removeFromQueue(clientId);
    const left = this.leaveRoom(clientId);
    this.clients.delete(clientId);
    return left;
  }
  blockAndReportPeer(reporterId, targetId) {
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
      targetRestricted: nextCount >= REPORT_BAN_THRESHOLD
    };
  }
  checkRateLimit(clientId, nowMs = Date.now()) {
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
};

// src/worker.ts
var MAX_WS_PAYLOAD_BYTES = 16 * 1024;
var WS_OPEN = 1;
function randomHex(byteLength) {
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
__name(randomHex, "randomHex");
async function hashIp(salt, rawIp) {
  const encoded = new TextEncoder().encode(`${salt}:${rawIp}`);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", encoded);
  return Array.from(
    new Uint8Array(digest).slice(0, 8),
    (b) => b.toString(16).padStart(2, "0")
  ).join("");
}
__name(hashIp, "hashIp");
function shortPeerLabel(peerId) {
  return `Stranger #${peerId.slice(0, 4).toUpperCase()}`;
}
__name(shortPeerLabel, "shortPeerLabel");
function sendJson(ws, payload) {
  if (!ws || ws.readyState !== WS_OPEN) return;
  ws.send(JSON.stringify(payload));
}
__name(sendJson, "sendJson");
var PaperboatHub = class extends DurableObject {
  constructor() {
    super(...arguments);
    this.engine = new MatchmakingEngine();
    this.sockets = /* @__PURE__ */ new Map();
    this.ipSalt = randomHex(16);
  }
  static {
    __name(this, "PaperboatHub");
  }
  broadcastOnlineCount() {
    const onlineCount = this.engine.getOnlineCount();
    const payload = JSON.stringify({ type: "stats:update", onlineCount });
    for (const ws of this.sockets.values()) {
      if (ws.readyState === WS_OPEN) {
        ws.send(payload);
      }
    }
  }
  handleMessage(clientId, ws, rawText) {
    if (rawText.length > MAX_WS_PAYLOAD_BYTES) {
      ws.close(1009, "Message too large");
      return;
    }
    let msg;
    try {
      msg = JSON.parse(rawText);
    } catch {
      sendJson(ws, { type: "error", message: "Invalid message payload." });
      return;
    }
    const type = typeof msg.type === "string" ? msg.type : "";
    if (type === "ping") {
      sendJson(ws, { type: "pong" });
      return;
    }
    if (type === "queue:join") {
      const topics = Array.isArray(msg.topics) ? msg.topics.filter((t) => typeof t === "string") : [];
      const result = this.engine.enqueueRandom(clientId, topics);
      if (result.status === "restricted") {
        sendJson(ws, {
          type: "error",
          message: "Your session has been temporarily restricted due to safety reports."
        });
        return;
      }
      if (result.status === "queued") {
        sendJson(ws, { type: "queue:waiting" });
        return;
      }
      const { room, peerId } = result;
      sendJson(ws, {
        type: "room:matched",
        roomId: room.roomId,
        mode: room.mode,
        sharedTopics: room.sharedTopics,
        peerLabel: shortPeerLabel(peerId),
        initiator: true
      });
      sendJson(this.sockets.get(peerId), {
        type: "room:matched",
        roomId: room.roomId,
        mode: room.mode,
        sharedTopics: room.sharedTopics,
        peerLabel: shortPeerLabel(clientId),
        initiator: false
      });
      return;
    }
    if (type === "queue:leave") {
      this.engine.removeFromQueue(clientId);
      return;
    }
    if (type === "room:create") {
      const res = this.engine.createPrivateRoom(clientId);
      if (!res.ok) {
        sendJson(ws, { type: "error", message: res.error });
        return;
      }
      sendJson(ws, {
        type: "room:waiting",
        roomId: res.room.roomId,
        mode: "private"
      });
      return;
    }
    if (type === "room:join") {
      const roomId = typeof msg.roomId === "string" ? msg.roomId.trim() : "";
      const res = this.engine.joinPrivateRoom(clientId, roomId);
      if (!res.ok) {
        sendJson(ws, { type: "error", message: res.error });
        return;
      }
      if (!res.peerId) {
        sendJson(ws, {
          type: "room:waiting",
          roomId: res.room.roomId,
          mode: "private"
        });
        return;
      }
      sendJson(ws, {
        type: "room:matched",
        roomId: res.room.roomId,
        mode: "private",
        sharedTopics: [],
        peerLabel: shortPeerLabel(res.peerId),
        initiator: true
      });
      sendJson(this.sockets.get(res.peerId), {
        type: "room:matched",
        roomId: res.room.roomId,
        mode: "private",
        sharedTopics: [],
        peerLabel: shortPeerLabel(clientId),
        initiator: false
      });
      return;
    }
    if (type === "room:leave") {
      const left = this.engine.leaveRoom(clientId);
      if (left?.remainingPeerId) {
        sendJson(this.sockets.get(left.remainingPeerId), {
          type: "peer:left",
          reason: "left"
        });
      }
      return;
    }
    if (type === "signal:pubkey") {
      const peerId = this.engine.getPeerId(clientId);
      const publicKey = typeof msg.publicKey === "string" ? msg.publicKey : "";
      if (!peerId || !publicKey || publicKey.length > 512) return;
      sendJson(this.sockets.get(peerId), {
        type: "signal:pubkey",
        publicKey
      });
      return;
    }
    if (type === "chat:typing") {
      const peerId = this.engine.getPeerId(clientId);
      if (!peerId) return;
      sendJson(this.sockets.get(peerId), {
        type: "chat:typing",
        isTyping: Boolean(msg.isTyping)
      });
      return;
    }
    if (type === "chat:message") {
      const peerId = this.engine.getPeerId(clientId);
      if (!peerId) {
        sendJson(ws, { type: "error", message: "Not currently in an active conversation." });
        return;
      }
      if (!this.engine.checkRateLimit(clientId)) {
        sendJson(ws, {
          type: "error",
          message: "You are sending messages too quickly. Please pause briefly."
        });
        return;
      }
      const ciphertext = typeof msg.ciphertext === "string" ? msg.ciphertext : "";
      const iv = typeof msg.iv === "string" ? msg.iv : "";
      const id = typeof msg.id === "string" ? msg.id : randomHex(6);
      const sentAt = typeof msg.sentAt === "number" ? msg.sentAt : Date.now();
      if (!ciphertext || !iv || ciphertext.length > 8192 || iv.length > 128) {
        sendJson(ws, { type: "error", message: "Invalid encrypted message envelope." });
        return;
      }
      sendJson(this.sockets.get(peerId), {
        type: "chat:message",
        id,
        ciphertext,
        iv,
        sentAt
      });
      return;
    }
    if (type === "peer:report") {
      const peerId = this.engine.getPeerId(clientId);
      if (!peerId) return;
      this.engine.blockAndReportPeer(clientId, peerId);
      const left = this.engine.leaveRoom(clientId);
      if (left?.remainingPeerId) {
        sendJson(this.sockets.get(left.remainingPeerId), {
          type: "peer:left",
          reason: "reported"
        });
      }
    }
  }
  handleDisconnect(clientId) {
    if (!this.sockets.has(clientId)) return;
    this.sockets.delete(clientId);
    const left = this.engine.unregisterClient(clientId);
    if (left?.remainingPeerId) {
      sendJson(this.sockets.get(left.remainingPeerId), {
        type: "peer:left",
        reason: "disconnected"
      });
    }
    this.broadcastOnlineCount();
  }
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/api/health") {
      return Response.json({
        ok: true,
        onlineCount: this.engine.getOnlineCount()
      });
    }
    if (url.pathname !== "/ws") {
      return new Response("Not found", { status: 404 });
    }
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("Expected WebSocket upgrade", { status: 426 });
    }
    const rawIp = request.headers.get("CF-Connecting-IP") ?? request.headers.get("X-Forwarded-For")?.split(",")[0].trim() ?? "unknown";
    const ipKey = await hashIp(this.ipSalt, rawIp);
    const clientId = randomHex(8);
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    server.accept();
    this.sockets.set(clientId, server);
    this.engine.registerClient(clientId, ipKey);
    sendJson(server, {
      type: "session:ready",
      clientId,
      onlineCount: this.engine.getOnlineCount()
    });
    this.broadcastOnlineCount();
    server.addEventListener("message", (event) => {
      const text = typeof event.data === "string" ? event.data : "";
      if (!text) return;
      this.handleMessage(clientId, server, text);
    });
    server.addEventListener("close", () => {
      this.handleDisconnect(clientId);
    });
    server.addEventListener("error", () => {
      this.handleDisconnect(clientId);
    });
    return new Response(null, { status: 101, webSocket: client });
  }
};
var worker_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/ws" || url.pathname === "/api/health") {
      const id = env.PAPERBOAT_HUB.idFromName("global-hub");
      const stub = env.PAPERBOAT_HUB.get(id);
      return stub.fetch(request);
    }
    return env.ASSETS.fetch(request);
  }
};

// node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
var drainBody = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;

// node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError(e);
    const body = JSON.stringify(error);
    const headers = {
      "Content-Type": "application/json",
      "MF-Experimental-Error-Stack": "true"
    };
    const encoded = encodeURIComponent(body);
    if (encoded.length <= 8192) {
      headers["MF-Experimental-Error-Stack-Payload"] = encoded;
    }
    return new Response(body, { status: 500, headers });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;

// .wrangler/tmp/bundle-v0rZ77/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = worker_default;

// node_modules/wrangler/templates/middleware/common.ts
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");

// .wrangler/tmp/bundle-v0rZ77/middleware-loader.entry.ts
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  static {
    __name(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name((request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;
export {
  PaperboatHub,
  __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default as default
};
//# sourceMappingURL=worker.js.map
