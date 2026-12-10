import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInviteUrl,
  containsBlockedLanguage,
  extractRoomIdFromSearch,
  maskUnsafeLanguage,
  parseMessageSegments,
  sanitizeExternalUrl,
  validateOutgoingMessage,
} from './safety.ts';

test('validateOutgoingMessage enforces non-empty and max length', () => {
  assert.equal(validateOutgoingMessage('   ').valid, false);
  assert.equal(validateOutgoingMessage('hello world').valid, true);
  assert.equal(validateOutgoingMessage('a'.repeat(1001)).valid, false);
});

test('sanitizeExternalUrl allows http/https and rejects javascript/data schemes', () => {
  assert.equal(sanitizeExternalUrl('https://example.com/chat'), 'https://example.com/chat');
  assert.equal(sanitizeExternalUrl('www.example.com'), 'https://www.example.com/');
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeExternalUrl('data:text/html,<script>'), null);
});

test('parseMessageSegments extracts links cleanly without losing surrounding text', () => {
  const segments = parseMessageSegments('Check out https://example.org/docs for info.');
  assert.equal(segments.length, 3);
  assert.deepEqual(segments[0], { type: 'text', value: 'Check out ', safeHref: null });
  assert.deepEqual(segments[1], {
    type: 'url',
    value: 'https://example.org/docs',
    safeHref: 'https://example.org/docs',
  });
  assert.deepEqual(segments[2], { type: 'text', value: ' for info.', safeHref: null });
});

test('Safe Mode masks severe slurs while leaving normal conversation untouched', () => {
  assert.equal(containsBlockedLanguage('Nice to meet you!'), false);
  assert.equal(maskUnsafeLanguage('Nice to meet you!'), 'Nice to meet you!');
  assert.equal(containsBlockedLanguage('you should kys'), true);
  assert.equal(maskUnsafeLanguage('you should kys'), 'you should k*s');
});

test('invite URL builder and search parser round-trip valid room IDs', () => {
  const url = buildInviteUrl('https://parley.chat/', 'abc-def-234');
  assert.equal(url, 'https://parley.chat/?room=abc-def-234');
  assert.equal(extractRoomIdFromSearch('?room=abc-def-234'), 'abc-def-234');
  assert.equal(extractRoomIdFromSearch('?room=invalid!'), null);
});
