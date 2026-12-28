import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Modal } from '@/components/ui/Modal';
import { Icon } from '@/features/player/icons';
import { useI18n } from '@/i18n/i18n';
import { onPhone } from '@/lib/phone';
import { lk, primaryBtn, secondaryBtn, useWebCta } from './shared';

/**
 * The way into the films from the site: a mark in a dark disc (play, or download), the words, and an arrow that
 * leans forward under the pointer. On a computer, watching in the browser first says that the
 * installed app is the better way; a phone goes straight in. `large` is the front page's own, `className` adds to it.
 */
export function WebCta({ large = false, className = '' }: { large?: boolean; className?: string }) {
  const { t } = useI18n();
  const { to, key } = useWebCta();
  const navigate = useNavigate();
  const [asking, setAsking] = useState(false);
  const button = (
    <Link
      to={to}
      onClick={(e) => {
        // A new tab or window is left to the browser.
        if (onPhone || to !== '/home' || e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        setAsking(true);
      }}
      className={`${primaryBtn} group shadow-accent/25 hover:shadow-accent/45 rounded-full! whitespace-nowrap shadow-lg transition-[background-color,box-shadow,scale] ${
        large ? 'gap-3! py-2! pr-6! pl-2! text-base' : 'gap-2! py-1.5! pr-4! pl-1.5!'
      } ${className}`}
    >
      <span
        aria-hidden
        className={`bg-bg text-accent grid shrink-0 place-items-center rounded-full ${large ? 'size-10' : 'size-8'}`}
      >
        {to === '/home' ? (
          <Icon name="play" className={large ? 'size-5' : 'size-4'} />
        ) : (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={large ? 'size-5' : 'size-4'}
          >
            <path d="M12 4v11m-5-5 5 5 5-5M5 20h14" />
          </svg>
        )}
      </span>
      {t(key)}
      <span
        aria-hidden
        className="transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transition-none"
      >
        →
      </span>
    </Link>
  );
  return (
    <>
      {button}
      {asking && (
        <Modal label={t(lk('web.ask.title'))} onClose={() => setAsking(false)}>
          <h2 className="text-xl font-bold">{t(lk('web.ask.title'))}</h2>
          <p className="text-muted mt-2 text-sm leading-relaxed">{t(lk('web.ask.text'))}</p>
          <Link
            to="/download"
            autoFocus
            onClick={() => setAsking(false)}
            className={`${primaryBtn} mt-6 w-full`}
          >
            {t('landing.nav.getApp')}
          </Link>
          <button
            type="button"
            onClick={() => {
              setAsking(false);
              void navigate(to);
            }}
            className={`${secondaryBtn} mt-2 w-full`}
          >
            {t(lk('web.ask.go'))}
          </button>
        </Modal>
      )}
    </>
  );
}
