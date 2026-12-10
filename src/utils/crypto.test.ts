import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSafetyFingerprint,
  decryptText,
  deriveSharedAesKey,
  encryptText,
  exportPublicKeyBase64,
  generateEphemeralKeyPair,
  generateRoomCode,
  importPublicKeyBase64,
  isValidRoomCode,
} from './crypto.ts';

test('room code generation produces valid URL-safe codes', () => {
  const code = generateRoomCode();
  assert.equal(isValidRoomCode(code), true);
  assert.equal(isValidRoomCode('bad/code?'), false);
  assert.equal(isValidRoomCode('abc'), false);
});

test('ECDH key exchange derives identical AES-GCM key and safety fingerprint for two strangers', async () => {
  const alicePair = await generateEphemeralKeyPair();
  const bobPair = await generateEphemeralKeyPair();

  const alicePubB64 = await exportPublicKeyBase64(alicePair.publicKey);
  const bobPubB64 = await exportPublicKeyBase64(bobPair.publicKey);

  const bobPubForAlice = await importPublicKeyBase64(bobPubB64);
  const alicePubForBob = await importPublicKeyBase64(alicePubB64);

  const aliceShared = await deriveSharedAesKey(alicePair.privateKey, bobPubForAlice);
  const bobShared = await deriveSharedAesKey(bobPair.privateKey, alicePubForBob);

  const fpAlice = await computeSafetyFingerprint(alicePubB64, bobPubB64);
  const fpBob = await computeSafetyFingerprint(bobPubB64, alicePubB64);
  assert.equal(fpAlice, fpBob);
  assert.match(fpAlice, /^[0-9A-F]{4} · [0-9A-F]{4} · [0-9A-F]{4} · [0-9A-F]{4}$/);

  const message = 'Hello stranger from across the world! 🌍';
  const encrypted = await encryptText(aliceShared, message);
  assert.notEqual(encrypted.ciphertext, message);

  const decrypted = await decryptText(bobShared, encrypted.ciphertext, encrypted.iv);
  assert.equal(decrypted, message);
});
