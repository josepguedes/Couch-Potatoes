import { Link, Navigate, useParams } from 'react-router-dom';
import { Avatar } from '@/components/Avatar';
import { askFirst } from '@/components/confirm/confirm';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { useAdminUsers } from '@/features/admin/hooks';
import { useMyProfile } from '@/features/profiles/hooks';
import { useI18n } from '@/i18n/i18n';
import { ChatThread } from './ChatThread';
import { useAccessChats, useDeleteChat } from './hooks';

/** The owner's chat with one account, inside the back office. */
export function AdminChatPage() {
  const { t } = useI18n();
  const { userId } = useParams();
  const { data: profile } = useMyProfile();
  const { data: users, isPending, isError } = useAdminUsers();
  const chats = useAccessChats();
  const remove = useDeleteChat();

  if (profile && profile.role !== 'owner') return <Navigate to="/admin" replace />;
  if (isPending) return <Spinner className="text-accent size-8" />;
  if (isError) return <Alert tone="error">{t('error.generic')}</Alert>;
  const user = users.find((u) => u.id === userId);
  if (!user || user.id === profile?.id) return <Navigate to="/admin" replace />;
  const messages = chats.filter((c) => c.user_id === user.id);

  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <Link to="/admin" className="text-muted hover:text-text self-start text-sm font-medium">
        ← {t('admin.nav.users')}
      </Link>
      <div className="cp-panel flex flex-col gap-4 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <Avatar name={user.display_name} url={user.avatar_url} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{user.display_name}</p>
            <p className="text-muted truncate text-sm">{user.email}</p>
          </div>
          {messages.length > 0 && (
            <Button
              variant="ghost"
              loading={remove.isPending}
              onClick={() =>
                void askFirst(
                  t('chat.confirmDelete', { name: user.display_name }),
                  t('chat.delete'),
                ).then((ok) => ok && remove.mutate(user.id))
              }
            >
              {t('chat.delete')}
            </Button>
          )}
        </div>
        {remove.isError && <Alert tone="error">{t('error.generic')}</Alert>}
        {/* A new person starts with an empty box. */}
        <ChatThread key={user.id} userId={user.id} messages={messages} iAmAdmin />
      </div>
    </div>
  );
}
