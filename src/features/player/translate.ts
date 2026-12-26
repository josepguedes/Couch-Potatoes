/**
 * Subtitles in Portuguese or English for a title that has none: a file in another language is
 * translated, line by line, and keeps its own times, so everything that syncs a subtitle works
 * on it as on any other.
 *
 * A translated file goes by a made-up address ("translated:pt:en:https://…") that says what it
 * is made from, so the player lists, picks and skips it like the rest.
 */
import type { Cue, SubtitleFile } from './subtitles';

// ─── Addresses ────────────────────────────────────────────────────────────────

const ADDRESS = /^translated:([\w-]+):([\w-]+):(.+)$/s;

export const translatedUrl = (to: string, from: string, url: string) =>
  `translated:${to}:${from}:${url}`;

export function parseTranslated(url: string): { to: string; from: string; url: string } | null {
  const m = ADDRESS.exec(url);
  return m && { to: m[1]!, from: m[2]!, url: m[3]! };
}

/** The file a subtitle's times come from: itself, or the one it is translated from. */
export const originalUrl = (url: string): string => parseTranslated(url)?.url ?? url;

// ─── What to translate ────────────────────────────────────────────────────────

/** Translated from the first of these there is: the best translated, and the best timed. */
const FROM = ['en', 'es', 'fr', 'it', 'de', 'pt', 'pt-BR'];
/** Close enough to Portuguese and English to go straight from what is said in the film. */
const DIRECT = new Set(['es', 'fr', 'it', 'de', 'pt']);
/** Files offered per language, for when the first doesn't work or doesn't fit. */
const MAX_FILES = 5;

const base = (code: string) => code.split('-')[0]!;

export type Translation = { to: string; from: string; url: string };

/**
 * The translations worth offering: European Portuguese and English, each only when the title has
 * no real one (a file with only the signs and foreign lines, "forced", doesn't count).
 * Brazilian subtitles are adapted: people translated them, so they say what the film says, and
 * only the wording changes. Otherwise it is the language spoken in the film (`original`), as a
 * translation of a translation drifts from what is said, and then English.
 * `files` are the subtitles there are, best first within each language, languages normalised.
 */
export function translationsFor(
  files: { url: string; lang: string; forced?: boolean }[],
  original?: string | null,
): Translation[] {
  const real = files.filter((f) => !f.forced && f.lang !== 'und');
  const rank = (lang: string) =>
    original && DIRECT.has(base(original)) && base(lang) === base(original)
      ? -1
      : FROM.includes(lang)
        ? FROM.indexOf(lang)
        : FROM.length;
  // Stable: the best file of a language stays first.
  const sources = [...real].sort((a, b) => rank(a.lang) - rank(b.lang));
  const from = (to: string, list: typeof real) =>
    list.slice(0, MAX_FILES).map((f) => ({ to, from: f.lang, url: f.url }));
  const brazilian = real.filter((f) => f.lang === 'pt-BR');
  return [
    ...(real.some((f) => f.lang === 'pt')
      ? []
      : from('pt', brazilian.length ? brazilian : sources)),
    ...(real.some((f) => base(f.lang) === 'en') ? [] : from('en', sources)),
  ];
}

// ─── Wording ──────────────────────────────────────────────────────────────────

