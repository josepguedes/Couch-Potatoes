import { onPhone } from '@/lib/phone';
import { tmdbImage } from '@/lib/tmdb/images';

/**
 * The light of a picture spread over the page behind everything, like a screen in a dark room.
 * A tiny copy is blurred and then stretched: blurring it at full size would be slow.
 */
export function Ambient({ path }: { path: string | null | undefined }) {
  // Not on a phone: the blur is far too costly there.
  const src = onPhone ? undefined : tmdbImage(path, 'w300');
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {src && (
        <img
          key={src}
          src={src}
          alt=""
          className="absolute top-1/2 left-1/2 h-[20vh] w-[20vw] max-w-none -translate-x-1/2 -translate-y-1/2 scale-[7] animate-[cp-glow-in_1.6s_ease-out] object-cover opacity-55 blur-[14px] saturate-150"
        />
      )}
      <div className="from-bg/30 via-bg/55 to-bg/85 absolute inset-0 bg-gradient-to-b" />
    </div>
  );
}
