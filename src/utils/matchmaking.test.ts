import test from 'node:test';
import assert from 'node:assert/strict';
import { MatchmakingEngine, RATE_LIMIT_MAX_MESSAGES } from './matchmaking.ts';

test('random matchmaking pairs two strangers and prefers shared topics', () => {
  const engine = new MatchmakingEngine();
  engine.registerClient('c1', 'ip1');
  engine.registerClient('c2', 'ip2');
  engine.registerClient('c3', 'ip3');

  const r1 = engine.enqueueRandom('c1', ['Music']);
  assert.equal(r1.status, 'queued');

  const r2 = engine.enqueueRandom('c2', ['Travel']);
  assert.equal(r2.status, 'matched');
  if (r2.status === 'matched') {
    assert.equal(r2.peerId, 'c1');
    assert.equal(r2.room.mode, 'random');
  }

  engine.leaveRoom('c1');
  engine.blockAndReportPeer('c1', 'c2');
  engine.enqueueRandom('c1', ['Travel']);
  engine.enqueueRandom('c2', ['Music']);
  const r3 = engine.enqueueRandom('c3', ['Music']);
  assert.equal(r3.status, 'matched');
  if (r3.status === 'matched') {
    assert.equal(r3.peerId, 'c2');
    assert.deepEqual(r3.room.sharedTopics, ['Music']);
  }
});

test('private room links allow anyone with link up to 2 participants', () => {
  const engine = new MatchmakingEngine();
  engine.registerClient('host', 'ip1');
  engine.registerClient('guest', 'ip2');
  engine.registerClient('intruder', 'ip3');

  const created = engine.createPrivateRoom('host');
  assert.equal(created.ok, true);
  if (!created.ok) return;

  const joined = engine.joinPrivateRoom('guest', created.room.roomId);
  assert.equal(joined.ok, true);
  if (joined.ok) {
    assert.equal(joined.peerId, 'host');
  }

  const third = engine.joinPrivateRoom('intruder', created.room.roomId);
  assert.equal(third.ok, false);
});

test('blocking and reporting prevents rematching and restricts repeated offenders', () => {
  const engine = new MatchmakingEngine();
  engine.registerClient('a', 'ip-a');
  engine.registerClient('b', 'ip-b');
  engine.registerClient('c', 'ip-c');
  engine.registerClient('d', 'ip-d');

  engine.blockAndReportPeer('a', 'b');
  engine.enqueueRandom('a', []);
  const res = engine.enqueueRandom('b', []);
  assert.equal(res.status, 'queued');

  engine.blockAndReportPeer('c', 'b');
  const finalReport = engine.blockAndReportPeer('d', 'b');
  assert.equal(finalReport.targetRestricted, true);
  assert.equal(engine.isRestricted('b'), true);
});

test('rate limiter blocks bursts beyond threshold', () => {
  const engine = new MatchmakingEngine();
  engine.registerClient('u1', 'ip1');
  const now = 100_000;
  for (let i = 0; i < RATE_LIMIT_MAX_MESSAGES; i++) {
    assert.equal(engine.checkRateLimit('u1', now + i * 10), true);
  }
  assert.equal(engine.checkRateLimit('u1', now + 200), false);
  assert.equal(engine.checkRateLimit('u1', now + 6000), true);
});
