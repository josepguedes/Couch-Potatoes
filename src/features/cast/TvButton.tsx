import { useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Icon, type IconName } from '@/features/player/icons';
import { useI18n } from '@/i18n/i18n';
import type { MessageKey } from '@/i18n/en';
import { CodeForm } from './CodeForm';
import type { TvKey } from './protocol';
import { disconnectTv, isConnected, pressOnTv, useTv } from './tv';

const PAD: { key: TvKey; label: MessageKey; place: string; turn: string }[] = [
  { key: 'up', label: 'cast.up', place: 'col-start-2 row-start-1', turn: '-rotate-90' },
  { key: 'left', label: 'cast.left', place: 'col-start-1 row-start-2', turn: 'rotate-180' },
  { key: 'right', label: 'cast.right', place: 'col-start-3 row-start-2', turn: '' },
  { key: 'down', label: 'cast.down', place: 'col-start-2 row-start-3', turn: 'rotate-90' },
];
const arrow: IconName = 'chevron';

/** In the app's bars: puts the app on the television, and is then its remote. */
export function TvButton({ className }: { className: string }) {
  const { t } = useI18n();
  const tv = useTv();
  const [open, setOpen] = useState(false);
  const on = isConnected(tv);
  /** A film has a remote of its own, in the player (CastPanel). */
  const film = on && tv.phase !== 'ready';
  const close = () => setOpen(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t(on ? 'cast.remote' : 'cast.button')}
        title={t(on ? 'cast.remote' : 'cast.button')}
        className={`${className} ${on ? 'text-accent' : ''}`}
      >
        <Icon name="tv" className="size-6" />
      </button>
      {open && !film && (
        <Modal label={t('cast.title')} onClose={close}>
          {!on ? (
            <CodeForm
              tv={tv}
              onCancel={() => {
                disconnectTv();
                close();
              }}
            />
          ) : (
            <>
              <h2 className="text-xl font-bold">{t('cast.remote')}</h2>
              <p role="status" className="text-muted mt-1 text-sm">
                {t(tv.quiet ? 'cast.quiet' : 'cast.remoteHint')}
              </p>
              <div className="mt-6 grid touch-manipulation grid-cols-3 grid-rows-3 gap-2">
                {PAD.map((b) => (
                  <button
                    key={b.key}
                    type="button"
                    onClick={() => pressOnTv(b.key)}
                    aria-label={t(b.label)}
                    className={`bg-text/10 grid size-20 place-items-center rounded-2xl active:scale-95 ${b.place}`}
                  >
                    <Icon name={arrow} className={`size-9 ${b.turn}`} />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => pressOnTv('ok')}
                  className="bg-accent text-bg col-start-2 row-start-2 size-20 rounded-full text-xl font-bold active:scale-95"
                >
                  OK
                </button>
              </div>
              <div className="mt-6 flex w-full gap-3">
                <button
                  type="button"
                  onClick={() => pressOnTv('back')}
                  className="bg-text/10 min-h-12 flex-1 rounded-full font-semibold"
                >
                  {t('player.back')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    disconnectTv();
                    close();
                  }}
                  className="bg-text/10 min-h-12 flex-1 rounded-full font-semibold"
                >
                  {t('cast.disconnect')}
                </button>
              </div>
            </>
          )}
        </Modal>
      )}
    </>
  );
}
