import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Flag,
  KeyRound,
  Lock,
  LogOut,
  RefreshCw,
  Send,
  Shield,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { ChatMessage, EndReason } from '../hooks/useEncryptedChat.ts';
import {
  MAX_MESSAGE_LENGTH,
  maskUnsafeLanguage,
  parseMessageSegments,
} from '../utils/safety.ts';
import { PaperboatLogo } from './PaperboatLogo.tsx';

interface ChatWorkspaceProps {
  roomId: string | null;
  roomMode: 'random' | 'private' | null;
  peerLabel: string;
  sharedTopics: string[];
  fingerprint: string | null;
  e2eeReady: boolean;
  peerTyping: boolean;
  messages: ChatMessage[];
  ended: boolean;
  endReason: EndReason;
  inviteUrl: string | null;
  errorBanner: string | null;
  onClearError: () => void;
  onSendMessage: (text: string) => Promise<boolean>;
  onTyping: (isTyping: boolean) => void;
  onLeave: () => void;
  onNextStranger: () => void;
  onCreatePrivate: () => void;
  onReportAndBlock: (reason: string) => void;
  onReturnHome: () => void;
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function ChatWorkspace({
  roomId,
  roomMode,
  peerLabel,
  sharedTopics,
  fingerprint,
  e2eeReady,
  peerTyping,
  messages,
  ended,
  endReason,
  inviteUrl,
  errorBanner,
  onClearError,
  onSendMessage,
  onTyping,
  onLeave,
  onNextStranger,
  onCreatePrivate,
  onReportAndBlock,
  onReturnHome,
}: ChatWorkspaceProps) {
  const [draft, setDraft] = useState('');
  const [safeMode, setSafeMode] = useState(true);
  const [revealedUrls, setRevealedUrls] = useState<Record<string, boolean>>({});
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState('Harassment or abuse');
  const [copiedLink, setCopiedLink] = useState(false);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, peerTyping, ended]);

  const handleCopyInvite = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDraftChange = (value: string) => {
    setDraft(value);
    if (ended) return;
    onTyping(value.trim().length > 0);
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => {
      onTyping(false);
    }, 2000);
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (ended || !e2eeReady) return;
    const textToSend = draft;
    if (!textToSend.trim()) return;
    const ok = await onSendMessage(textToSend);
    if (ok) {
      setDraft('');
      onTyping(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSubmit();
    }
  };

  const endMessage = (() => {
    switch (endReason) {
      case 'you_left':
        return 'You left the chat. Your messages have been cleared.';
      case 'peer_left':
        return 'The other person left the chat. Your messages have been cleared.';
      case 'peer_disconnected':
        return 'The other person disconnected. Your messages have been cleared.';
      case 'reported':
        return 'Peer blocked and reported. You will not be matched with this session again.';
      default:
        return 'Conversation ended.';
    }
  })();

  return (
    <div className="mx-auto flex h-[calc(100dvh-4rem)] max-w-4xl flex-col px-2 py-3 sm:px-6 sm:py-5">
      <div className="flex flex-1 flex-col overflow-hidden rounded-3xl border border-[#EFE3D2] bg-white dark:border-[#252C4D] dark:bg-[#171C33]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFE6D8] px-4 py-3.5 sm:px-6 dark:border-[#252C4D]">
          <div className="flex items-center gap-3 min-w-0">
            <PaperboatLogo className="h-9 w-9 shrink-0" />
            <div className="min-w-0">
              <h1 className="font-display text-base font-bold text-[#1E1B2E] dark:text-[#F8F7FF] truncate">
                {roomMode === 'private' ? `Private Room · ${roomId ?? ''}` : peerLabel}
              </h1>

              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#6B6680] dark:text-[#9CA3C7]">
                {e2eeReady && !ended ? (
                  <button
                    type="button"
                    onClick={() => setShowKeyModal(true)}
                    className="inline-flex items-center gap-1.5 font-semibold text-[#0F766E] hover:text-[#0B5A54] dark:text-[#2DD4BF] dark:hover:text-[#5EEAD4] cursor-pointer"
                  >
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>End-to-end encrypted</span>
                    <span aria-hidden="true">·</span>
                    <span className="underline decoration-dotted underline-offset-2">
                      Verify code
                    </span>
                  </button>
                ) : ended ? (
                  <span>Chat closed</span>
                ) : (
                  <span>Connecting encryption...</span>
                )}

                {sharedTopics.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#4F46E5] dark:text-[#A5B4FC] font-medium">
                      Shared: {sharedTopics.join(', ')}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSafeMode((prev) => !prev)}
              aria-pressed={safeMode}
              title="Masks harsh terms and hides external URLs until revealed"
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                safeMode
                  ? 'border-[#0284C7]/30 bg-[#E0F2FE] text-[#0369A1] hover:bg-[#BAE6FD] dark:border-[#38BDF8]/30 dark:bg-[#152844] dark:text-[#7DD3FC] dark:hover:bg-[#1C3559]'
                  : 'border-[#E7DCCB] bg-[#FFFBF5] text-[#5B5670] hover:bg-[#FFF0DB] dark:border-[#2A3154] dark:bg-[#1E2440] dark:text-[#B4B9D6]'
              }`}
            >
              <Shield className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Safe Mode: {safeMode ? 'On' : 'Off'}</span>
            </button>

            {roomMode === 'private' && inviteUrl && !ended && (
              <button
                type="button"
                onClick={handleCopyInvite}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#0F766E]/30 bg-[#E6FAF7] px-3 text-xs font-semibold text-[#0F766E] hover:bg-[#CCF5EE] dark:border-[#2DD4BF]/30 dark:bg-[#132B33] dark:text-[#5EEAD4] dark:hover:bg-[#183842] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedLink ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
              </button>
            )}

            {!ended && roomMode === 'random' && (
              <button
                type="button"
                onClick={onNextStranger}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#6366F1]/30 bg-[#EEF2FF] px-3 text-xs font-semibold text-[#4338CA] hover:bg-[#E0E7FF] dark:border-[#818CF8]/30 dark:bg-[#21234A] dark:text-[#A5B4FC] dark:hover:bg-[#2B2E5E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Next Stranger</span>
              </button>
            )}

            {!ended && (
              <>
                <button
                  type="button"
                  onClick={() => setShowReportModal(true)}
                  aria-label="Report and block stranger"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#F59E0B]/35 bg-[#FEF3C7] px-3 text-xs font-semibold text-[#92400E] hover:bg-[#FDE68A] dark:border-[#FBBF24]/30 dark:bg-[#2D261C] dark:text-[#FCD34D] dark:hover:bg-[#3A3022] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Report</span>
                </button>

                <button
                  type="button"
                  onClick={onLeave}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E11D48]/25 bg-[#FFE4E6] px-3 text-xs font-semibold text-[#BE123C] hover:bg-[#FECDD3] dark:border-[#FB7185]/30 dark:bg-[#331B29] dark:text-[#FDA4AF] dark:hover:bg-[#442235] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>End</span>
                </button>
              </>
            )}
          </div>
        </div>

        {errorBanner && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 border-b border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorBanner}</span>
            </div>
            <button
              type="button"
              onClick={onClearError}
              aria-label="Dismiss error"
              className="rounded p-1 hover:bg-red-100 dark:hover:bg-red-900/40 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        <div
          className="flex-1 overflow-y-auto px-4 py-5 sm:px-6 space-y-4 bg-[#FFF9F2] dark:bg-[#101325]"
          aria-live="polite"
          data-testid="message-stream"
        >
          {messages.length === 0 && !ended && (
            <div className="mx-auto max-w-md py-12 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E6FAF7] text-[#0F766E] dark:bg-[#152E36] dark:text-[#2DD4BF]">
                <Lock className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="mt-4 font-display text-base font-bold text-[#1E1B2E] dark:text-[#F8F7FF]">
                {e2eeReady ? 'Your chat is end-to-end encrypted' : 'Setting up your encrypted chat'}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#5B5670] dark:text-[#B4B9D6]">
                Say hi! Only the two of you can read these messages, and everything disappears as soon as you leave.
              </p>
            </div>
          )}

          {messages.map((msg) => {
            const isSelf = msg.sender === 'self';
            const displayBody =
              safeMode && !isSelf ? maskUnsafeLanguage(msg.text) : msg.text;
            const segments = parseMessageSegments(displayBody);

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[82%] sm:max-w-[72%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed break-words ${
                    isSelf
                      ? 'bg-[#D9482B] text-white dark:bg-[#E25538]'
                      : 'border border-[#EFE3D2] bg-white text-[#1E1B2E] dark:border-[#2A3154] dark:bg-[#1A203A] dark:text-[#F8F7FF]'
                  }`}
                >
                  <p className="whitespace-pre-wrap">
                    {segments.map((seg, idx) => {
                      if (seg.type === 'text') {
                        return <span key={idx}>{seg.value}</span>;
                      }
                      const revealKey = `${msg.id}-${idx}`;
                      const isRevealed = Boolean(revealedUrls[revealKey]);

                      if (safeMode && !isSelf && !isRevealed) {
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() =>
                              setRevealedUrls((prev) => ({ ...prev, [revealKey]: true }))
                            }
                            className="mx-0.5 inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-300 cursor-pointer"
                          >
                            <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                            <span>External link hidden — Reveal</span>
                          </button>
                        );
                      }

                      if (seg.safeHref) {
                        return (
                          <a
                            key={idx}
                            href={seg.safeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`underline underline-offset-2 ${
                              isSelf
                                ? 'text-amber-100 hover:text-white'
                                : 'text-[#0284C7] hover:text-[#0369A1] dark:text-[#38BDF8] dark:hover:text-[#7DD3FC]'
                            }`}
                          >
                            {seg.value}
                          </a>
                        );
                      }

                      return <span key={idx}>{seg.value}</span>;
                    })}
                  </p>
                </div>

                <span className="mt-1 px-1 text-[11px] tabular-nums text-[#7C7691] dark:text-[#8E95BA]">
                  {isSelf ? 'You' : peerLabel} <span aria-hidden="true">·</span> {formatTime(msg.sentAt)}
                </span>
              </div>
            );
          })}

          {peerTyping && !ended && (
            <div className="flex items-center gap-2 text-xs font-medium text-[#0F766E] dark:text-[#5EEAD4]">
              <span>{peerLabel} is typing...</span>
            </div>
          )}

          {ended && (
            <div className="mx-auto my-6 max-w-lg border-t border-[#EFE3D2] pt-6 text-center dark:border-[#252C4D]">
              <p className="text-sm font-medium text-[#332E47] dark:text-[#E2E5F5]">
                {endMessage}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={onNextStranger}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#D9482B] px-4 text-xs font-semibold text-white hover:bg-[#C03A20] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Find Another Stranger</span>
                </button>
                <button
                  type="button"
                  onClick={onCreatePrivate}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#0F766E]/30 bg-[#E6FAF7] px-4 text-xs font-semibold text-[#0F766E] hover:bg-[#CCF5EE] dark:border-[#2DD4BF]/30 dark:bg-[#132B33] dark:text-[#5EEAD4] dark:hover:bg-[#183842] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>New Private Link</span>
                </button>
                <button
                  type="button"
                  onClick={onReturnHome}
                  className="inline-flex h-10 items-center rounded-xl px-3 text-xs font-medium text-[#6B6680] hover:text-[#1E1B2E] dark:text-[#9CA3C7] dark:hover:text-[#F8F7FF] cursor-pointer"
                >
                  Back to Home
                </button>
              </div>
            </div>
          )}

          <div ref={listEndRef} />
        </div>

        <form
          onSubmit={handleSubmit}
          className="border-t border-[#EFE6D8] bg-white p-3 sm:p-4 dark:border-[#252C4D] dark:bg-[#171C33]"
        >
          <label htmlFor="chat-composer" className="sr-only">
            Write an encrypted message
          </label>
          <div className="flex items-end gap-2.5">
            <textarea
              id="chat-composer"
              rows={1}
              maxLength={MAX_MESSAGE_LENGTH}
              value={draft}
              onChange={(e) => handleDraftChange(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={ended || !e2eeReady}
              placeholder={
                ended
                  ? 'Conversation ended'
                  : e2eeReady
                  ? 'Write an encrypted message... (Enter to send)'
                  : 'Setting up encryption...'
              }
              className="min-h-[44px] max-h-32 flex-1 resize-none rounded-2xl border border-[#E7DCCB] bg-[#FFFBF5] px-4 py-2.5 text-sm text-[#1E1B2E] placeholder:text-[#9A94AE] focus:border-[#D9482B] focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:border-[#2A3154] dark:bg-[#0E1120] dark:text-[#F8F7FF] dark:placeholder:text-[#6D7499] dark:focus:border-[#FF8A6B]"
            />
            <button
              type="submit"
              disabled={ended || !e2eeReady || !draft.trim()}
              aria-label="Send message"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl bg-[#D9482B] px-4 text-sm font-semibold text-white hover:bg-[#C03A20] disabled:cursor-not-allowed disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </div>
          <div className="mt-1.5 flex items-center justify-between px-1 text-[11px] text-[#7C7691] dark:text-[#8E95BA]">
            <span>Shift + Enter for new line</span>
            <span className="tabular-nums">
              {draft.length}/{MAX_MESSAGE_LENGTH}
            </span>
          </div>
        </form>
      </div>

      {showKeyModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="key-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0E1120]/65 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-3xl border border-[#EFE3D2] bg-white p-6 dark:border-[#252C4D] dark:bg-[#171C33]">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <KeyRound className="h-5 w-5 text-[#0F766E] dark:text-[#2DD4BF]" aria-hidden="true" />
                <h2 id="key-modal-title" className="font-display text-lg font-bold text-[#1E1B2E] dark:text-[#F8F7FF]">
                  End-to-End Encryption Code
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowKeyModal(false)}
                aria-label="Close key verification dialog"
                className="rounded-lg p-1.5 text-[#6B6680] hover:bg-[#FFF0DB] dark:text-[#9CA3C7] dark:hover:bg-[#22294A] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <p className="mt-3 text-sm leading-relaxed text-[#5B5670] dark:text-[#B4B9D6]">
              If both of your screens show this exact same code, only the two of you can read these messages.
            </p>

            <div className="mt-5 rounded-2xl border border-[#C6EBE5] bg-[#F2FCFA] p-4 text-center font-mono text-base font-semibold tracking-wider tabular-nums text-[#0F766E] dark:border-[#1E3F44] dark:bg-[#0E1120] dark:text-[#5EEAD4]">
              {fingerprint ?? 'Generating...'}
            </div>

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setShowKeyModal(false)}
                className="h-10 rounded-xl bg-[#D9482B] px-4 text-xs font-semibold text-white hover:bg-[#C03A20] cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {showReportModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="report-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0E1120]/65 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-3xl border border-[#EFE3D2] bg-white p-6 dark:border-[#252C4D] dark:bg-[#171C33]">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <Flag className="h-5 w-5 text-[#D97706] dark:text-[#FBBF24]" aria-hidden="true" />
                <h2 id="report-modal-title" className="font-display text-lg font-bold text-[#1E1B2E] dark:text-[#F8F7FF]">
                  Report & Block Stranger
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowReportModal(false)}
                aria-label="Close report dialog"
                className="rounded-lg p-1.5 text-[#6B6680] hover:bg-[#FFF0DB] dark:text-[#9CA3C7] dark:hover:bg-[#22294A] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <p className="mt-3 text-sm leading-relaxed text-[#5B5670] dark:text-[#B4B9D6]">
              Submitting a report immediately ends the conversation and prevents this session from matching with you again.
            </p>

            <fieldset className="mt-4 space-y-2">
              <legend className="text-xs font-medium text-[#332E47] dark:text-[#E2E5F5]">
                Select a reason
              </legend>
              {[
                'Harassment or abuse',
                'Spam or suspicious links',
                'Inappropriate content',
                'Other safety concern',
              ].map((option) => (
                <label
                  key={option}
                  className="flex items-center gap-2.5 rounded-xl border border-[#EFE3D2] px-3 py-2.5 text-sm text-[#1E1B2E] hover:bg-[#FFF8F0] dark:border-[#2A3154] dark:text-[#F8F7FF] dark:hover:bg-[#1E2440] cursor-pointer"
                >
                  <input
                    type="radio"
                    name="report-reason"
                    value={option}
                    checked={reportReason === option}
                    onChange={() => setReportReason(option)}
                    className="accent-[#D9482B]"
                  />
                  <span>{option}</span>
                </label>
              ))}
            </fieldset>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowReportModal(false)}
                className="h-10 rounded-xl border border-[#E7DCCB] px-4 text-xs font-medium text-[#332E47] hover:bg-[#FFF0DB] dark:border-[#2A3154] dark:text-[#E2E5F5] dark:hover:bg-[#22294A] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowReportModal(false);
                  onReportAndBlock(reportReason);
                }}
                className="h-10 rounded-xl bg-[#D9482B] px-4 text-xs font-semibold text-white hover:bg-[#C03A20] cursor-pointer"
              >
                Block & End Chat
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
