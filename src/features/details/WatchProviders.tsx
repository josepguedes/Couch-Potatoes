import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/en';
import { tmdbImage } from '@/lib/tmdb/images';
import type { Provider, RegionProviders } from '@/lib/tmdb/types';

const GROUPS: { key: keyof Omit<RegionProviders, 'link'>; label: MessageKey }[] = [
  { key: 'flatrate', label: 'providers.stream' },
  { key: 'free', label: 'providers.free' },
  { key: 'ads', label: 'providers.ads' },
  { key: 'rent', label: 'providers.rent' },
  { key: 'buy', label: 'providers.buy' },
];

function Logos({ providers }: { providers: Provider[] }) {
  return (
    <ul className="flex flex-wrap gap-2">
      {[...providers]
        .sort((a, b) => a.display_priority - b.display_priority)
        .map((p) => (
          <li key={p.provider_id} title={p.provider_name}>
            <img
              src={tmdbImage(p.logo_path, 'w92')}
              alt={p.provider_name}
              loading="lazy"
              className="border-border size-12 rounded-xl border"
            />
          </li>
        ))}
    </ul>
  );
}

/** "Where to watch" in Portugal. Data: JustWatch via TMDB (attribution required). */
export function WatchProviders({ providers }: { providers: RegionProviders | undefined }) {
  const { t } = useI18n();
  const groups = GROUPS.filter((g) => providers?.[g.key]?.length);

  return (
    <section className="border-border bg-surface flex flex-col gap-4 rounded-2xl border p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">{t('providers.title')}</h2>
        <a
          href="https://www.justwatch.com/pt"
          target="_blank"
          rel="noreferrer"
          className="text-muted hover:text-text text-xs"
        >
          {t('providers.poweredBy')} <span className="font-semibold">JustWatch</span>
        </a>
      </div>

      {groups.length === 0 ? (
        <p className="text-muted text-sm">{t('providers.none')}</p>
      ) : (
        <div className="flex flex-col gap-4">
          {groups.map((g) => (
            <div key={g.key} className="flex flex-col gap-2">
              <h3 className="text-muted text-xs font-semibold tracking-wide uppercase">
                {t(g.label)}
              </h3>
              <Logos providers={providers![g.key]!} />
            </div>
          ))}
        </div>
      )}

      {providers?.link && (
        <a
          href={providers.link}
          target="_blank"
          rel="noreferrer"
          className="text-accent self-start text-sm font-medium hover:underline"
        >
          {t('providers.seeAll')} ↗
        </a>
      )}
    </section>
  );
}
