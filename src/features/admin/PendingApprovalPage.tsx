import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { LanguageToggle } from '@/components/LanguageToggle';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import type { Access } from '@/features/access/access';
import { ChatNotice } from '@/features/access/chat/ChatNotice';
import { ChatThread } from '@/features/access/chat/ChatThread';
import { useMyAccessChat, useUnread } from '@/features/access/chat/hooks';
import { UnreadBadge } from '@/features/access/chat/UnreadBadge';
import { useRequestAccess } from '@/features/access/useRequestAccess';
import { profileKeys } from '@/features/profiles/hooks';
import { useI18n } from '@/i18n/i18n';
import { supabase } from '@/lib/supabase';

export function PendingApprovalPage({ name, access }: { name: string; access: Access }) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [checking, setChecking] = useState(false);
  const request = useRequestAccess();
  const chat = useMyAccessChat();
  const unread = useUnread(chat.userId ?? '', chat.messages, false);
  const [tab, setTab] = useState<'status' | 'chat'>('status');
  const hasChat = chat.messages.length > 0;
  const showChat = hasChat && tab === 'chat';
  const state = access === 'none' || access === 'rejected' ? access : 'requested';

  async function checkAgain() {
    setChecking(true);
    await queryClient.invalidateQueries({ queryKey: profileKeys.all });
    setChecking(false);
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-end gap-3 p-4">
        {hasChat && (
          <div className="mr-auto flex gap-1.5">
            {(['status', 'chat'] as const).map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={tab === id}
                onClick={() => setTab(id)}
                className={`min-h-11 rounded-full px-4 text-sm font-medium transition-colors ${
                  tab === id ? 'bg-text/12 text-text' : 'text-muted hover:text-text'
                }`}
              >
                {t(id === 'chat' ? 'chat.title' : 'chat.statusTab')}
                {id === 'chat' && <UnreadBadge count={unread} />}
              </button>
            ))}
          </div>
        )}
        <LanguageToggle />
      </header>
      <main className="grid flex-1 place-items-center px-4 pb-16">
        {showChat ? (
          <div className="border-border bg-surface w-full max-w-md rounded-2xl border p-4">
            <ChatThread userId={chat.userId!} messages={chat.messages} iAmAdmin={false} />
          </div>
        ) : (
          <div className="border-border bg-surface w-full max-w-md rounded-2xl border p-8 text-center">
            <div aria-hidden className="text-5xl">
              🛋️
            </div>
            <h1 className="mt-4 text-2xl font-bold">{t(`pending.${state}.title`, { name })}</h1>
            <p className="text-muted mt-2">{t(`pending.${state}.body`)}</p>
            {request.isError && <Alert tone="error">{t('error.generic')}</Alert>}
            <div className="mt-6 flex flex-col gap-2">
              {state === 'none' ? (
                <Button onClick={() => request.mutate()} loading={request.isPending}>
                  {t('landing.hero.join')}
                </Button>
              ) : (
                <Button onClick={checkAgain} loading={checking}>
                  {t('pending.check')}
                </Button>
              )}
              <Button variant="ghost" onClick={() => supabase.auth.signOut({ scope: 'local' })}>
                {t('auth.signOut')}
              </Button>
            </div>
          </div>
        )}
      </main>
      {unread > 0 && !showChat && <ChatNotice onOpen={() => setTab('chat')} />}
    </div>
  );
}
