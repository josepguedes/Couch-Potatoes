import { JoinButton } from '@/features/access/JoinButton';
import { Link } from 'react-router-dom';
import { AppleIcon, WindowsIcon } from '@/components/PlatformIcons';
import { useI18n } from '@/i18n/i18n';
import { Bento } from './home/Bento';
import { Comparison } from './home/Comparison';
import { HeroMockup } from './home/HeroMockup';
import { Reveal } from './home/Reveal';
import { useWebPlayer } from '@/features/access/useWebPlayer';
import { NavIcon } from '@/components/NavIcons';
import { lk, primaryBtn, secondaryBtn, sectionTitle, useWebCta, wrap } from './shared';

const BADGES = ['badge.beta', 'badge.private', 'badge.free', 'badge.approval'] as const;
const STEPS = ['1', '2', '3', '4'] as const;
const FAQ = ['1', '2', '3', '4'] as const;

function Eyebrow({ children }: { children: string }) {
  return <p className="text-accent mb-3 text-sm font-semibold">{children}</p>;
}

/** The front door: what it is, a look at it, how it works, where to get it. */
export function LandingPage() {
  const webPlayer = useWebPlayer();
  const webCta = useWebCta();
  const { t } = useI18n();

  return (
    <>
      {/* Hero: reaches up under the header */}
      <section className="relative isolate -mt-[6.5rem] pt-[6.5rem] lg:-mt-16 lg:pt-16">
        <div
          className={`${wrap} relative grid grid-cols-[minmax(0,1fr)] items-center gap-14 pt-14 pb-20 sm:pt-20 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-14 lg:pt-10 lg:pb-14`}
        >
          <div className="cp-stagger flex flex-col items-center gap-7 text-center lg:items-start lg:text-left">
            <ul className="flex flex-wrap justify-center gap-2 lg:justify-start">
              {BADGES.map((b) => (
                <li
                  key={b}
                  className="border-accent/40 bg-accent/10 text-accent rounded-full border px-3.5 py-1 text-xs font-semibold"
                >
                  {t(lk(b))}
                </li>
              ))}
            </ul>
            <h1 className="text-5xl leading-[1.04] font-bold tracking-tight sm:text-6xl xl:text-7xl">
              {t(lk('hero.title1'))}
              <span className="cp-grad-text">{t(lk('hero.title2'))}</span>
              {t(lk('hero.title3'))}
            </h1>
            <p className="text-text/75 max-w-xl text-base leading-relaxed sm:text-lg">
              {t(lk('hero.sub'))}
            </p>
            <div className="flex flex-wrap justify-center gap-3 lg:justify-start">
              <Link to={webCta.to} className={`${primaryBtn} app:px-8 px-7 py-3.5 text-base`}>
                {t(webCta.key)}
              </Link>
              <JoinButton className={`${secondaryBtn} app:px-8 px-6 py-3.5 text-base`} />
            </div>
            <div className="text-muted flex items-center gap-3 text-sm">
              <span className="flex items-center gap-2">
                <AppleIcon className="size-4" />
                <WindowsIcon className="size-4" />
              </span>
              {t(lk(webPlayer ? 'hero.note' : 'hero.noteBeta'))}
            </div>
          </div>
          <HeroMockup />
        </div>
      </section>

      {/* Mission */}
      <section className={`${wrap} pt-6 pb-20 sm:pb-28`}>
        <Reveal>
          <div className="border-border grid items-start gap-10 border-t pt-12 lg:grid-cols-[1.1fr_1fr] lg:gap-20">
            <div>
              <p className="text-accent mb-4 text-sm font-semibold">{t(lk('nav.about'))}</p>
              <h2 className="text-4xl leading-[1.05] font-extrabold tracking-tight sm:text-5xl">
                {t(lk('about.title'))}
              </h2>
            </div>
            <div className="flex flex-col gap-5">
              <p className="text-text/90 text-xl leading-relaxed">{t(lk('about.text1'))}</p>
              <p className="text-muted leading-relaxed">{t(lk('about.text2'))}</p>
              <Link
                to="/about"
                className="text-accent w-fit font-semibold underline-offset-4 hover:underline"
              >
                {t(lk('learn'))} →
              </Link>
            </div>
          </div>
        </Reveal>
        <Reveal>
          <Comparison />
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
            <JoinButton className={primaryBtn} />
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
        <div className="mx-auto grid max-w-4xl gap-4 lg:grid-cols-2">
          <Reveal>
            <article className="cp-tile bg-surface/70 flex h-full flex-col gap-5 rounded-[2rem] border border-white/8 p-8">
              <span className="grid size-14 place-items-center rounded-2xl bg-white/10">
                <NavIcon name="globe" className="size-7" />
              </span>
              <h3 className="text-xl font-bold">{t(lk('web.title'))}</h3>
              <p className="text-muted flex-1 text-sm leading-relaxed">
                {t(lk(webPlayer ? 'web.text' : 'web.paused'))}
              </p>
              <div>
                <Link to={webCta.to} className={primaryBtn}>
                  {t(webCta.key)}
                </Link>
              </div>
            </article>
          </Reveal>
          <Reveal delay={0.1}>
            <article className="cp-tile border-accent/30 from-accent/12 to-surface/70 flex h-full flex-col gap-5 rounded-[2rem] border bg-gradient-to-b p-8">
              <span className="flex size-14 items-center justify-center gap-1 rounded-2xl bg-white/10">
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
                <details className="bg-surface/70 group open:border-accent/40 rounded-3xl border border-white/8 px-6 py-5 transition-colors">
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
    </>
  );
}
