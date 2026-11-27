/** Which subtitle language to switch on by itself, from what the viewer chose before. */
import { normalizeLang } from './subtitles';

const base = (code: string) => normalizeLang(code).split('-')[0]!;

/**
 * Keeps the viewer's choice from one episode (or film) to the next, and falls back when the
 * file has no such subtitles: the exact language ("pt-BR"), then the same language ("pt"),
 * then the language of the app, then English. Null when the choice was "off", or nothing fits.
 */
export function pickSubtitleOption(
  options: { id: string }[],
  preferred: string,
  uiLang: string,
): string | null {
  if (!preferred) return null;
  const ids = options.map((o) => o.id);
  const want = normalizeLang(preferred);
  const chain = [
    want,
    ...ids.filter((id) => base(id) === base(want)),
    ...(uiLang === 'pt' ? ['pt', 'pt-BR'] : [uiLang]),
    'en',
  ];
  return chain.find((id) => ids.includes(id)) ?? null;
}
