import { useState } from 'react';
import { ArrowRight, Link2, Lock, Users } from 'lucide-react';
import { AVAILABLE_TOPICS, extractRoomIdFromSearch } from '../utils/safety.ts';
import { isValidRoomCode } from '../utils/crypto.ts';
import { PaperboatHeroScene } from './PaperboatLogo.tsx';

interface LobbyViewProps {
  onlineCount: number;
  selectedTopics: string[];
  onToggleTopic: (topic: string) => void;
  onStartRandom: () => void;
  onCreatePrivate: () => void;
  onJoinCode: (roomId: string) => void;
}

const TOPIC_COLOR_MAP: Record<string, { active: string; idle: string }> = {
  Anything: {
    active: 'border-[#D9482B] bg-[#D9482B] text-white dark:border-[#E25538] dark:bg-[#E25538]',
    idle: 'border-[#E7DCCB] bg-white text-[#332E47] hover:border-[#FF6B4A] hover:bg-[#FFF0EB] dark:border-[#2A3154] dark:bg-[#171C33] dark:text-[#E2E5F5] dark:hover:border-[#FF8A6B] dark:hover:bg-[#2A2233]',
  },
  Music: {
    active: 'border-[#DB2777] bg-[#DB2777] text-white dark:border-[#EC4899] dark:bg-[#DB2777]',
    idle: 'border-[#F3D5E4] bg-[#FFF7FA] text-[#831843] hover:border-[#EC4899] hover:bg-[#FCE7F3] dark:border-[#3E2846] dark:bg-[#1B1933] dark:text-[#F9A8D4] dark:hover:border-[#F472B6] dark:hover:bg-[#2B2042]',
  },
  Technology: {
    active: 'border-[#0284C7] bg-[#0284C7] text-white dark:border-[#0EA5E9] dark:bg-[#0284C7]',
    idle: 'border-[#CFE8F7] bg-[#F4FAFF] text-[#075985] hover:border-[#38BDF8] hover:bg-[#E0F2FE] dark:border-[#223A58] dark:bg-[#15203B] dark:text-[#7DD3FC] dark:hover:border-[#38BDF8] dark:hover:bg-[#1B2C4F]',
  },
  Books: {
    active: 'border-[#B45309] bg-[#B45309] text-white dark:border-[#D97706] dark:bg-[#B45309]',
    idle: 'border-[#F3E1BD] bg-[#FFFBF0] text-[#78350F] hover:border-[#F59E0B] hover:bg-[#FEF3C7] dark:border-[#423523] dark:bg-[#211E2D] dark:text-[#FCD34D] dark:hover:border-[#FBBF24] dark:hover:bg-[#2D2733]',
  },
  Travel: {
    active: 'border-[#0F766E] bg-[#0F766E] text-white dark:border-[#0D9488] dark:bg-[#0F766E]',
    idle: 'border-[#C6EBE5] bg-[#F2FCFA] text-[#115E59] hover:border-[#14B8A6] hover:bg-[#CCFBF1] dark:border-[#1E3F44] dark:bg-[#132533] dark:text-[#5EEAD4] dark:hover:border-[#2DD4BF] dark:hover:bg-[#19333E]',
  },
  Design: {
    active: 'border-[#7C3AED] bg-[#7C3AED] text-white dark:border-[#8B5CF6] dark:bg-[#7C3AED]',
    idle: 'border-[#E0D4FC] bg-[#F9F6FF] text-[#4C1D95] hover:border-[#A78BFA] hover:bg-[#EDE9FE] dark:border-[#342B59] dark:bg-[#1B1A3B] dark:text-[#C4B5FD] dark:hover:border-[#A78BFA] dark:hover:bg-[#272452]',
  },
  Cinema: {
    active: 'border-[#E11D48] bg-[#E11D48] text-white dark:border-[#F43F5E] dark:bg-[#E11D48]',
    idle: 'border-[#F7D1DA] bg-[#FFF5F7] text-[#881337] hover:border-[#FB7185] hover:bg-[#FFE4E6] dark:border-[#472538] dark:bg-[#221931] dark:text-[#FDA4AF] dark:hover:border-[#FB7185] dark:hover:bg-[#311E3D]',
  },
  Philosophy: {
    active: 'border-[#059669] bg-[#059669] text-white dark:border-[#10B981] dark:bg-[#059669]',
    idle: 'border-[#C7ECD9] bg-[#F2FCF7] text-[#065F46] hover:border-[#34D399] hover:bg-[#D1FAE5] dark:border-[#1E3F39] dark:bg-[#132631] dark:text-[#6EE7B7] dark:hover:border-[#34D399] dark:hover:bg-[#18333D]',
  },
};

