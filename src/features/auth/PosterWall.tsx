import { useState } from 'react';
import { useTmdb } from '@/lib/tmdb/hooks';
import { tmdbImage } from '@/lib/tmdb/images';
import type { MediaSummary, Paged } from '@/lib/tmdb/types';

/** One list per row, so the rows differ: trending, popular movies, popular series, top rated. */
const ROWS: { path: string; seconds: number; reverse: boolean }[] = [
  { path: 'trending/all/week', seconds: 110, reverse: false },
  { path: 'movie/popular', seconds: 130, reverse: true },
  { path: 'tv/popular', seconds: 120, reverse: false },
  { path: 'movie/top_rated', seconds: 140, reverse: true },
];

function Poster({ src }: { src: string }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <img
      src={src}
      alt=""
      draggable={false}
      onLoad={() => setLoaded(true)}
      className={`bg-surface-2 aspect-[2/3] w-24 shrink-0 rounded-lg object-cover shadow-lg transition-opacity duration-700 sm:w-28 lg:w-32 ${
        loaded ? 'opacity-100' : 'opacity-0'
      }`}
    />
  );
}

function Row({ path, seconds, reverse }: (typeof ROWS)[number]) {
  const { data } = useTmdb<Paged<MediaSummary>>(path);
  const posters = (data?.results ?? [])
    .map((m) => tmdbImage(m.poster_path, 'w185'))
    .filter((s): s is string => Boolean(s))
    .slice(0, 14);
  if (posters.length < 6) return <div className="h-36 sm:h-42 lg:h-48" />;
  // The list twice, so the row can slide by half its width and start over without a jump.
  return (
    <div
      className="cp-marquee flex w-max gap-3"
      style={{
        animationDuration: `${seconds}s`,
        animationDirection: reverse ? 'reverse' : 'normal',
        animationTimingFunction: `steps(${seconds * 20})`, // 20 small steps a second
      }}
    >
      {[...posters, ...posters].map((src, i) => (
        <Poster key={i} src={src} />
      ))}
    </div>
  );
}

/** Four slowly sliding rows of posters behind the sign-in card, dimmed so the card reads. */
export function PosterWall() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute inset-[-25%] flex -rotate-6 flex-col justify-center gap-3">
        {ROWS.map((row) => (
          <Row key={row.path} {...row} />
        ))}
      </div>
      <div className="bg-bg/75 absolute inset-0" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(11,13,18,0.35),rgba(11,13,18,0.95)_75%)]" />
    </div>
  );
}