/** Sounds ("[GUN COCKS]", "(sighs)") and who speaks ("JOHN:"): translated, they come out absurd. */
const SOUNDS = /\[[^\]]*\]|\([^)]*\)/g;
const SPEAKER = /^(\s*[-–—]?\s*)\p{Lu}[\p{Lu}\d .'’-]{1,24}:\s+/u;

/** Shouted lines are taken for names and left half translated: written as any other sentence. */
function calm(text: string): string {
  if (/\p{Ll}/u.test(text) || (text.match(/\p{Lu}/gu)?.length ?? 0) < 5) return text;
  return text.toLowerCase().replace(/(^|[.!?…]\s+|^\s*[-–—]\s*)(\p{Ll})/gu, (m) => m.toUpperCase());
}

/** What people say, without the notes for the deaf. Subtitles that were only that are left out. */
export function spokenOnly(cues: Cue[]): Cue[] {
  return cues.flatMap((c) => {
    const text = c.text
      .replace(SOUNDS, '')
      .split('\n')
      .map((l) => calm(l.replace(SPEAKER, '$1')).replace(/\s+/g, ' ').trim())
      .filter((l) => /[\p{L}\p{N}♪]/u.test(l))
      .join('\n');
    return text ? [{ ...c, text }] : [];
  });
}

/** Brazilian words the service leaves in European Portuguese. */
const EUROPEAN: [RegExp, string][] = [
  [/\bcafé da manhã/gi, 'pequeno-almoço'],
  [/\bno banheiro\b/gi, 'na casa de banho'],
  [/\bdo banheiro\b/gi, 'da casa de banho'],
  [/\bao banheiro\b/gi, 'à casa de banho'],
  [/\bo banheiro\b/gi, 'a casa de banho'],
  [/\bum banheiro\b/gi, 'uma casa de banho'],
  [/\bbanheiro\b/gi, 'casa de banho'],
  [/\bcelular\b/gi, 'telemóvel'],
  [/\bcelulares\b/gi, 'telemóveis'],
  [/(?<!\p{L})ônibus\b/giu, 'autocarro'],
  [/\btrem\b/gi, 'comboio'],
  [/\bmamãe(?!\p{L})/giu, 'mamã'],
  [/\bpapai\b/gi, 'papá'],
  [/\bsorvete\b/gi, 'gelado'],
  [/(?<!\p{L})xícara\b/giu, 'chávena'],
  [/\bdelegacia\b/gi, 'esquadra'],
  [/\bcaminhão(?!\p{L})/giu, 'camião'],
];

export function european(text: string): string {
  let out = text;
  for (const [re, word] of EUROPEAN)
    out = out.replace(re, (m) =>
      /^\p{Lu}/u.test(m) ? word.charAt(0).toUpperCase() + word.slice(1) : word,
    );
  return out;
}

// ─── Lines ↔ sentences ────────────────────────────────────────────────────────
// A sentence often runs over two or three subtitles, and half a sentence translates badly: those
// are put together, translated, and shared out again over the same subtitles.

type Unit = {
  text: string;
  /** Subtitles it covers, and how much of the text was in each. */
  cues: number[];
  sizes: number[];
};

const ENDS = /[.!?…:;"”»)\]♪#-]\s*$/;
const DASH = /^\s*[-–—]/;
const NEW_VOICE = /^\s*[-–—♪#[(]/;
/** Written without spaces or full stops: each subtitle on its own. */
const NO_JOIN = new Set(['zh', 'ja', 'ko', 'th', 'lo', 'km']);
const MAX_JOINED = 3;
const JOIN_GAP_SEC = 1;

const flat = (text: string) => text.replace(/\s*\n\s*/g, ' ').trim();

export function toUnits(cues: Cue[], from: string): Unit[] {
  const units: Unit[] = [];
  const join = !NO_JOIN.has(base(from));
  let open: Unit | null = null;
  for (const [i, c] of cues.entries()) {
    const lines = c.text.split('\n');
    // Two people in one subtitle ("- Yes. / - No.", or only the first marked): each on their own.
    const speaks = (l: string, k: number) =>
      DASH.test(l) || (k > 0 && DASH.test(lines[0]!) && /[.!?…]\s*$/.test(lines[k - 1]!));
    if (lines.filter(speaks).length > 1) {
      const voices: string[] = [];
      lines.forEach((l, k) => {
        if (speaks(l, k) || !voices.length) voices.push(l.trim());
        else voices[voices.length - 1] += ` ${l.trim()}`;
      });
      for (const text of voices) units.push({ text, cues: [i], sizes: [text.length] });
      open = null;
      continue;
    }
    const text = flat(c.text);
    const before = cues[i - 1];
    if (
      open &&
      before &&
      c.start - before.end < JOIN_GAP_SEC &&
      open.cues.length < MAX_JOINED &&
      !NEW_VOICE.test(text)
    ) {
      open.text += ` ${text}`;
      open.cues.push(i);
      open.sizes.push(text.length);
    } else {
      open = { text, cues: [i], sizes: [text.length] };
      units.push(open);
    }
    if (!join || ENDS.test(text)) open = null;
  }
  return units;
}

/** Shares `text` out in pieces of about the given sizes, between words, after a comma if near. */
export function shareOut(text: string, sizes: number[]): string[] {
  if (sizes.length < 2) return [text];
  const words = text.split(/\s+/).filter(Boolean);
  // Too short to share: it stays up for as long as the original did.
  if (words.length < sizes.length) return sizes.map(() => text);
  const total = sizes.reduce((a, b) => a + b, 0) || 1;
  const ends: number[] = [];
  let n = 0;
  for (const w of words) ends.push((n += w.length + 1));
  const out: string[] = [];
  let from = 0;
  let wanted = 0;
  for (const [k, size] of sizes.entries()) {
    if (k === sizes.length - 1) {
      out.push(words.slice(from).join(' '));
      break;
    }
    wanted += (size / total) * n;
    // At least one word is left for each piece still to come.
    const last = words.length - (sizes.length - 1 - k);
    let best = from + 1;
    let bestCost = Infinity;
    for (let to = from + 1; to <= last; to++) {
      const cost = Math.abs(ends[to - 1]! - wanted) - (/[,.!?…;:]$/.test(words[to - 1]!) ? 8 : 0);
      if (cost < bestCost) [best, bestCost] = [to, cost];
    }
    out.push(words.slice(from, best).join(' '));
    from = best;
  }
  return out;
}

const LINE = 42;

/** Two lines of about the same length when it is too long for one. */
export function wrapLine(text: string): string {
  if (text.length <= LINE) return text;
  const mid = text.length / 2;
  let at = -1;
  for (let i = text.indexOf(' '); i >= 0; i = text.indexOf(' ', i + 1))
    if (at < 0 || Math.abs(i - mid) < Math.abs(at - mid)) at = i;
  return at < 0 ? text : `${text.slice(0, at)}\n${text.slice(at + 1)}`;
}

/** The subtitles with the translated texts in place, at the same times. */
export function putBack(cues: Cue[], units: Unit[], texts: string[]): Cue[] {
  const out: string[][] = cues.map(() => []);
  units.forEach((u, i) => {
    const pieces = shareOut(texts[i]!.trim(), u.sizes);
    u.cues.forEach((c, k) => out[c]!.push(wrapLine(pieces[k]!)));
  });
  return cues.map((c, i) => ({ ...c, text: out[i]!.join('\n') || c.text }));
}

// ─── Translating ──────────────────────────────────────────────────────────────

/** Google Translate's public address: no key, and it can be asked from a web page. */
const SERVICE = 'https://translate.googleapis.com/translate_a/t';
const BATCH_LINES = 100;
const BATCH_CHARS = 6000;
const AT_ONCE = 3;
const TIMEOUT_MS = 15_000;

const serviceLang = (code: string): string => {
  if (code === 'pt') return 'pt-PT';
  if (code === 'pt-BR') return 'pt';
  if (base(code) === 'zh') return code === 'zh-Hant' ? 'zh-TW' : 'zh-CN';
  if (code === 'nb' || code === 'nn') return 'no';
  return base(code);
};

/** Its answer: one text per line, or `[text, language]` pairs. Throws when lines are missing. */
export function readAnswer(answer: unknown, lines: number): string[] {
  const list: unknown[] = Array.isArray(answer) ? answer : [];
  const texts = list.map((x) => (Array.isArray(x) ? (x[0] as unknown) : x));
  if (texts.length !== lines || !texts.every((x) => typeof x === 'string'))
    throw new Error('Unexpected translation');
  return texts as string[];
}

const wait = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => (clearTimeout(t), resolve()), { once: true });
  });

