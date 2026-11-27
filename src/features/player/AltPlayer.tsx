import { useState } from 'react';
import { useI18n } from '@/i18n/i18n';
import { altPlayerUrl, type AltPlayerRequest } from './altEmbed';

/**
 * Full-screen overlay with the alternative (embedded) player. It refuses to play inside a
 * sandboxed iframe, so there is no sandbox: pop-up ads from it are possible. The referrer
 * is not sent.
 */
export function AltPlayer({
  request,
  title,
  onClose,
  onSubtitles,
  auto = false,
}: {
  request: AltPlayerRequest;
  title: string;
  onClose: () => void;
  /** Open our own subtitle menu (language, size, delay). */
  onSubtitles: () => void;
  /** Opened by itself because no addon source worked. */
  auto?: boolean;
}) {
  const { t } = useI18n();
  // Fixed when it opens: a changing address would reload the player.
  const [src] = useState(() => altPlayerUrl(request));
  return (
    <div className="absolute inset-0 z-50 flex flex-col bg-black">
      <div className="flex items-center gap-3 bg-neutral-900 px-4 py-2 text-sm">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg bg-white/10 px-3 py-1.5 font-semibold hover:bg-white/20"
        >
          ← {t('player.altBack')}
        </button>
        <span className="min-w-0 flex-1 truncate text-white/70">
          {title} · {t(auto ? 'player.altAuto' : 'player.altNote')}
        </span>
        <button
          type="button"
          onClick={onSubtitles}
          className="rounded-lg bg-white/10 px-3 py-1.5 font-semibold hover:bg-white/20"
        >
          CC · {t('player.subtitles')}
        </button>
      </div>
      <iframe
        title={title}
        src={src}
        className="min-h-0 w-full flex-1 border-0"
        allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
        allowFullScreen
        referrerPolicy="no-referrer"
      />
    </div>
  );
}
