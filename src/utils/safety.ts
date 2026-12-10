import { isValidRoomCode } from './crypto.ts';

export const MAX_MESSAGE_LENGTH = 1000;

export const AVAILABLE_TOPICS = [
  'Anything',
  'Music',
  'Technology',
  'Books',
  'Travel',
  'Design',
  'Cinema',
  'Philosophy',
] as const;

export interface MessageSegment {
  type: 'text' | 'url';
  value: string;
  safeHref: string | null;
}

const URL_REGEX = /(https?:\/\/[^\s<>"'`]+|www\.[^\s<>"'`]+)/gi;

// Client-side Safe Mode filter for severe slurs / harassment keywords
const BLOCKED_TERMS = [
  'kill yourself',
  'kys',
  'nigger',
  'faggot',
  'retard',
  'cunt',
  'whore',
  'slut',
];

export function validateOutgoingMessage(raw: string): {
  valid: boolean;
  trimmed: string;
  reason?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, trimmed: '', reason: 'Message cannot be empty.' };
  }
  if (trimmed.length > MAX_MESSAGE_LENGTH) {
    return {
      valid: false,
      trimmed,
      reason: `Message exceeds ${MAX_MESSAGE_LENGTH} characters.`,
    };
  }
  return { valid: true, trimmed };
}

export function sanitizeExternalUrl(rawUrl: string): string | null {
  try {
    const candidate = rawUrl.startsWith('www.') ? `https://${rawUrl}` : rawUrl;
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function parseMessageSegments(text: string): MessageSegment[] {
  const segments: MessageSegment[] = [];
  let lastIndex = 0;
  URL_REGEX.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = URL_REGEX.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        type: 'text',
        value: text.slice(lastIndex, match.index),
        safeHref: null,
      });
    }
    const rawUrl = match[0];
    segments.push({
      type: 'url',
      value: rawUrl,
      safeHref: sanitizeExternalUrl(rawUrl),
    });
    lastIndex = match.index + rawUrl.length;
  }

  if (lastIndex < text.length) {
    segments.push({
      type: 'text',
      value: text.slice(lastIndex),
      safeHref: null,
    });
  }

  if (segments.length === 0) {
    segments.push({ type: 'text', value: text, safeHref: null });
  }

  return segments;
}

export function maskUnsafeLanguage(text: string): string {
  let result = text;
  for (const term of BLOCKED_TERMS) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}\\b`, 'gi');
    result = result.replace(regex, (matched) => {
      if (matched.length <= 2) return '*'.repeat(matched.length);
      return matched[0] + '*'.repeat(matched.length - 2) + matched[matched.length - 1];
    });
  }
  return result;
}

export function containsBlockedLanguage(text: string): boolean {
  const lower = text.toLowerCase();
  return BLOCKED_TERMS.some((term) => {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}\\b`, 'i');
    return regex.test(lower);
  });
}

export function buildInviteUrl(origin: string, roomId: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `${cleanOrigin}/?room=${encodeURIComponent(roomId)}`;
}

export function extractRoomIdFromSearch(search: string): string | null {
  try {
    const params = new URLSearchParams(search);
    const room = params.get('room')?.trim() ?? '';
    if (!room || !isValidRoomCode(room)) {
      return null;
    }
    return room;
  } catch {
    return null;
  }
}
