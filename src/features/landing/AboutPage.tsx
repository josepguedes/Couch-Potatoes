import { Link } from 'react-router-dom';
import { useI18n } from '@/i18n/i18n';
import { tmdbImage } from '@/lib/tmdb/images';
import { HeroMockup } from './home/HeroMockup';
import { Reveal } from './home/Reveal';
import { useShowcase } from './home/useShowcase';
import { lk, primaryBtn, secondaryBtn, sectionTitle, wrap } from './shared';

/** A loose pile of posters, a little crooked, like films left on the couch. */
const PILE = [
  'left-0 top-8 w-[34%] -rotate-6',
  'left-[22%] top-0 w-[36%] rotate-3',
  'left-[48%] top-10 w-[34%] -rotate-2',
  'left-[12%] top-[46%] w-[32%] rotate-2',
  'left-[42%] top-[44%] w-[36%] -rotate-3',
];

function PosterPile() {
  const posters = useShowcase().slice(0, PILE.length);
  return (
    <div aria-hidden className="relative mx-auto aspect-[5/4] w-full max-w-md">
      <div className="bg-accent/20 absolute inset-6 -z-10 rounded-full blur-3xl" />
      {PILE.map((pos, i) => (
        <div
          key={i}
          className={`bg-surface-2 border-border/70 absolute aspect-[2/3] overflow-hidden rounded-lg border shadow-xl shadow-black/60 ${pos}`}
        >
          {posters[i] && (
            <img
              src={tmdbImage(posters[i].poster_path, 'w342')}
              alt=""
              loading="lazy"
              className="size-full object-cover"
            />
          )}
        </div>
      ))}
    </div>
  );
}

const prose = 'text-text/80 text-lg leading-8';

export function AboutPage() {
  const { t } = useI18n();
  return (
    <div className={`${wrap} flex flex-col gap-24 py-14 sm:py-20`}>
      <Reveal>
        <section className="grid items-center gap-12 lg:grid-cols-2">
          <div className="flex flex-col gap-5">
            <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">
              {t(lk('about.title'))}
            </h1>
            <p className={prose}>{t(lk('about.text1'))}</p>
            <p className="text-muted text-lg leading-8">{t(lk('about.text2'))}</p>
          </div>
          <PosterPile />
        </section>
      </Reveal>

      <Reveal>
        <section className="grid items-center gap-12 lg:grid-cols-2">
          <div className="order-2 lg:order-1">
            <HeroMockup />
          </div>
          <div className="order-1 flex flex-col gap-5 lg:order-2">
            <h2 className={sectionTitle}>{t(lk('features.title'))}</h2>
            <p className={prose}>{t(lk('about.made.1'))}</p>
            <p className={prose}>{t(lk('about.made.2'))}</p>
            <p className={prose}>{t(lk('about.made.3'))}</p>
          </div>
        </section>
      </Reveal>

      <Reveal>
        <section className="mx-auto flex max-w-2xl flex-col items-center gap-5 text-center">
          <h2 className={sectionTitle}>{t(lk('how.title'))}</h2>
          <p className={prose}>{t(lk('about.how'))}</p>
          <div className="mt-2 flex flex-wrap justify-center gap-3">
            <Link to="/signup" className={primaryBtn}>
              {t(lk('hero.join'))}
            </Link>
            <Link to="/login" className={secondaryBtn}>
              {t(lk('nav.signin'))}
            </Link>
          </div>
        </section>
      </Reveal>
    </div>
  );
}
