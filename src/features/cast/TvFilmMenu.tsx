/**
 * What can be done while a film is on the television, chosen there: up or down on its remote
 * brings the buttons of the player, and from them the list of episodes, or the audio and the
 * subtitles. As on a computer; it draws nothing here.
 */
import { useEffect, useEffectEvent, useState } from 'react';
import { inOrder, useSeasonName } from '@/features/details/seasonNames';
import { useWatched } from '@/features/library/hooks';
import type { EpisodeRef } from '@/features/library/progress';
import { ICONS } from '@/features/player/iconPaths';
import { FEW_AUDIOS, PROBLEMS, SIZES } from '@/features/player/choices';
import type { Options } from '@/features/player/SettingsMenu';
import { SPEEDS } from '@/features/player/subtitles';
import type { MessageKey } from '@/i18n/en';
import { useI18n } from '@/i18n/i18n';
import { useSeason } from '@/lib/tmdb/hooks';
import type { SeasonSummary } from '@/lib/tmdb/types';
import { episodeItem, partOf } from './episodes';
import type { TvItem, TvPage, TvRow } from './protocol';
import { onTvChoice, panelOnTv, tvControls } from './tv';

/** An arrow down, as the one of a list that is open. */
const CHEVRON_DOWN = 'M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6 1.41-1.41Z';

type Series = {
  id: number;
  seasons: SeasonSummary[];
  current: EpisodeRef;
  /** For the episodes without a picture of their own. */
  picture?: string;
  onPlay: (ep: EpisodeRef) => void;
};
type Props = Options & {
  onSync: () => void;
  /** Absent where the picture can't be shaped. */
  fit?: { now: 'fit' | 'fill' | 'stretch'; next: () => void };
  syncing: boolean;
  paused: boolean;
  /** How much of the film was seen, 0 to 1. */
  played: number;
  series?: Series;
  onNext?: () => void;
  /** Seconds until the next episode starts by itself. */
  countdown: number | null;
  /** The next episode isn't wanted: the film is over with. */
  onEnough: () => void;
};

/** Sends the panel when something in it changes, and hears what is chosen on it. */
function usePanel(panel: TvPage, onChoice: (what: string, value: string) => void) {
  const text = JSON.stringify(panel);
  useEffect(() => panelOnTv(JSON.parse(text) as TvPage), [text]);
  const hear = useEffectEvent((act: string) => {
    const said = act.replace(/^film:/, '');
    // The rest as it is: the name of a track may have a colon in it.
    const [what = ''] = said.split(':');
    onChoice(what, said.slice(what.length + 1));
  });
  useEffect(() => onTvChoice((act) => hear(act)), []);
}

type Page = 'main' | 'subtitles' | 'style' | 'quality' | 'report';
/** The buttons (with the light on `from`), or a list opened from one of them. */
type View =
  { at: 'controls'; from?: string } | { at: 'episodes' } | { at: Page; from: 'main' | 'cc' };

export function TvFilmMenu(p: Props) {
  /** `n` counts the times it was opened: the television may have put it away by itself. */
  const [open, setOpen] = useState<{ view: View; n: number } | null>(null);
  const show = (view: View) => setOpen((o) => ({ view, n: (o?.n ?? 0) + 1 }));
  const close = () => setOpen(null);
  const ending = p.countdown !== null;

  const hear = useEffectEvent((act: string) => {
    if (act === 'menu') show({ at: 'controls' });
    else if (act === 'close') {
      const view = open?.view;
      if (ending) p.onEnough();
      else if (!view || view.at === 'controls') close();
      // One step back: from a page of the menu to the menu, from that to its button.
      else if (view.at === 'episodes') show({ at: 'controls', from: 'episodes' });
      else if (view.from === 'main' && view.at !== 'main') show({ at: 'main', from: 'main' });
      else show({ at: 'controls', from: view.from });
    }
  });
  useEffect(() => onTvChoice((act) => hear(act)), []);
  const shown = ending || open !== null;
  useEffect(() => {
    if (!shown) panelOnTv(null);
  }, [shown]);

  if (p.countdown !== null)
    return <Next seconds={p.countdown} onNext={p.onNext} onEnough={p.onEnough} />;
  if (!open) return null;
  const { view, n } = open;
  if (view.at === 'controls')
    return <Controls key={n} {...p} from={view.from} onShow={show} onDone={close} />;
  if (view.at === 'episodes')
    return p.series ? (
      <Episodes key={n} series={p.series} played={p.played} onDone={close} />
    ) : null;
  return (
    <Menu
      key={n}
      {...p}
      page={view.at}
      onPage={(at) => show({ at, from: 'main' })}
      onDone={close}
    />
  );
}