export type Translator = (
  texts: string[],
  from: string,
  to: string,
  signal?: AbortSignal,
) => Promise<string[]>;

const askService: Translator = async (texts, from, to, signal) => {
  const query = new URLSearchParams({
    client: 'gtx',
    sl: serviceLang(from),
    tl: serviceLang(to),
    format: 'text',
  });
  const body = new URLSearchParams(texts.map((t) => ['q', t]));
  for (let attempt = 0; ; attempt++) {
    try {
      const limit = AbortSignal.timeout(TIMEOUT_MS);
      const res = await fetch(`${SERVICE}?${query}`, {
        method: 'POST',
        body,
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: signal ? AbortSignal.any([signal, limit]) : limit,
      });
      if (!res.ok) throw new Error(`Translation: HTTP ${res.status}`);
      return readAnswer(await res.json(), texts.length);
    } catch (err) {
      if (signal?.aborted || attempt >= 2) throw err;
      await wait(1000 * (attempt + 1), signal);
      signal?.throwIfAborted();
    }
  }
};

/** What was translated already: a track still being read from the video only adds its new lines. */
const known = new Map<string, string>();

export async function translateCues(
  cues: Cue[],
  from: string,
  to: string,
  signal?: AbortSignal,
  ask: Translator = askService,
): Promise<Cue[]> {
  const spoken = spokenOnly(cues);
  const units = toUnits(spoken, from);
  const key = (text: string) => `${from}>${to}|${text}`;
  const done = new Map<string, string>();
  const batches: string[][] = [];
  let size = Infinity;
  for (const text of new Set(units.map((u) => u.text))) {
    const before = known.get(key(text));
    if (before !== undefined) done.set(text, before);
    // Nothing to translate in "♪" or "...".
    if (before !== undefined || !/\p{L}/u.test(text)) continue;
    if (size + text.length > BATCH_CHARS || batches.at(-1)!.length >= BATCH_LINES) {
      batches.push([]);
      size = 0;
    }
    batches.at(-1)!.push(text);
    size += text.length;
  }
  if (known.size > 20_000) known.clear();
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let b = batches.shift(); b; b = batches.shift()) {
        const texts = await ask(b, from, to, signal);
        b.forEach((t, i) => {
          done.set(t, texts[i]!);
          known.set(key(t), texts[i]!);
        });
      }
    }),
  );
  const texts = units.map((u) => done.get(u.text) ?? u.text);
  return putBack(spoken, units, to === 'pt' ? texts.map(european) : texts);
}

