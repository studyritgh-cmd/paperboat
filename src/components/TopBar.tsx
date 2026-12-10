import { Moon, Sun } from 'lucide-react';
import { PaperboatLogo } from './PaperboatLogo.tsx';

interface TopBarProps {
  isDark: boolean;
  onToggleTheme: () => void;
  inSession: boolean;
  onNavigateHome: () => void;
  onStartRandom: () => void;
  onCreatePrivate: () => void;
}

export function TopBar({
  isDark,
  onToggleTheme,
  inSession,
  onNavigateHome,
  onStartRandom,
  onCreatePrivate,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#EFE6D8] bg-[#FFFBF5]/90 backdrop-blur-md dark:border-[#242A48] dark:bg-[#0E1120]/90">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onNavigateHome}
          className="inline-flex items-center gap-2.5 font-display text-xl font-bold tracking-tight text-[#1E1B2E] dark:text-[#F8F7FF] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#D9482B] rounded-lg cursor-pointer"
        >
          <PaperboatLogo className="h-9 w-9 shrink-0" />
          <span>Paperboat</span>
        </button>

        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5B5670] dark:text-[#B4B9D6]"
        >
          <button
            type="button"
            onClick={onStartRandom}
            className="hover:text-[#D9482B] dark:hover:text-[#FF8A6B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Meet a Stranger
          </button>
          <button
            type="button"
            onClick={onCreatePrivate}
            className="hover:text-[#0F766E] dark:hover:text-[#5EEAD4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Private Link
          </button>
          {inSession ? (
            <button
              type="button"
              onClick={onNavigateHome}
              className="hover:text-[#1E1B2E] dark:hover:text-[#F8F7FF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Home
            </button>
          ) : (
            <a
              href="#how-it-works"
              className="hover:text-[#4F46E5] dark:hover:text-[#A5B4FC] transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
          )}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#E7DCCB] bg-white px-3.5 text-xs font-semibold text-[#332E47] hover:bg-[#FFF3E3] dark:border-[#2A3154] dark:bg-[#171C33] dark:text-[#E7E9F8] dark:hover:bg-[#22294A] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9482B]"
          >
            {isDark ? (
              <Sun className="h-4 w-4 text-[#FBBF24]" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4 text-[#6366F1]" aria-hidden="true" />
            )}
            <span>{isDark ? 'Light mode' : 'Dark mode'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