function Next({
  seconds,
  onNext,
  onEnough,
}: {
  seconds: number;
  onNext?: () => void;
  onEnough: () => void;
}) {
  const { t } = useI18n();
  usePanel(
    {
      id: 'next',
      title: t('player.nextIn', { n: seconds }),
      back: true,
      rows: [
        {
          name: '',
          key: 'next',
          shape: 'button',
          items: [
            { text: t('player.nextEpisode'), main: true, act: 'film:next' },
            { text: t('cast.cancel'), act: 'film:enough' },
          ],
        },
      ],
    },
    (what) => {
      if (what === 'next') onNext?.();
      else if (what === 'enough') onEnough();
    },
  );
  return null;
}

/** The buttons under the time. */
function Controls(p: Props & { from?: string; onShow: (view: View) => void; onDone: () => void }) {
  const { t } = useI18n();
  const round = (text: string, icon: string, act: string): TvItem => ({
    text,
    icon,
    round: true,
    act: `film:${act}`,
  });
  const others: TvItem[] = [
    ...(p.onNext ? [round(t('player.nextEpisode'), ICONS.next, 'next')] : []),
    ...(p.series ? [round(t('details.episodes'), ICONS.episodes, 'episodes')] : []),
    { ...round(t('player.tracks'), ICONS.cc, 'cc'), on: Boolean(p.subtitleId) },
    ...(p.subtitleId
      ? [
          {
            ...round(t(p.syncing ? 'player.syncing' : 'player.syncSubtitles'), ICONS.sync, 'sync'),
            busy: p.syncing,
          },
        ]
      : []),
    ...(p.fit ? [round(t(`player.fit.${p.fit.now}`), ICONS.aspect, 'fit')] : []),
    round(t('player.settings'), ICONS.settings, 'main'),
  ];
  const items = [
    p.paused
      ? round(t('player.play'), ICONS.play, 'toggle')
      : round(t('player.pause'), ICONS.pause, 'toggle'),
    ...others.map((o, i) => (i ? o : { ...o, apart: true })),
  ];
  usePanel(
    {
      id: 'controls',
      look: 'controls',
      title: '',
      back: true,
      rows: [
        {
          name: '',
          key: 'controls',
          shape: 'button',
          from: Math.max(
            0,
            items.findIndex((i) => i.act === `film:${p.from}`),
          ),
          items,
        },
      ],
    },
    (what) => {
      if (what === 'episodes') p.onShow({ at: 'episodes' });
      else if (what === 'cc') p.onShow({ at: 'subtitles', from: 'cc' });
      else if (what === 'main') p.onShow({ at: 'main', from: 'main' });
      else if (what === 'sync') p.onSync();
      else if (what === 'fit') p.fit?.next();
      else if (what === 'next') {
        p.onDone();
        p.onNext?.();
      }
    },
  );
  return null;
}

/** Every episode of the series, opened on the one being watched. */
function Episodes({
  series,
  played,
  onDone,
}: {
  series: Series;
  played: number;
  onDone: () => void;
}) {
  const { t, lang } = useI18n();
  const nameOf = useSeasonName();
  const { current } = series;
  const ordered = inOrder(series.seasons);
  const [season, setSeason] = useState(current.season);
  const [part, setPart] = useState<number | null>(null);
  const { data, isPending, isError } = useSeason(series.id, season);
  const { isSeen } = useWatched(series.id, 'tv');
  const all = data?.episodes ?? [];
  const here = season === current.season ? current.episode : null;
  const { shown, row: parts } = partOf(all, part, here);
  const summary = ordered.find((s) => s.season_number === season);
  const [choosing, setChoosing] = useState(false);
  const several = ordered.length > 1;
  const rows: TvRow[] = [
    {
      name: '',
      key: 'head',
      shape: 'head',
      items: [
        {
          text: choosing
            ? t('player.chooseSeason')
            : summary
              ? nameOf(summary)
              : t('details.episodes'),
          icon: several ? (choosing ? CHEVRON_DOWN : ICONS.back) : undefined,
          value: choosing
            ? undefined
            : isPending
              ? t('common.loading')
              : isError
                ? t('error.generic')
                : t('details.episodeCount', { n: all.length }),
          act: several ? 'film:choose' : '',
        },
      ],
    },
  ];
  if (choosing)
    rows.push(
      ...ordered.map((s): TvRow => ({
        name: '',
        key: `s${s.season_number}`,
        shape: 'choice',
        items: [
          {
            text: nameOf(s),
            sub: s.season_number === current.season ? t('player.watchingNow') : undefined,
            value: t('details.episodeCount', { n: s.episode_count }),
            on: s.season_number === season,
            act: `season:${s.season_number}`,
          },
        ],
      })),
    );
  else if (parts) rows.push(parts);
  for (const ep of choosing ? [] : shown) {
    const on = ep.episode_number === here;
    const item = episodeItem(ep, all, {
      lang,
      picture: series.picture,
      seen: !on && isSeen(ep.season_number, ep.episode_number),
      act: 'film:episode',
    });
    rows.push({
      name: '',
      key: `e${ep.episode_number}`,
      shape: 'episode',
      items: [on ? { ...item, on, sub: t('player.watchingNow'), done: played || 0.01 } : item],
    });
  }
  usePanel(
    {
      // Each season, and the choice of one, is a list of its own: the light begins again.
      id: choosing ? 'seasons' : `episodes${season}`,
      look: 'sheet',
      wide: true,
      title: '',
      from: choosing ? `s${season}` : here === null || part !== null ? 'e1' : `e${here}`,
      back: true,
      rows,
    },
    (what, value) => {
      if (what === 'season') {
        setSeason(Number(value));
        setPart(null);
        setChoosing(false);
      } else if (what === 'choose') setChoosing(!choosing);
      else if (what === 'part') setPart(Number(value));
      else if (what === 'episode') {
        const [s = 0, e = 0] = value.split(':').map(Number);
        onDone();
        series.onPlay({ season: s, episode: e });
      }
    },
  );
  return null;
}

