import { useI18n } from '@/i18n/i18n';
import type { AppRole } from '@/lib/database.types';

const STYLES: Record<AppRole, string> = {
  owner: 'bg-accent/15 text-accent border-accent/40',
  admin: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
  member: 'bg-surface-2 text-muted border-border',
  banned: 'bg-red-500/15 text-red-300 border-red-500/40',
  pending: 'bg-orange-500/15 text-orange-300 border-orange-500/40',
};

export function RoleBadge({ role }: { role: AppRole }) {
  const { t } = useI18n();
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${STYLES[role]}`}
    >
      {t(`role.${role}`)}
    </span>
  );
}