export function LobbyView({
  onlineCount,
  selectedTopics,
  onToggleTopic,
  onStartRandom,
  onCreatePrivate,
  onJoinCode,
}: LobbyViewProps) {
  const [roomInput, setRoomInput] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = roomInput.trim();
    if (!raw) {
      setJoinError('Enter a room code or invite link.');
      return;
    }

    let candidate = raw;
    if (raw.includes('room=')) {
      try {
        const parsed = new URL(
          raw.startsWith('http') ? raw : `https://example.com/${raw.replace(/^\//, '')}`
        );
        candidate = extractRoomIdFromSearch(parsed.search) ?? '';
      } catch {
        candidate = '';
      }
    }

    if (!isValidRoomCode(candidate)) {
      setJoinError('That code looks invalid. Check the link or code (example: k4m-9px-2ab).');
      return;
    }

    setJoinError(null);
    onJoinCode(candidate);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
      <section className="grid grid-cols-1 gap-10 py-12 lg:grid-cols-12 lg:items-stretch lg:py-20">
        <div className="flex flex-col justify-between lg:col-span-7">
          <div>
            <p className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5B5670] dark:text-[#B4B9D6]">
              <Lock className="h-3.5 w-3.5 text-[#0F766E] dark:text-[#2DD4BF]" aria-hidden="true" />
              <span>End-to-end encrypted</span>
              <span aria-hidden="true">·</span>
              <span>No sign-up needed</span>
            </p>

            <h1 className="mt-4 font-display text-[clamp(2.35rem,4.3vw,3.75rem)] font-extrabold leading-[1.06] tracking-tight text-[#1E1B2E] dark:text-[#F8F7FF] [text-wrap:balance]">
              Say hello to someone new,{' '}
              <span className="text-[#D9482B] dark:text-[#FF8A6B]">privately.</span>
            </h1>

            <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#4E4964] dark:text-[#C5C9E2]">
              Set a conversation afloat and meet a random stranger anywhere in the world, or share a private link so anyone can join you. Every message is end-to-end encrypted and vanishes when you leave.
            </p>

            <div className="mt-8">
              <div className="flex items-center justify-between gap-4">
                <span className="text-xs font-medium text-[#6B6680] dark:text-[#9CA3C7]">
                  What are you in the mood to chat about? (optional, up to 3)
                </span>
                {selectedTopics.length > 0 && (
                  <button
                    type="button"
                    onClick={() => selectedTopics.forEach(onToggleTopic)}
                    className="text-xs font-semibold text-[#D9482B] hover:text-[#B5371E] dark:text-[#FF8A6B] dark:hover:text-[#FFA891] cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2" role="group" aria-label="Conversation topics">
                {AVAILABLE_TOPICS.map((topic) => {
                  const isActive =
                    topic === 'Anything'
                      ? selectedTopics.length === 0
                      : selectedTopics.includes(topic);
                  const palette = TOPIC_COLOR_MAP[topic] ?? TOPIC_COLOR_MAP.Anything;
                  return (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => onToggleTopic(topic)}
                      aria-pressed={isActive}
                      className={`h-9 rounded-xl border px-3.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9482B] ${
                        isActive ? palette.active : palette.idle
                      }`}
                    >
                      {topic}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <button
                type="button"
                onClick={onStartRandom}
                className="inline-flex h-12 w-full sm:w-auto items-center justify-center gap-2 rounded-2xl bg-[#D9482B] px-6 text-sm font-semibold text-white hover:bg-[#C03A20] active:scale-[0.99] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9482B]"
              >
                <span>Meet a Stranger</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={onCreatePrivate}
                className="inline-flex h-12 w-full sm:w-auto items-center justify-center gap-2 rounded-2xl border border-[#0F766E]/30 bg-[#E6FAF7] px-6 text-sm font-semibold text-[#0F766E] hover:bg-[#CCF5EE] dark:border-[#2DD4BF]/30 dark:bg-[#132B33] dark:text-[#5EEAD4] dark:hover:bg-[#183842] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E]"
              >
                <Link2 className="h-4 w-4" aria-hidden="true" />
                <span>Create a Private Link</span>
              </button>
            </div>

            <form onSubmit={handleJoinSubmit} className="mt-6 max-w-md" noValidate>
              <label
                htmlFor="join-room-input"
                className="block text-xs font-medium text-[#6B6680] dark:text-[#9CA3C7]"
              >
                Got an invite link or room code?
              </label>
              <div className="mt-2 flex items-center gap-2">
                <input
                  id="join-room-input"
                  type="text"
                  value={roomInput}
                  onChange={(e) => {
                    setRoomInput(e.target.value);
                    if (joinError) setJoinError(null);
                  }}
                  placeholder="Paste invite link or code (e.g. k4m-9px-2ab)"
                  className="h-10 flex-1 rounded-xl border border-[#E7DCCB] bg-white px-3.5 text-sm text-[#1E1B2E] placeholder:text-[#9A94AE] focus:border-[#0284C7] focus:outline-none dark:border-[#2A3154] dark:bg-[#171C33] dark:text-[#F8F7FF] dark:placeholder:text-[#6D7499] dark:focus:border-[#38BDF8]"
                />
                <button
                  type="submit"
                  className="h-10 rounded-xl bg-[#4F46E5] px-4 text-sm font-semibold text-white hover:bg-[#4338CA] dark:bg-[#6366F1] dark:hover:bg-[#4F46E5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Join
                </button>
              </div>
              {joinError && (
                <p role="alert" className="mt-2 text-xs text-[#DC2626] dark:text-[#FCA5A5]">
                  {joinError}
                </p>
              )}
            </form>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3 text-xs text-[#6B6680] dark:text-[#9CA3C7]">
            <span className="inline-flex items-center gap-1.5 tabular-nums font-semibold text-[#0F766E] dark:text-[#5EEAD4]">
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              {onlineCount} {onlineCount === 1 ? 'person' : 'people'} here right now
            </span>
            <span aria-hidden="true">·</span>
            <span>End-to-end encrypted</span>
            <span aria-hidden="true">·</span>
            <span>Nothing saved</span>
          </div>
        </div>

        <div className="lg:col-span-5 flex flex-col justify-between rounded-3xl border border-[#EFE3D2] bg-gradient-to-b from-[#FFFDF9] to-[#FFF4E6] p-6 sm:p-8 dark:border-[#252C4D] dark:from-[#171C33] dark:to-[#13172B]">
          <div className="flex flex-1 flex-col items-center justify-center py-2 text-center">
            <PaperboatHeroScene />

            <h2 className="mt-4 font-display text-xl font-bold tracking-tight text-[#1E1B2E] dark:text-[#F8F7FF]">
              One chat, anywhere in the world
            </h2>
            <p className="mt-2 max-w-xs text-sm leading-relaxed text-[#5B5670] dark:text-[#B4B9D6]">
              No profiles, no followers, and no saved history. Just two people sharing a bright little moment together.
            </p>
          </div>

          <div className="mt-4 border-t border-[#EFE3D2] pt-4 text-center dark:border-[#252C4D]">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              End-to-end encrypted in your browser
            </span>
          </div>
        </div>
      </section>

      <section id="how-it-works" className="border-t border-[#EFE6D8] py-14 dark:border-[#242A48]">
        <div className="max-w-2xl">
          <h2 className="font-display text-2xl font-bold tracking-tight text-[#1E1B2E] dark:text-[#F8F7FF]">
            Simple, private, and ready in seconds
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#5B5670] dark:text-[#B4B9D6]">
            Paperboat keeps things light and welcoming so you can jump straight into a great conversation.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="rounded-2xl border border-[#F5D6CE] bg-[#FFF8F6] p-6 dark:border-[#3D2735] dark:bg-[#1B172B]">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#D9482B] font-mono text-xs font-bold text-white">
              01
            </span>
            <h3 className="mt-4 font-display text-base font-bold text-[#1E1B2E] dark:text-[#F8F7FF]">
              Meet someone new
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#5B5670] dark:text-[#B4B9D6]">
              Click Meet a Stranger to pair up with someone online right now, optionally matching on topics you both enjoy.
            </p>
          </div>

          <div className="rounded-2xl border border-[#C6EBE5] bg-[#F4FCFA] p-6 dark:border-[#1E3B42] dark:bg-[#132133]">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#0F766E] font-mono text-xs font-bold text-white">
              02
            </span>
            <h3 className="mt-4 font-display text-base font-bold text-[#1E1B2E] dark:text-[#F8F7FF]">
              Anyone with a link
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#5B5670] dark:text-[#B4B9D6]">
              Create a private link and send it to anyone. Whoever opens the link joins your two-person room right away.
            </p>
          </div>

          <div className="rounded-2xl border border-[#DFD5FA] bg-[#F9F7FF] p-6 dark:border-[#312A54] dark:bg-[#191936]">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#6366F1] font-mono text-xs font-bold text-white">
              03
            </span>
            <h3 className="mt-4 font-display text-base font-bold text-[#1E1B2E] dark:text-[#F8F7FF]">
              End-to-end encrypted
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#5B5670] dark:text-[#B4B9D6]">
              Every message is encrypted between your two browsers and vanishes completely as soon as either person leaves.
            </p>
          </div>
        </div>
      </section>

      <footer className="border-t border-[#EFE6D8] py-8 dark:border-[#242A48]">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center text-xs text-[#6B6680] dark:text-[#9CA3C7]">
          <div className="flex items-center gap-3">
            <span className="font-display font-bold text-[#1E1B2E] dark:text-[#F8F7FF]">Paperboat</span>
            <span aria-hidden="true">·</span>
            <span>End-to-end encrypted stranger chat</span>
          </div>
          <span>Please be kind to one another and keep personal info private.</span>
        </div>
      </footer>
    </div>
  );
}
