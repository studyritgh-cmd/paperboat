// End-to-End Encryption utilities using standard Web Crypto API (ECDH P-256 + AES-GCM 256)

export interface EncryptedPayload {
  ciphertext: string;
  iv: string;
}

const ROOM_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(base64, 'base64'));
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function generateRoomCode(): string {
  const randomValues = new Uint8Array(9);
  globalThis.crypto.getRandomValues(randomValues);
  let raw = '';
  for (let i = 0; i < randomValues.length; i++) {
    raw += ROOM_ALPHABET[randomValues[i] % ROOM_ALPHABET.length];
  }
  return `${raw.slice(0, 3)}-${raw.slice(3, 6)}-${raw.slice(6, 9)}`;
}

export function isValidRoomCode(code: string): boolean {
  return /^[a-zA-Z0-9_-]{6,32}$/.test(code);
}

export async function generateEphemeralKeyPair(): Promise<CryptoKeyPair> {
  return globalThis.crypto.subtle.generateKey(
    {
      name: 'ECDH',
      namedCurve: 'P-256',
    },
    false,
    ['deriveKey']
  );
}

export async function exportPublicKeyBase64(publicKey: CryptoKey): Promise<string> {
  const spki = await globalThis.crypto.subtle.exportKey('spki', publicKey);
  return bytesToBase64(new Uint8Array(spki));
}

export async function importPublicKeyBase64(base64: string): Promise<CryptoKey> {
  const bytes = base64ToBytes(base64);
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return globalThis.crypto.subtle.importKey(
    'spki',
    buffer,
    {
      name: 'ECDH',
      namedCurve: 'P-256',
    },
    false,
    []
  );
}

export async function deriveSharedAesKey(
  privateKey: CryptoKey,
  peerPublicKey: CryptoKey
): Promise<CryptoKey> {
  return globalThis.crypto.subtle.deriveKey(
    {
      name: 'ECDH',
      public: peerPublicKey,
    },
    privateKey,
    {
      name: 'AES-GCM',
      length: 256,
    },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function computeSafetyFingerprint(
  pubKeyABase64: string,
  pubKeyBBase64: string
): Promise<string> {
  const ordered = [pubKeyABase64, pubKeyBBase64].sort().join('|');
  const encoded = new TextEncoder().encode(ordered);
  const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', encoded);
  const hashBytes = new Uint8Array(hashBuffer).slice(0, 8);
  const hex = Array.from(hashBytes)
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join('');
  return `${hex.slice(0, 4)} · ${hex.slice(4, 8)} · ${hex.slice(8, 12)} · ${hex.slice(12, 16)}`;
}

export async function encryptText(
  aesKey: CryptoKey,
  plaintext: string
): Promise<EncryptedPayload> {
  const iv = new Uint8Array(12);
  globalThis.crypto.getRandomValues(iv);
  const encoded = new TextEncoder().encode(plaintext);
  const cipherBuffer = await globalThis.crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
    },
    aesKey,
    encoded
  );
  return {
    ciphertext: bytesToBase64(new Uint8Array(cipherBuffer)),
    iv: bytesToBase64(iv),
  };
}

export async function decryptText(
  aesKey: CryptoKey,
  ciphertextBase64: string,
  ivBase64: string
): Promise<string> {
  const cipherBytes = base64ToBytes(ciphertextBase64);
  const ivBytes = base64ToBytes(ivBase64);
  const ivBuffer = new ArrayBuffer(ivBytes.byteLength);
  new Uint8Array(ivBuffer).set(ivBytes);
  const cipherBuffer = new ArrayBuffer(cipherBytes.byteLength);
  new Uint8Array(cipherBuffer).set(cipherBytes);

  const plainBuffer = await globalThis.crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: ivBuffer,
    },
    aesKey,
    cipherBuffer
  );
  return new TextDecoder().decode(plainBuffer);
}
