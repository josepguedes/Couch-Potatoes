import { Link } from 'react-router-dom';
import { useI18n } from '@/i18n/i18n';
import { homePath } from '@/lib/desktop';

export function NotFound() {
  const { t } = useI18n();

  return (
    <section className="grid place-items-center py-24 text-center">
      <h1 className="text-3xl font-bold">{t('notFound.title')}</h1>
      <Link to={homePath} className="bg-accent text-bg mt-4 rounded-lg px-4 py-2 font-semibold">
        {t('notFound.back')}
      </Link>
    </section>
  );
}
