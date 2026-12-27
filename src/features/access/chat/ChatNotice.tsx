import { Link } from 'react-router-dom';
import { useI18n } from '@/i18n/i18n';

const box =
  'border-accent/50 bg-surface fixed inset-x-3 z-50 flex animate-[cp-appear_.3s_ease-out] items-center gap-3 rounded-2xl border p-4 shadow-2xl sm:left-auto sm:w-96';
const button = 'bg-accent text-bg shrink-0 rounded-full px-4 py-2.5 text-sm font-semibold';

/** Stays up while there is something from the owner still to read. */
export function ChatNotice({
  onOpen,
  className = 'bottom-3',
}: {
  onOpen?: () => void;
  className?: string;
}) {
  const { t } = useI18n();
  return (
    <div role="status" className={`${box} ${className}`}>
      <span aria-hidden className="text-2xl">
        💬
      </span>
      <p className="flex-1 text-left text-sm font-medium">{t('chat.notice')}</p>
      {onOpen ? (
        <button type="button" onClick={onOpen} className={button}>
          {t('chat.open')}
        </button>
      ) : (
        <Link to="/chat" className={button}>
          {t('chat.open')}
        </Link>
      )}
    </div>
  );
}
