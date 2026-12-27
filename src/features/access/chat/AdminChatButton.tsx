import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n/i18n';
import type { AccessMessage } from '@/lib/database.types';
import { useUnread } from './hooks';
import { UnreadBadge } from './UnreadBadge';

/** From the queue or the list of accounts, to the chat page with that person. */
export function AdminChatButton({
  userId,
  messages,
}: {
  userId: string;
  messages: AccessMessage[];
}) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const unread = useUnread(userId, messages, true);

  return (
    <Button variant="secondary" onClick={() => navigate(`/admin/chat/${userId}`)}>
      {t(messages.length ? 'chat.title' : 'chat.start')}
      <UnreadBadge count={unread} />
    </Button>
  );
}
