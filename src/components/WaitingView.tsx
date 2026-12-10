import { useState } from 'react';
import { Check, Copy, Link2, Loader2, Lock, X } from 'lucide-react';
import { PaperboatLogo } from './PaperboatLogo.tsx';

interface WaitingViewProps {
  mode: 'searching' | 'waiting_room';
  selectedTopics: string[];
  roomId: string | null;
  inviteUrl: string | null;
  onlineCount: number;
  onCancel: () => void;
  onSwitchToPrivate: () => void;
}

export function WaitingView({
  mode,
  selectedTopics,
  roomId,
  inviteUrl,
  onlineCount,
  onCancel,
  onSwitchToPrivate,
}: WaitingViewProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback selection handled silently
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-4rem)] max-w-2xl items-center px-4 py-12 sm:px-6">
      <div className="w-full rounded-3xl border border-[#EFE3D2] bg-white p-6 sm:p-10 dark:border-[#252C4D] dark:bg-[#171C33]">
        <div className="mb-5 flex items-center gap-3">
          <PaperboatLogo className="h-10 w-10 animate-boat-bob" />
          {mode === 'searching' ? (
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#D9482B] dark:text-[#FF8A6B]">
              <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
              <span>Looking for someone online</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
              <Lock className="h-4 w-4" aria-hidden="true" />
              <span>End-to-end encrypted room ready</span>
            </span>
          )}
        </div>

        {mode === 'searching' ? (
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#1E1B2E] dark:text-[#F8F7FF]">
              Finding someone to chat with
            </h1>

            <p className="mt-2 text-sm leading-relaxed text-[#5B5670] dark:text-[#B4B9D6]">
              Hang tight! As soon as another person hops in, we will connect you both in an end-to-end encrypted chat.
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-2 text-xs text-[#6B6680] dark:text-[#9CA3C7]">
              <span className="tabular-nums font-medium text-[#0F766E] dark:text-[#5EEAD4]">
                {onlineCount} {onlineCount === 1 ? 'person' : 'people'} here now
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Topics:{' '}
                {selectedTopics.length > 0 ? selectedTopics.join(', ') : 'Anything'}
              </span>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-[#EFE6D8] pt-6 dark:border-[#252C4D]">
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex h-11 items-center gap-2 rounded-2xl border border-[#E7DCCB] bg-[#FFFBF5] px-5 text-sm font-medium text-[#332E47] hover:bg-[#FFF0DB] dark:border-[#2A3154] dark:bg-[#1E2440] dark:text-[#E7E9F8] dark:hover:bg-[#272F54] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                <span>Cancel</span>
              </button>

              <button
                type="button"
                onClick={onSwitchToPrivate}
                className="inline-flex h-11 items-center gap-2 rounded-2xl bg-[#0F766E] px-5 text-sm font-semibold text-white hover:bg-[#0D625B] dark:bg-[#0D9488] dark:hover:bg-[#0F766E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Link2 className="h-4 w-4" aria-hidden="true" />
                <span>Create a Private Link Instead</span>
              </button>
            </div>
          </div>
        ) : (
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#1E1B2E] dark:text-[#F8F7FF]">
              Share this link to start chatting
            </h1>

            <p className="mt-2 text-sm leading-relaxed text-[#5B5670] dark:text-[#B4B9D6]">
              Anyone with this link can join this two-person room right away.
            </p>

            {inviteUrl && (
              <div className="mt-6">
                <label
                  htmlFor="invite-link-field"
                  className="block text-xs font-medium text-[#6B6680] dark:text-[#9CA3C7]"
                >
                  Shareable invite link
                </label>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    id="invite-link-field"
                    type="text"
                    readOnly
                    value={inviteUrl}
                    onFocus={(e) => e.currentTarget.select()}
                    className="h-11 flex-1 rounded-xl border border-[#E7DCCB] bg-[#FFFBF5] px-3.5 font-mono text-xs text-[#1E1B2E] focus:outline-none dark:border-[#2A3154] dark:bg-[#0E1120] dark:text-[#E7E9F8]"
                  />
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#D9482B] px-5 text-sm font-semibold text-white hover:bg-[#C03A20] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="h-4 w-4" aria-hidden="true" />
                        <span>Copied Link</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" aria-hidden="true" />
                        <span>Copy Invite Link</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[#EFE6D8] pt-5 text-xs text-[#6B6680] dark:border-[#252C4D] dark:text-[#9CA3C7]">
              <div className="flex items-center gap-2">
                <span>Room code:</span>
                <span className="font-mono font-semibold tabular-nums text-[#4F46E5] dark:text-[#A5B4FC]">
                  {roomId}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none text-[#0F766E] dark:text-[#2DD4BF]" aria-hidden="true" />
                <span>Waiting for the other person to join</span>
              </div>
            </div>

            <div className="mt-6">
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#E7DCCB] bg-[#FFFBF5] px-4 text-xs font-medium text-[#332E47] hover:bg-[#FFF0DB] dark:border-[#2A3154] dark:bg-[#1E2440] dark:text-[#E7E9F8] dark:hover:bg-[#272F54] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Leave Room</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
