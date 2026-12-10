import { useCallback, useEffect, useRef, useState } from 'react';
import {
  computeSafetyFingerprint,
  decryptText,
  deriveSharedAesKey,
  encryptText,
  exportPublicKeyBase64,
  generateEphemeralKeyPair,
  importPublicKeyBase64,
} from '../utils/crypto.ts';
import {
  buildInviteUrl,
  extractRoomIdFromSearch,
  validateOutgoingMessage,
} from '../utils/safety.ts';

export type ConnectionState = 'connecting' | 'ready' | 'error';
export type ViewState = 'lobby' | 'searching' | 'waiting_room' | 'chatting' | 'ended';
export type EndReason = 'you_left' | 'peer_left' | 'peer_disconnected' | 'reported' | null;

export interface ChatMessage {
  id: string;
  sender: 'self' | 'peer' | 'system';
  text: string;
  sentAt: number;
  encrypted: boolean;
}

export function useEncryptedChat() {
  const [connectionState, setConnectionState] = useState<ConnectionState>('connecting');
  const [onlineCount, setOnlineCount] = useState<number>(1);
  const [viewState, setViewState] = useState<ViewState>('lobby');
  const [roomId, setRoomId] = useState<string | null>(null);
  const [roomMode, setRoomMode] = useState<'random' | 'private' | null>(null);
  const [peerLabel, setPeerLabel] = useState<string>('Stranger');
  const [sharedTopics, setSharedTopics] = useState<string[]>([]);
  const [fingerprint, setFingerprint] = useState<string | null>(null);
  const [e2eeReady, setE2eeReady] = useState<boolean>(false);
  const [peerTyping, setPeerTyping] = useState<boolean>(false);
  const [endReason, setEndReason] = useState<EndReason>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const keyPairRef = useRef<CryptoKeyPair | null>(null);
  const myPubB64Ref = useRef<string | null>(null);
  const aesKeyRef = useRef<CryptoKey | null>(null);
  const pendingRoomJoinRef = useRef<string | null>(extractRoomIdFromSearch(window.location.search));
  const typingTimeoutRef = useRef<number | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);

  const wipeCryptoState = useCallback(() => {
    keyPairRef.current = null;
    myPubB64Ref.current = null;
    aesKeyRef.current = null;
    setFingerprint(null);
    setE2eeReady(false);
    setPeerTyping(false);
  }, []);

  const sendWs = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      return false;
    }
    ws.send(JSON.stringify(payload));
    return true;
  }, []);

  const startHandshake = useCallback(async () => {
    wipeCryptoState();
    try {
      const pair = await generateEphemeralKeyPair();
      const pubB64 = await exportPublicKeyBase64(pair.publicKey);
      keyPairRef.current = pair;
      myPubB64Ref.current = pubB64;
      sendWs({ type: 'signal:pubkey', publicKey: pubB64 });
    } catch {
      setErrorBanner('Your browser could not initialize Web Crypto encryption.');
    }
  }, [sendWs, wipeCryptoState]);

  const handlePeerPublicKey = useCallback(async (peerPubB64: string) => {
    if (!keyPairRef.current || !myPubB64Ref.current) {
      const pair = await generateEphemeralKeyPair();
      const pubB64 = await exportPublicKeyBase64(pair.publicKey);
      keyPairRef.current = pair;
      myPubB64Ref.current = pubB64;
      sendWs({ type: 'signal:pubkey', publicKey: pubB64 });
    }
    try {
      const peerKey = await importPublicKeyBase64(peerPubB64);
      const shared = await deriveSharedAesKey(keyPairRef.current.privateKey, peerKey);
      const fp = await computeSafetyFingerprint(myPubB64Ref.current!, peerPubB64);
      aesKeyRef.current = shared;
      setFingerprint(fp);
      setE2eeReady(true);
    } catch {
      setErrorBanner('Failed to complete encrypted key exchange with peer.');
    }
  }, [sendWs]);

  useEffect(() => {
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;
      setConnectionState('connecting');

      ws.onopen = () => {
        if (disposed) {
          ws.close();
          return;
        }
        setConnectionState('ready');
        setErrorBanner(null);
      };

      ws.onmessage = async (event) => {
        let data: Record<string, unknown>;
        try {
          data = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }

        const type = typeof data.type === 'string' ? data.type : '';

        if (type === 'session:ready') {
          if (typeof data.onlineCount === 'number') {
            setOnlineCount(data.onlineCount);
          }
          if (pendingRoomJoinRef.current) {
            const targetRoom = pendingRoomJoinRef.current;
            pendingRoomJoinRef.current = null;
            ws.send(JSON.stringify({ type: 'room:join', roomId: targetRoom }));
          } else {
            const params = new URLSearchParams(window.location.search);
            if (params.get('autostart') === '1') {
              ws.send(JSON.stringify({ type: 'room:create' }));
            }
          }
          return;
        }

        if (type === 'stats:update') {
          if (typeof data.onlineCount === 'number') {
            setOnlineCount(data.onlineCount);
          }
          return;
        }

        if (type === 'queue:waiting') {
          wipeCryptoState();
          setRoomId(null);
          setRoomMode('random');
          setMessages([]);
          setEndReason(null);
          setViewState('searching');
          return;
        }

        if (type === 'room:waiting') {
          wipeCryptoState();
          const newRoomId = typeof data.roomId === 'string' ? data.roomId : '';
          setRoomId(newRoomId);
          setRoomMode('private');
          setMessages([]);
          setEndReason(null);
          setViewState('waiting_room');
          if (newRoomId) {
            const nextUrl = `/?room=${encodeURIComponent(newRoomId)}`;
            if (window.location.search !== `?room=${encodeURIComponent(newRoomId)}`) {
              window.history.replaceState(null, '', nextUrl);
            }
          }
          return;
        }

        if (type === 'room:matched') {
          const matchedRoomId = typeof data.roomId === 'string' ? data.roomId : '';
          const mode = data.mode === 'private' ? 'private' : 'random';
          const topics = Array.isArray(data.sharedTopics)
            ? data.sharedTopics.filter((t): t is string => typeof t === 'string')
            : [];
          const label = typeof data.peerLabel === 'string' ? data.peerLabel : 'Stranger';

          setRoomId(matchedRoomId);
          setRoomMode(mode);
          setSharedTopics(topics);
          setPeerLabel(label);
          setMessages([]);
          setEndReason(null);
          setErrorBanner(null);
          setViewState('chatting');

          if (mode === 'private' && matchedRoomId) {
            window.history.replaceState(null, '', `/?room=${encodeURIComponent(matchedRoomId)}`);
          }
          await startHandshake();
          return;
        }

        if (type === 'signal:pubkey') {
          const pubKey = typeof data.publicKey === 'string' ? data.publicKey : '';
          if (pubKey) {
            await handlePeerPublicKey(pubKey);
          }
          return;
        }

        if (type === 'chat:typing') {
          setPeerTyping(Boolean(data.isTyping));
          if (typingTimeoutRef.current) {
            window.clearTimeout(typingTimeoutRef.current);
          }
          if (data.isTyping) {
            typingTimeoutRef.current = window.setTimeout(() => setPeerTyping(false), 4000);
          }
          return;
        }

        if (type === 'chat:message') {
          const ciphertext = typeof data.ciphertext === 'string' ? data.ciphertext : '';
          const iv = typeof data.iv === 'string' ? data.iv : '';
          const id = typeof data.id === 'string' ? data.id : `${Date.now()}-${Math.random()}`;
          const sentAt = typeof data.sentAt === 'number' ? data.sentAt : Date.now();

          if (!aesKeyRef.current || !ciphertext || !iv) return;
          try {
            const plaintext = await decryptText(aesKeyRef.current, ciphertext, iv);
            setPeerTyping(false);
            setMessages((prev) => {
              if (prev.some((m) => m.id === id)) return prev;
              return [
                ...prev,
                { id, sender: 'peer', text: plaintext, sentAt, encrypted: true },
              ];
            });
          } catch {
            setErrorBanner('Received a message that could not be verified or decrypted.');
          }
          return;
        }

        if (type === 'peer:left') {
          const reason = data.reason === 'disconnected' ? 'peer_disconnected' : 'peer_left';
          wipeCryptoState();
          setEndReason(reason);
          setViewState('ended');
          return;
        }

        if (type === 'error') {
          const msgText = typeof data.message === 'string' ? data.message : 'Connection error.';
          setErrorBanner(msgText);
          return;
        }
      };

      ws.onclose = () => {
        if (disposed) return;
        setConnectionState('error');
        reconnectTimeoutRef.current = window.setTimeout(connect, 2000);
      };
    };

    connect();

    const heartbeat = window.setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'ping' }));
      }
    }, 25000);

    return () => {
      disposed = true;
      window.clearInterval(heartbeat);
      if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
      if (reconnectTimeoutRef.current) window.clearTimeout(reconnectTimeoutRef.current);
      wsRef.current?.close();
    };
  }, [handlePeerPublicKey, startHandshake, wipeCryptoState]);

  const startRandomMatch = useCallback(
    (topics: string[]) => {
      setErrorBanner(null);
      window.history.replaceState(null, '', '/');
      sendWs({ type: 'queue:join', topics });
    },
    [sendWs]
  );

  const cancelSearch = useCallback(() => {
    sendWs({ type: 'queue:leave' });
    setViewState('lobby');
  }, [sendWs]);

  const createPrivateLink = useCallback(() => {
    setErrorBanner(null);
    sendWs({ type: 'room:create' });
  }, [sendWs]);

  const joinPrivateRoom = useCallback(
    (code: string) => {
      setErrorBanner(null);
      sendWs({ type: 'room:join', roomId: code.trim() });
    },
    [sendWs]
  );

  const sendMessage = useCallback(
    async (rawText: string): Promise<boolean> => {
      const check = validateOutgoingMessage(rawText);
      if (!check.valid) {
        setErrorBanner(check.reason ?? 'Invalid message.');
        return false;
      }
      if (!aesKeyRef.current) {
        setErrorBanner('Still establishing end-to-end encryption keys. Wait a moment.');
        return false;
      }
      const id =
        typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const sentAt = Date.now();
      const encrypted = await encryptText(aesKeyRef.current, check.trimmed);

      const sent = sendWs({
        type: 'chat:message',
        id,
        ciphertext: encrypted.ciphertext,
        iv: encrypted.iv,
        sentAt,
      });

      if (!sent) {
        setErrorBanner('Unable to send message — connection interrupted.');
        return false;
      }

      setMessages((prev) => [
        ...prev,
        { id, sender: 'self', text: check.trimmed, sentAt, encrypted: true },
      ]);
      sendWs({ type: 'chat:typing', isTyping: false });
      return true;
    },
    [sendWs]
  );

  const sendTyping = useCallback(
    (isTyping: boolean) => {
      sendWs({ type: 'chat:typing', isTyping });
    },
    [sendWs]
  );

  const leaveChat = useCallback(() => {
    sendWs({ type: 'room:leave' });
    wipeCryptoState();
    setEndReason('you_left');
    setViewState('ended');
  }, [sendWs, wipeCryptoState]);

  const skipToNextStranger = useCallback(
    (topics: string[]) => {
      sendWs({ type: 'room:leave' });
      wipeCryptoState();
      setMessages([]);
      setEndReason(null);
      window.history.replaceState(null, '', '/');
      sendWs({ type: 'queue:join', topics });
    },
    [sendWs, wipeCryptoState]
  );

  const reportAndBlockPeer = useCallback(
    (reason: string) => {
      sendWs({ type: 'peer:report', reason });
      wipeCryptoState();
      setEndReason('reported');
      setViewState('ended');
    },
    [sendWs, wipeCryptoState]
  );

  const returnToLobby = useCallback(() => {
    sendWs({ type: 'queue:leave' });
    sendWs({ type: 'room:leave' });
    wipeCryptoState();
    setRoomId(null);
    setRoomMode(null);
    setMessages([]);
    setEndReason(null);
    setErrorBanner(null);
    window.history.replaceState(null, '', '/');
    setViewState('lobby');
  }, [sendWs, wipeCryptoState]);

  const inviteUrl = roomId ? buildInviteUrl(window.location.origin, roomId) : null;

  return {
    connectionState,
    onlineCount,
    viewState,
    roomId,
    roomMode,
    peerLabel,
    sharedTopics,
    fingerprint,
    e2eeReady,
    peerTyping,
    endReason,
    messages,
    errorBanner,
    inviteUrl,
    clearError: () => setErrorBanner(null),
    startRandomMatch,
    cancelSearch,
    createPrivateLink,
    joinPrivateRoom,
    sendMessage,
    sendTyping,
    leaveChat,
    skipToNextStranger,
    reportAndBlockPeer,
    returnToLobby,
  };
}
