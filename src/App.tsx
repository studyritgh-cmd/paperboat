import { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { ChatWorkspace } from './components/ChatWorkspace.tsx';
import { LobbyView } from './components/LobbyView.tsx';
import { TopBar } from './components/TopBar.tsx';
import { WaitingView } from './components/WaitingView.tsx';
import { useEncryptedChat } from './hooks/useEncryptedChat.ts';

function getInitialTheme(): boolean {
  try {
    const saved = window.localStorage.getItem('parley-theme');
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  } catch {
    return false;
  }
}

export default function App() {
  const [isDark, setIsDark] = useState<boolean>(getInitialTheme);
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);

  const chat = useEncryptedChat();

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem('parley-theme', isDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [isDark]);

  const handleToggleTopic = (topic: string) => {
    if (topic === 'Anything') {
      setSelectedTopics([]);
      return;
    }
    setSelectedTopics((prev) => {
      if (prev.includes(topic)) {
        return prev.filter((item) => item !== topic);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), topic];
      }
      return [...prev, topic];
    });
  };

  const inSession = chat.viewState !== 'lobby';

  return (
    <div className="min-h-screen bg-[#FFFBF5] text-[#1E1B2E] dark:bg-[#0E1120] dark:text-[#F8F7FF] transition-colors">
      <TopBar
        isDark={isDark}
        onToggleTheme={() => setIsDark((prev) => !prev)}
        inSession={inSession}
        onNavigateHome={chat.returnToLobby}
        onStartRandom={() => chat.startRandomMatch(selectedTopics)}
        onCreatePrivate={chat.createPrivateLink}
      />

      {chat.errorBanner && chat.viewState !== 'chatting' && chat.viewState !== 'ended' && (
        <div className="mx-auto mt-4 max-w-6xl px-4 sm:px-6 lg:px-8">
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
          >
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{chat.errorBanner}</span>
            </div>
            <button
              type="button"
              onClick={chat.clearError}
              aria-label="Dismiss error message"
              className="rounded p-1 hover:bg-red-100 dark:hover:bg-red-900/40 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <main>
        {chat.viewState === 'lobby' && (
          <LobbyView
            onlineCount={chat.onlineCount}
            selectedTopics={selectedTopics}
            onToggleTopic={handleToggleTopic}
            onStartRandom={() => chat.startRandomMatch(selectedTopics)}
            onCreatePrivate={chat.createPrivateLink}
            onJoinCode={chat.joinPrivateRoom}
          />
        )}

        {(chat.viewState === 'searching' || chat.viewState === 'waiting_room') && (
          <WaitingView
            mode={chat.viewState}
            selectedTopics={selectedTopics}
            roomId={chat.roomId}
            inviteUrl={chat.inviteUrl}
            onlineCount={chat.onlineCount}
            onCancel={chat.returnToLobby}
            onSwitchToPrivate={chat.createPrivateLink}
          />
        )}

        {(chat.viewState === 'chatting' || chat.viewState === 'ended') && (
          <ChatWorkspace
            roomId={chat.roomId}
            roomMode={chat.roomMode}
            peerLabel={chat.peerLabel}
            sharedTopics={chat.sharedTopics}
            fingerprint={chat.fingerprint}
            e2eeReady={chat.e2eeReady}
            peerTyping={chat.peerTyping}
            messages={chat.messages}
            ended={chat.viewState === 'ended'}
            endReason={chat.endReason}
            inviteUrl={chat.inviteUrl}
            errorBanner={chat.errorBanner}
            onClearError={chat.clearError}
            onSendMessage={chat.sendMessage}
            onTyping={chat.sendTyping}
            onLeave={chat.leaveChat}
            onNextStranger={() => chat.skipToNextStranger(selectedTopics)}
            onCreatePrivate={chat.createPrivateLink}
            onReportAndBlock={chat.reportAndBlockPeer}
            onReturnHome={chat.returnToLobby}
          />
        )}
      </main>
    </div>
  );
}
