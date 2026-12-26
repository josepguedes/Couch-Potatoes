/**
 * What can be changed while a film is on the television, chosen there: up or down on its remote
 * opens it over the film. It draws nothing here.
 */
import { useEffect, useEffectEvent, useState } from 'react';
import type { SubtitleSize } from '@/features/player/prefs';
import type { Option } from '@/features/player/SettingsMenu';
import type { MessageKey } from '@/i18n/en';
import { useI18n } from '@/i18n/i18n';
import type { TvPage, TvRow } from './protocol';
import { onTvChoice, panelOnTv, tvControls } from './tv';

const SIZES: SubtitleSize[] = ['s', 'm', 'l', 'xl'];

export function TvFilmMenu(p: {
  audios: Option[];
  audioId: string;
  onAudio: (id: string) => void;
  subtitles: Option[];
  subtitleId: string | null;
  onSubtitle: (id: string | null) => void;
  delay: number;
  onDelay: (seconds: number) => void;
  size: SubtitleSize;
  onSize: (size: SubtitleSize) => void;
  onNext?: () => void;
  /** Seconds until the next episode starts by itself. */
  countdown: number | null;
  /** The next episode isn't wanted: the film is over with. */
  onEnough: () => void;
}) {
  const { t } = useI18n();
  /** Counts the times it was opened: the television may have put it away by itself. */
  const [open, setOpen] = useState(0);
  /** The light begins at what is in use. */
  const button = (name: string, items: TvRow['items'], key = name): TvRow => ({
    name,
    key,
    shape: 'button',
    from: Math.max(
      0,
      items.findIndex((i) => i.on),
    ),
    items,
  });

  let panel: TvPage | null = null;
  if (p.countdown !== null)
    panel = {
      id: 'next',
      title: t('player.nextIn', { n: p.countdown }),
      back: true,
      rows: [
        button('', [
          { text: t('player.nextEpisode'), main: true, act: 'film:next' },
          { text: t('cast.cancel'), act: 'film:enough' },
        ]),
      ],
    };
  else if (open)
    panel = {
      id: 'film',
      title: '',
      back: true,
      rows: [
        button(
          t('player.audio'),
          p.audios.map((a) => ({
            text: a.label,
            sub: a.hint,
            on: a.id === p.audioId,
            act: `film:audio:${a.id}`,
          })),
        ),
        button(t('player.subtitles'), [
          { text: t('player.off'), on: !p.subtitleId, act: 'film:subtitle:' },
          ...p.subtitles.map((s) => ({
            text: s.label,
            on: s.id === p.subtitleId,
            act: `film:subtitle:${s.id}`,
          })),
        ]),
        ...(p.subtitleId
          ? [
              button(
                `${t('player.subtitleDelay')}: ${p.delay > 0 ? '+' : ''}${p.delay.toFixed(1)} s`,
                [
                  { text: '− 0,5 s', act: 'film:delay:-0.5' },
                  { text: '+ 0,5 s', act: 'film:delay:0.5' },
                  { text: t('player.reset'), act: 'film:delay:0' },
                ],
                'delay',
              ),
              button(
                t('player.size'),
                SIZES.map((s) => ({
                  text: t(`player.size.${s}` as MessageKey),
                  on: s === p.size,
                  act: `film:size:${s}`,
                })),
              ),
            ]
          : []),
        button(t('cast.more'), [
          { text: t('cast.another'), act: 'film:another' },
          ...(p.onNext ? [{ text: t('player.nextEpisode'), act: 'film:next' }] : []),
        ]),
      ].filter((r) => r.items.length > 0),
    };

  const text = JSON.stringify(panel);
  useEffect(() => {
    panelOnTv(JSON.parse(text) as TvPage | null);
  }, [text, open]);

  const hear = useEffectEvent((act: string) => {
    if (act === 'menu') return setOpen((n) => n + 1);
    if (act === 'close') return p.countdown !== null ? p.onEnough() : setOpen(0);
    if (!act.startsWith('film:')) return;
    const [, what] = act.split(':');
    // The rest as it is: the name of a track may have a colon in it.
    const value = act.split(':').slice(2).join(':');
    if (what === 'delay') {
      const by = Number(value);
      return p.onDelay(by ? Math.round((p.delay + by) * 10) / 10 : 0);
    }
    if (what === 'size') return p.onSize(value as SubtitleSize);
    setOpen(0);
    if (what === 'audio') p.onAudio(value);
    else if (what === 'subtitle') p.onSubtitle(value || null);
    else if (what === 'another') tvControls.another();
    else if (what === 'next') p.onNext?.();
    else if (what === 'enough') p.onEnough();
  });
  useEffect(() => onTvChoice((act) => hear(act)), []);
  return null;
}
