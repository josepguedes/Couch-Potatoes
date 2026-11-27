import { useI18n } from '@/i18n/i18n';

export function Footer() {
  const { t } = useI18n();

  return (
    <footer className="border-border/60 border-t pb-24 md:pb-0">
      <div className="text-muted mx-auto flex max-w-screen-2xl flex-col gap-2 px-4 py-6 text-xs lg:px-8">
        <p>
          <a
            href="https://www.themoviedb.org/"
            target="_blank"
            rel="noreferrer"
            className="text-text font-semibold underline-offset-2 hover:underline"
          >
            TMDB
          </a>{' '}
          — {t('footer.tmdb')}
        </p>
        <p>
          <a
            href="https://www.justwatch.com/pt"
            target="_blank"
            rel="noreferrer"
            className="text-text font-semibold underline-offset-2 hover:underline"
          >
            JustWatch
          </a>{' '}
          — {t('footer.justwatch')}
        </p>
        <p>{t('footer.private')}</p>
      </div>
    </footer>
  );
}
