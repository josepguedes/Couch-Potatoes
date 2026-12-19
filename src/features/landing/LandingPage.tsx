import { Link } from 'react-router-dom';
import { AppleIcon, TvIcon, WindowsIcon } from '@/components/PlatformIcons';
import { PotatoLogo } from '@/components/PotatoLogo';
import { PosterWall } from '@/features/auth/PosterWall';
import { useI18n } from '@/i18n/i18n';
import { Bento } from './home/Bento';
import { HeroMockup } from './home/HeroMockup';
import { Reveal } from './home/Reveal';
import { webPlayerEnabled } from '@/lib/desktop';
import { lk, primaryBtn, secondaryBtn, sectionTitle, webCta, wrap } from './shared';

const BADGES = ['badge.beta', 'badge.private', 'badge.free', 'badge.approval'] as const;
const STEPS = ['1', '2', '3', '4'] as const;
const FAQ = ['1', '2', '3', '4'] as const;

function Eyebrow({ children }: { children: string }) {
  return (
    <p className="text-accent mb-3 text-xs font-bold tracking-[0.25em] uppercase">{children}</p>
  );
}

/** The front door: what it is, a look at it, how it works, where to get it. */
export function LandingPage() {
  const { t } = useI18n();

  return (
    <>
      {/* Hero: reaches up under the header */}
      <section className="relative isolate -mt-16 overflow-hidden pt-16">
        <PosterWall />
        <div
          aria-hidden
          className="bg-accent/20 absolute -top-40 left-1/2 -z-10 h-[32rem] w-[60rem] -translate-x-1/2 rounded-full blur-[120px]"
        />
        <div className="cp-dots absolute inset-0 -z-10 [mask-image:linear-gradient(to_bottom,black,transparent_85%)]" />
        <div
          className={`${wrap} relative grid items-center gap-14 py-16 sm:py-24 lg:min-h-[44rem] lg:grid-cols-[1.05fr_1fr] lg:gap-10`}
        >
          <div className="cp-stagger flex flex-col items-center gap-6 text-center lg:items-start lg:text-left">
            <ul className="flex flex-wrap justify-center gap-2 lg:justify-start">
              {BADGES.map((b) => (
                <li
                  key={b}
                  className="border-accent/40 bg-accent/10 text-accent rounded-full border px-3 py-1 text-xs font-semibold"
                >
                  {t(lk(b))}
                </li>
              ))}
            </ul>
            <h1 className="text-5xl leading-[1.05] font-black tracking-tight sm:text-6xl xl:text-7xl">
              {t(lk('hero.title1'))}
              <span className="cp-grad-text">{t(lk('hero.title2'))}</span>
              {t(lk('hero.title3'))}
            </h1>
            <p className="text-text/80 max-w-xl text-base leading-relaxed sm:text-lg">
              {t(lk('hero.sub'))}
            </p>
            <div className="flex flex-wrap justify-center gap-3 lg:justify-start">
              <Link to={webCta.to} className={`${primaryBtn} px-7 py-3.5 text-base`}>
                {t(webCta.key)} →
              </Link>
              <Link to="/signup" className={`${secondaryBtn} px-6 py-3.5 text-base`}>
                {t(lk('hero.join'))}
              </Link>
            </div>
            <div className="text-muted flex items-center gap-3 text-xs">
              <span className="flex items-center gap-2">
                <AppleIcon className="size-4" />
                <WindowsIcon className="size-4" />
                <TvIcon className="size-4" />
              </span>
              {t(lk(webPlayerEnabled ? 'hero.note' : 'hero.noteBeta'))}
            </div>
          </div>
          <HeroMockup />
        </div>
        <div
          aria-hidden
          className="from-bg pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t to-transparent"
        />
      </section>

      {/* Mission */}
      <section className={`${wrap} py-20 sm:py-28`}>
        <Reveal>
          <div className="border-border from-surface to-surface/40 relative overflow-hidden rounded-[2rem] border bg-gradient-to-br p-8 text-center sm:p-14">
            <div
              aria-hidden
              className="bg-accent/15 absolute -top-24 left-1/2 size-72 -translate-x-1/2 rounded-full blur-3xl"
            />
            <PotatoLogo className="relative mx-auto size-16 drop-shadow-[0_8px_24px_rgba(245,181,68,0.35)]" />
            <h2 className={`${sectionTitle} relative mt-6`}>{t(lk('about.title'))}</h2>
            <p className="text-text/90 relative mx-auto mt-5 max-w-3xl text-xl leading-relaxed sm:text-2xl">
              {t(lk('about.text1'))}
            </p>
            <p className="text-muted relative mx-auto mt-4 max-w-2xl leading-relaxed">
              {t(lk('about.text2'))}
            </p>
            <Link to="/about" className={`${secondaryBtn} relative mt-8`}>
              {t(lk('learn'))}
            </Link>
          </div>
        </Reveal>
      </section>

      {/* Features */}
      <section className={`${wrap} pb-24`}>
        <Reveal className="mb-12 text-center">
          <Eyebrow>{t(lk('nav.features'))}</Eyebrow>
          <h2 className={sectionTitle}>{t(lk('features.title'))}</h2>
          <p className="text-muted mx-auto mt-3 max-w-xl">{t(lk('features.sub'))}</p>
        </Reveal>
        <Bento />
      </section>

      {/* How it works */}
      <section className="border-border/60 from-surface/50 border-y bg-gradient-to-b to-transparent">
        <div className={`${wrap} py-24`}>
          <Reveal className="mb-14 text-center">
            <Eyebrow>{t(lk('nav.how'))}</Eyebrow>
            <h2 className={sectionTitle}>{t(lk('how.title'))}</h2>
            <p className="text-muted mx-auto mt-3 max-w-xl">{t(lk('how.sub'))}</p>
          </Reveal>
          <ol className="relative grid gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
            <div
              aria-hidden
              className="from-accent/60 via-border absolute top-5 right-[12%] left-[12%] hidden h-px bg-gradient-to-r to-transparent lg:block"
            />
            {STEPS.map((n, i) => (
              <li key={n}>
                <Reveal delay={i * 0.1} className="flex flex-col items-center gap-3 text-center">
                  <span className="bg-accent text-bg shadow-accent/30 relative grid size-11 place-items-center rounded-full text-lg font-black shadow-lg">
                    {n}
                  </span>
                  <h3 className="mt-1 text-lg font-bold">{t(lk(`how.${n}.title`))}</h3>
                  <p className="text-muted max-w-[16rem] text-sm leading-relaxed">
                    {t(lk(`how.${n}.text`))}
                  </p>
                </Reveal>
              </li>
            ))}
          </ol>
          <Reveal className="mt-12 flex flex-wrap justify-center gap-3">
            <Link to="/signup" className={primaryBtn}>
              {t(lk('hero.join'))}
            </Link>
            <Link to="/login" className={secondaryBtn}>
              {t(lk('nav.signin'))}
            </Link>
          </Reveal>
        </div>
      </section>

      {/* Where to watch */}
      <section className={`${wrap} py-24`}>
        <Reveal className="mb-12 text-center">
          <Eyebrow>{t(lk('nav.download'))}</Eyebrow>
          <h2 className={sectionTitle}>{t(lk('everywhere.title'))}</h2>
          <p className="text-muted mx-auto mt-3 max-w-xl">{t(lk('everywhere.sub'))}</p>
        </Reveal>
        <div className="grid gap-4 lg:grid-cols-3">
          <Reveal>
            <article className="cp-tile border-border bg-surface flex h-full flex-col gap-4 rounded-3xl border p-7">
              <span className="bg-surface-2 grid size-14 place-items-center rounded-2xl text-3xl">
                🌐
              </span>
              <h3 className="text-xl font-bold">{t(lk('web.title'))}</h3>
              <p className="text-muted flex-1 text-sm leading-relaxed">
                {t(lk(webPlayerEnabled ? 'web.text' : 'web.paused'))}
              </p>
              <div>
                <Link to={webCta.to} className={primaryBtn}>
                  {t(webCta.key)}
                </Link>
              </div>
            </article>
          </Reveal>
          <Reveal delay={0.1}>
            <article className="cp-tile border-accent/50 from-accent/10 to-surface flex h-full flex-col gap-4 rounded-3xl border bg-gradient-to-b p-7">
              <span className="bg-surface-2 flex size-14 items-center justify-center gap-1 rounded-2xl">
                <AppleIcon className="size-5" />
                <WindowsIcon className="size-4" />
              </span>
              <h3 className="text-xl font-bold">{t(lk('app.title'))}</h3>
              <p className="text-muted flex-1 text-sm leading-relaxed">{t(lk('app.text'))}</p>
              <div className="flex flex-wrap gap-2">
                <Link to="/download" className={primaryBtn}>
                  <AppleIcon className="size-4" />
                  <WindowsIcon className="size-4" />
                  {t(lk('nav.download'))}
                </Link>
              </div>
            </article>
          </Reveal>
          <Reveal delay={0.2}>
            <article className="cp-tile border-border bg-surface flex h-full flex-col gap-4 rounded-3xl border p-7">
              <span className="bg-surface-2 grid size-14 place-items-center rounded-2xl">
                <TvIcon className="size-7" />
              </span>
              <h3 className="text-xl font-bold">{t(lk('nav.tv'))}</h3>
              <p className="text-muted flex-1 text-sm leading-relaxed">{t(lk('tv.card.text'))}</p>
              <div>
                <Link to="/smart-tv" className={secondaryBtn}>
                  {t(lk('learn'))}
                </Link>
              </div>
            </article>
          </Reveal>
        </div>
      </section>

      {/* A few questions */}
      <section className="border-border/60 bg-surface/30 border-y">
        <div className="mx-auto max-w-3xl px-4 py-24 sm:px-8">
          <Reveal className="mb-10 text-center">
            <Eyebrow>{t(lk('nav.faq'))}</Eyebrow>
            <h2 className={sectionTitle}>{t(lk('faq.title'))}</h2>
          </Reveal>
          <div className="flex flex-col gap-3">
            {FAQ.map((n, i) => (
              <Reveal key={n} delay={i * 0.06}>
                <details className="border-border bg-surface group open:border-accent/50 rounded-xl border px-5 py-4 transition-colors">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">
                    {t(lk(`faq.${n}.q`))}
                    <span
                      aria-hidden
                      className="text-accent text-xl transition-transform group-open:rotate-45"
                    >
                      +
                    </span>
                  </summary>
                  <p className="text-muted mt-3 text-sm leading-relaxed">{t(lk(`faq.${n}.a`))}</p>
                </details>
              </Reveal>
            ))}
          </div>
          <div className="mt-8 flex justify-center">
            <Link to="/faq" className={secondaryBtn}>
              {t(lk('learn'))} →
            </Link>
          </div>
        </div>
      </section>

      {/* Final call */}
      <section className={`${wrap} py-24`}>
        <Reveal>
          <div className="border-accent/40 from-accent/15 via-surface to-surface relative overflow-hidden rounded-[2rem] border bg-gradient-to-br p-10 text-center sm:p-16">
            <div
              aria-hidden
              className="bg-accent/20 absolute -right-20 -bottom-24 size-80 rounded-full blur-3xl"
            />
            <PotatoLogo className="cp-float relative mx-auto size-16" />
            <h2 className={`${sectionTitle} relative mt-5 sm:text-5xl`}>{t(lk('cta.title'))}</h2>
            <p className="text-muted relative mx-auto mt-4 max-w-xl">{t(lk('cta.sub'))}</p>
            <div className="relative mt-8 flex flex-wrap justify-center gap-3">
              <Link to={webCta.to} className={`${primaryBtn} px-7 py-3.5 text-base`}>
                {t(webCta.key)} →
              </Link>
              <Link to="/signup" className={`${secondaryBtn} px-6 py-3.5 text-base`}>
                {t(lk('hero.join'))}
              </Link>
            </div>
          </div>
        </Reveal>
      </section>
    </>
  );
}
