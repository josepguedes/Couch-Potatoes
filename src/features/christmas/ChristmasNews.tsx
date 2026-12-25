import { useEffect, useState } from 'react';
import { potatoArt } from '@/components/potato';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Icon, type IconName } from '@/features/player/icons';
import { useViewers } from '@/features/viewers/context';
import type { MessageKey } from '@/i18n/en';
import { useI18n } from '@/i18n/i18n';
import { useChristmas } from './christmas';
import { ChristmasLights } from './ChristmasLights';

const SEEN = 'cp.news.christmas2026';
const NEWS: { icon: IconName; key: '1' | '2' | '3' | '4'; tone: string }[] = [
  { icon: 'clapper', key: '1', tone: 'bg-red-400/20 text-red-300' },
  { icon: 'cc', key: '2', tone: 'bg-emerald-400/20 text-emerald-300' },
  { icon: 'episodes', key: '3', tone: 'bg-accent/20 text-accent' },
  { icon: 'eye', key: '4', tone: 'bg-sky-400/20 text-sky-300' },
];

/** What this version brings, as a present: once on each computer, while it is Christmas. */
export function ChristmasNews() {
  const { t } = useI18n();
  const christmas = useChristmas();
  const { active, needsPick } = useViewers();
  const [open, setOpen] = useState(() => localStorage.getItem(SEEN) === null);
  // Not over "Who's watching?": it waits for that.
  const show = open && christmas && !!active && !needsPick;
  useEffect(() => {
    if (show) localStorage.setItem(SEEN, '1');
  }, [show]);
  if (!show) return null;

  const art = potatoArt(true);
  const close = () => setOpen(false);
  return (
    <Modal label={t('xmasNews.title')} onClose={close}>
      <div className="pointer-events-none absolute inset-x-0 top-0 h-7 overflow-hidden rounded-t-[1.75rem]">
        <div className="relative h-0">
          <ChristmasLights />
        </div>
      </div>
      <svg
        viewBox={art.viewBox}
        aria-hidden
        className="mt-3 size-24 animate-[cp-bounce_1.1s_ease-in-out_3]"
        dangerouslySetInnerHTML={{ __html: art.inner }}
      />
      <p className="mt-3 text-2xl font-bold tracking-tight text-balance">{t('xmasNews.title')}</p>
      <p className="text-muted mt-1.5 text-sm leading-relaxed text-pretty">{t('xmasNews.sub')}</p>
      <ul className="cp-stagger mt-5 flex w-full flex-col gap-3.5 text-left">
        {NEWS.map((n) => (
          <li key={n.key} className="flex items-center gap-3.5">
            <span className={`grid size-11 shrink-0 place-items-center rounded-2xl ${n.tone}`}>
              <Icon name={n.icon} className="size-5.5" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold">
                {t(`xmasNews.${n.key}.title` as MessageKey)}
              </span>
              <span className="text-muted block text-xs leading-relaxed">
                {t(`xmasNews.${n.key}.text` as MessageKey)}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <Button className="mt-6 w-full" autoFocus onClick={close}>
        {t('xmasNews.ok')}
      </Button>
    </Modal>
  );
}