/** The menu of the player on a computer (SettingsMenu), a page at a time. */
function Menu(p: Props & { page: Page; onPage: (page: Page) => void; onDone: () => void }) {
  const { t, lang } = useI18n();
  const { page } = p;
  const [tab, setTab] = useState<'audio' | 'subtitles'>('subtitles');
  const [allAudios, setAllAudios] = useState(false);
  const sec = (n: number) =>
    `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toLocaleString(lang, { minimumFractionDigits: 2 })} s`;
  const row = (shape: 'choice' | 'menu' | 'head', item: TvItem, key = item.act): TvRow => ({
    name: '',
    key,
    shape,
    items: [item],
  });
  const head = (title: string) => row('head', { text: title, icon: ICONS.back, act: 'film:main' });
  const sizeName = t(`player.size.${p.subtitleSize}` as MessageKey);
  const audios = [...p.audios, ...p.otherAudios];
  const more = p.otherAudios.length - FEW_AUDIOS;

  const pages: Record<Page, () => TvRow[]> = {
    main: () => [
      row('menu', {
        text: t('player.tracks'),
        value: [
          audios.find((a) => a.id === p.audioId)?.label,
          p.subtitles.find((s) => s.id === p.subtitleId)?.label ?? t('player.off'),
        ]
          .filter(Boolean)
          .join(' · '),
        act: 'film:page:subtitles',
      }),
      row('menu', { text: t('player.subtitleStyle'), value: sizeName, act: 'film:page:style' }),
      ...(p.qualities.length > 1
        ? [
            row('menu', {
              text: t('player.quality'),
              value: p.qualities.find((q) => q.id === p.qualityId)?.label,
              act: 'film:page:quality',
            }),
          ]
        : []),
      row('menu', { text: t('cast.another'), act: 'film:another' }),
      row('menu', { text: t('player.report'), act: 'film:page:report' }),
    ],

    subtitles: () => [
      head(t('player.tracks')),
      {
        name: '',
        key: 'tabs',
        shape: 'seg',
        fill: true,
        from: tab === 'audio' ? 0 : 1,
        items: (['audio', 'subtitles'] as const).map((x) => ({
          text: t(`player.${x}`),
          on: tab === x,
          act: `film:tab:${x}`,
        })),
      },
      ...(tab === 'audio'
        ? [
            ...(allAudios ? audios : audios.slice(0, p.audios.length + FEW_AUDIOS)).map((a) =>
              row('choice', {
                text: a.label,
                sub: a.hint,
                on: a.id === p.audioId,
                act: `film:audio:${a.id}`,
              }),
            ),
            ...(!allAudios && more > 0
              ? [row('choice', { text: t('player.audioMore', { n: more }), act: 'film:audios' })]
              : []),
            ...(p.preferAudio
              ? [
                  row('choice', {
                    text: p.preferAudio.label,
                    sub: t('player.audioPreferHint'),
                    on: p.preferAudio.on,
                    act: 'film:prefer',
                  }),
                ]
              : []),
          ]
        : [
            row('choice', { text: t('player.off'), on: !p.subtitleId, act: 'film:subtitle:' }),
            ...p.subtitles.map((s) =>
              row('choice', {
                text: s.label,
                sub:
                  s.id === p.subtitleId && p.subtitleStatus
                    ? t(
                        p.subtitleStatus === 'checking'
                          ? 'player.subtitleChecking'
                          : p.subtitleStatus === 'extracting'
                            ? 'player.subtitleExtracting'
                            : 'player.subtitleNone',
                      )
                    : s.hint,
                on: s.id === p.subtitleId,
                act: `film:subtitle:${s.id}`,
              }),
            ),
            ...(p.onSubtitleNext
              ? [
                  {
                    name: '',
                    key: 'other',
                    shape: 'button' as const,
                    items: [{ text: t('player.subtitleNext'), act: 'film:other' }],
                  },
                ]
              : []),
          ]),
    ],

    style: () => [
      head(t('player.subtitleStyle')),
      {
        name: t('player.size'),
        key: 'size',
        shape: 'seg',
        fill: true,
        from: SIZES.indexOf(p.subtitleSize),
        items: SIZES.map((s) => ({
          text: t(`player.size.${s}` as MessageKey),
          on: s === p.subtitleSize,
          act: `film:size:${s}`,
        })),
      },
      row('choice', {
        text: t('player.subtitleBackground'),
        on: p.subtitleBackground,
        act: 'film:background',
      }),
      {
        name: t('player.subtitleDelay'),
        key: 'delay',
        shape: 'button',
        items: [
          { text: sec(-0.25), act: 'film:delay:-0.25' },
          { text: sec(p.subtitleDelay), still: true, act: '' },
          { text: sec(0.25), act: 'film:delay:0.25' },
        ],
      },
      ...(p.subtitleDelay
        ? [
            {
              name: '',
              key: 'reset',
              shape: 'button' as const,
              items: [{ text: t('player.reset'), act: 'film:delay:0' }],
            },
          ]
        : []),
      ...(p.subtitleSpeed !== null
        ? [
            {
              ...row('choice', {
                text: t('player.auto'),
                sub: p.subtitleAutoSpeed ?? undefined,
                on: p.subtitleSpeed === 'auto',
                act: 'film:speed:auto',
              }),
              name: t('player.subtitleSpeed'),
            },
            ...[{ id: 'normal', label: t('player.normal') }, ...SPEEDS].map((s) =>
              row('choice', {
                text: s.label,
                on: p.subtitleSpeed === s.id,
                act: `film:speed:${s.id}`,
              }),
            ),
          ]
        : []),
    ],

    quality: () => [
      head(t('player.quality')),
      ...p.qualities.map((q) =>
        row('choice', { text: q.label, on: q.id === p.qualityId, act: `film:quality:${q.id}` }),
      ),
    ],

    report: () => [
      head(t('player.report')),
      ...PROBLEMS.map(([problem, key]) =>
        row('menu', { text: t(key), act: `film:report:${problem}` }),
      ),
    ],
  };
  /** Where the light begins: on what is chosen, or below the top. */
  const start: Partial<Record<Page, string>> = {
    subtitles: tab === 'subtitles' ? `film:subtitle:${p.subtitleId ?? ''}` : undefined,
    style: 'size',
    quality: `film:quality:${p.qualityId}`,
    report: `film:report:${PROBLEMS[0]![0]}`,
  };
  usePanel(
    {
      id: `menu-${page}`,
      look: 'sheet',
      title: '',
      back: true,
      from: start[page],
      rows: pages[page](),
    },
    (what, value) => {
      if (what === 'page') p.onPage(value as Page);
      else if (what === 'main') p.onPage('main');
      else if (what === 'tab') setTab(value as typeof tab);
      else if (what === 'audios') setAllAudios(true);
      else if (what === 'prefer') p.onPreferAudio(!p.preferAudio?.on);
      // Stays open: whether they fit is seen beside it.
      else if (what === 'subtitle') p.onSubtitle(value || null);
      else if (what === 'other') p.onSubtitleNext?.();
      else if (what === 'size') p.onSubtitleSize(value as (typeof SIZES)[number]);
      else if (what === 'background') p.onSubtitleBackground(!p.subtitleBackground);
      else if (what === 'delay') {
        const by = Number(value);
        p.onSubtitleDelay(by ? Math.round((p.subtitleDelay + by) * 100) / 100 : 0);
      } else if (what === 'speed') p.onSubtitleSpeed(value);
      else if (what === 'quality') p.onQuality(value);
      else if (what === 'audio') {
        p.onDone();
        p.onAudio(value);
      } else if (what === 'another') {
        p.onDone();
        tvControls.another();
      } else if (what === 'report') {
        p.onDone();
        // The television goes through the sources by itself, and is the one to leave this one.
        if (value === 'wrongSubtitles' || value === 'subtitleSync') p.onReport?.(value);
        else tvControls.another();
      }
    },
  );
  return null;
}
