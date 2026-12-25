import { useEffect, useState } from 'react';
import { useI18n } from '@/i18n/i18n';
import { toast, useToasts, type Toast, type ToastTone } from './toast';

const TONE: Record<ToastTone, { ring: string; bar: string; icon: string; path: string }> = {
  success: {
    ring: 'bg-emerald-400/15 text-emerald-300',
    bar: 'bg-emerald-400',
    icon: 'text-emerald-300',
    path: 'M5 13l4 4L19 7',
  },
  info: {
    ring: 'bg-accent/15 text-accent',
    bar: 'bg-accent',
    icon: 'text-accent',
    path: 'M12 8v.01M12 12v4',
  },
  error: {
    ring: 'bg-red-400/15 text-red-300',
    bar: 'bg-red-400',
    icon: 'text-red-300',
    path: 'M6 6l12 12M18 6L6 18',
  },
};

function ToastCard({ item, go }: { item: Toast; go: (href: string) => void }) {
  const { t } = useI18n();
  const [paused, setPaused] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const tone = TONE[item.tone];

  const close = () => {
    setLeaving(true);
    setTimeout(() => toast.dismiss(item.id), 180);
  };

  // Closes itself after its time; hovering or focusing it holds it open.
  useEffect(() => {
    if (paused) return;
    const id = setTimeout(close, item.ms);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused, item.ms, item.id]);

  return (
    <li
      role={item.tone === 'error' ? 'alert' : 'status'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={`cp-notice pointer-events-auto relative w-full overflow-hidden rounded-2xl border border-white/10 bg-[#161a23]/90 shadow-2xl shadow-black/60 backdrop-blur-xl transition-[opacity,transform] duration-200 ${
        leaving
          ? 'app:translate-x-6 app:translate-y-0 translate-y-2 opacity-0'
          : 'app:animate-[cp-slide-in_.35s_cubic-bezier(.22,1,.36,1)] animate-[cp-toast-in_.35s_cubic-bezier(.2,.9,.3,1.2)]'
      }`}
    >
      <div className="app:items-center app:p-3 app:pr-12 flex items-start gap-3 p-3.5 pr-10">
        <span className={`grid size-9 shrink-0 place-items-center rounded-full ${tone.ring}`}>
          <svg
            aria-hidden
            viewBox="0 0 24 24"
            className="size-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d={tone.path} />
          </svg>
        </span>
        <div className="app:flex app:flex-wrap app:items-center app:gap-x-4 app:pt-0 min-w-0 flex-1 pt-0.5 leading-tight">
          <div className="app:flex-1 min-w-0">
            <p className="app:text-text text-sm font-semibold text-white">{item.message}</p>
            {item.detail && (
              <p className="text-muted app:text-[13px] mt-1 line-clamp-2 text-xs">{item.detail}</p>
            )}
          </div>
          {item.action && (
            <button
              type="button"
              onClick={() => {
                item.action?.onClick?.();
                if (item.action?.href) go(item.action.href);
                close();
              }}
              className={`app:mt-0 app:h-9 app:rounded-full app:bg-text/10 app:px-4 app:text-[13px] app:font-semibold app:tracking-normal app:text-text app:normal-case app:transition-colors app:hover:bg-text/20 app:hover:no-underline mt-2 text-xs font-bold tracking-wide uppercase hover:underline ${tone.icon}`}
            >
              {item.action.label}
            </button>
          )}
        </div>
      </div>
      <button
        type="button"
        onClick={close}
        aria-label={t('common.close')}
        className="app:top-1/2 app:right-3 app:-translate-y-1/2 absolute top-2 right-2 grid size-7 place-items-center rounded-full text-sm text-white/50 transition-colors hover:bg-white/10 hover:text-white"
      >
        ✕
      </button>
      <span
        aria-hidden
        className={`absolute inset-x-0 bottom-0 h-0.5 origin-left ${tone.bar} app:hidden opacity-70`}
        style={{
          animation: `cp-fill-x ${item.ms}ms linear forwards`,
          animationPlayState: paused ? 'paused' : 'running',
        }}
      />
    </li>
  );
}

/** Where toasts appear: the bottom of the screen; the bottom right corner on a computer. */
export function ToastViewport({ go }: { go: (href: string) => void }) {
  const toasts = useToasts();
  return (
    <ol
      aria-live="polite"
      className="cp-toasts app:max-w-md app:max-md:bottom-20 pointer-events-none fixed inset-x-0 bottom-0 z-[100] mx-auto flex w-full max-w-sm flex-col gap-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:right-0 sm:left-auto sm:mx-0 sm:max-w-sm sm:p-6"
    >
      {toasts.map((item) => (
        <ToastCard key={item.id} item={item} go={go} />
      ))}
    </ol>
  );
}
