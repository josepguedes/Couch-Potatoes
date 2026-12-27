import { Navigate } from 'react-router-dom';
import { Spinner } from '@/components/ui/Spinner';
import { useI18n } from '@/i18n/i18n';
import { ChatThread } from './ChatThread';
import { useMyAccessChat } from './hooks';
import { useMyProfile } from '@/features/profiles/hooks';

/** The chat with the owner, for whoever the owner wrote to. */
export function ChatPage() {
  const { t } = useI18n();
  const { isPending } = useMyProfile();
  const { userId, messages, loading } = useMyAccessChat();

  if (isPending || loading) {
    return (
      <div className="grid place-items-center py-24">
        <Spinner className="text-accent size-8" />
      </div>
    );
  }
  // No chat, or it was closed: the profile says where the account stands.
  if (!userId || messages.length === 0) return <Navigate to="/profile" replace />;

  return (
    <div className="mx-auto w-full max-w-lg px-4 py-10">
      <h1 className="text-2xl font-bold">{t('chat.title')}</h1>
      <p className="text-muted mt-1 mb-5 text-sm">{t('chat.sub')}</p>
      <div className="border-border bg-surface rounded-2xl border p-4">
        <ChatThread userId={userId} messages={messages} iAmAdmin={false} />
      </div>
    </div>
  );
}
