/**
 * Audio in other languages from the other sources: the file playing often has one or two tracks,
 * while Torrentio lists dubbed and multi-language releases of the same film. What a source
 * speaks is read from its description (flags, "DUBLADO", "VFF"…); that is only a hint, so the
 * player looks inside the file once it is open.
 */
import type { MediaInfo } from '@/features/addons/streamingServer';
import type { AddonStream } from '@/features/addons/stremio';
import { normalizeLang } from './subtitles';

export const baseLang = (code: string): string => normalizeLang(code).split('-')[0]!;

/** Country of a flag → language. Torrentio gives Brazilian dubs the Portuguese flag too. */
const FLAGS = new Map(
  (
    'GB:en US:en PT:pt BR:pt ES:es MX:es FR:fr DE:de IT:it RU:ru UA:uk JP:ja KR:ko CN:zh TW:zh ' +
    'IN:hi NL:nl PL:pl CZ:cs HU:hu BG:bg DK:da SE:sv NO:no FI:fi TR:tr SA:ar ID:id MY:ms TH:th ' +
    'VN:vi RO:ro GR:el IL:he HR:hr RS:sr SK:sk SI:sl LT:lt LV:lv EE:et IR:fa'
  )
    .split(' ')
    .map((x) => x.split(':') as [string, string]),
);

/** Only words that mean the sound is in that language ("Italian" may be in the film's name). */
const WORDS: [RegExp, string][] = [
  [/\b(dublad[oa]s?|nacional|pt-?br[ ._-]?(audio|dub)|audio[ ._-]?pt(-?br)?)\b/i, 'pt'],
  [/\b(latino|castellano)\b/i, 'es'],
  [/\b(truefrench|vff|vfq|vf2|vfi)\b/i, 'fr'],
];
const DUBBED =
  /\b(dublad[oa]s?|dual|dub(bed)?|multi|nacional|latino|castellano|vff?|truefrench)\b/i;

type Described = Pick<AddonStream, 'name' | 'title' | 'filename'>;
const textOf = (s: Described) => [s.name, s.title, s.filename].filter(Boolean).join('\n');

/**
 * Languages (without region) a source is said to speak. One that says nothing, and isn't a
 * dub, speaks the film's own.
 */
export function audioLangsOf(s: Described, original?: string | null): string[] {
  const text = textOf(s);
  const langs = new Set<string>();
  for (const [flag] of text.matchAll(/[\u{1F1E6}-\u{1F1FF}]{2}/gu)) {
    const country = [...flag].map((c) => String.fromCharCode(c.codePointAt(0)! - 0x1f1e6 + 65));
    const lang = FLAGS.get(country.join(''));
    if (lang) langs.add(lang);
  }
  for (const [re, lang] of WORDS) if (re.test(text)) langs.add(lang);
  if (original && (langs.size ? /\b(multi|dual)\b/i.test(text) : !DUBBED.test(text)))
    langs.add(baseLang(original));
  return [...langs];
}

/** So many languages, or "multi subs", usually speaks of the subtitles: tried last. */
const doubtful = (s: Described) =>
  audioLangsOf(s).length > 6 || /\bmulti[ ._-]?subs?\b/i.test(textOf(s));

/** The sources said to speak `lang`, the likeliest first (otherwise in the order given). */
export function sourcesSpeaking<T extends Described>(
  sources: T[],
  lang: string,
  original?: string | null,
): T[] {
  return sources
    .filter((s) => audioLangsOf(s, original).includes(baseLang(lang)))
    .sort((a, b) => Number(doubtful(a)) - Number(doubtful(b)));
}

/** Languages the other sources add to those already here (`have`), `first` ones leading. */
export function otherAudioLangs(
  sources: Described[],
  have: string[],
  original: string | null | undefined,
  first: string[],
): string[] {
  const here = new Set(have.map(baseLang));
  const count = new Map<string, number>();
  for (const s of sources)
    for (const l of audioLangsOf(s, original))
      if (!here.has(l)) count.set(l, (count.get(l) ?? 0) + 1);
  const lead = [...new Set(first.map(baseLang))];
  const rank = (l: string) => (lead.includes(l) ? lead.indexOf(l) : lead.length);
  return [...count.keys()].sort((a, b) => rank(a) - rank(b) || count.get(b)! - count.get(a)!);
}

/** Does the opened file speak `lang`? Tracks that don't say are believed to be as described. */
export function fileSpeaks(media: Pick<MediaInfo, 'audio'>, lang: string): boolean {
  if (!media.audio.length) return false;
  const said = media.audio.flatMap((a) => (a.lang ? [baseLang(a.lang)] : []));
  const known = said.filter((l) => l !== 'und');
  return known.length ? known.includes(baseLang(lang)) : true;
}