// ─── Kept for next time ───────────────────────────────────────────────────────

/** Also named in public/sw.js, which clears the caches it doesn't know. */
const KEPT = 'cp-translations-v2';
const MAX_KEPT = 80;
const keptAs = (url: string) => `https://translations.invalid/?of=${encodeURIComponent(url)}`;

async function readKept(url: string): Promise<Cue[] | null> {
  try {
    const hit = await (await caches.open(KEPT)).match(keptAs(url));
    return hit ? ((await hit.json()) as Cue[]) : null;
  } catch {
    return null; // no cache here (private window, plain http)
  }
}

async function keep(url: string, cues: Cue[]): Promise<void> {
  try {
    const cache = await caches.open(KEPT);
    await cache.put(keptAs(url), new Response(JSON.stringify(cues)));
    const keys = await cache.keys();
    const old = keys.slice(0, Math.max(0, keys.length - MAX_KEPT));
    await Promise.all(old.map((k) => cache.delete(k)));
  } catch {
    // ignore
  }
}

/** The translated file at `url`; `load` gets the one it is made from. */
export async function fetchTranslated(
  url: string,
  load: (original: string) => Promise<SubtitleFile>,
  signal?: AbortSignal,
): Promise<SubtitleFile> {
  const t = parseTranslated(url);
  if (!t) throw new Error('Not a translated subtitle');
  const kept = await readKept(url);
  if (kept?.length) return { cues: kept, complete: true };
  const file = await load(t.url);
  const cues = await translateCues(file.cues, t.from, t.to, signal);
  if (file.complete) void keep(url, cues);
  return { cues, complete: file.complete };
}
