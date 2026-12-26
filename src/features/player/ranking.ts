/**
 * Picks the best stream to play automatically. Addons describe each stream in free
 * text ("1080p WEB-DL x264 AAC 💾 2.1 GB 👤 120"), so we read what we can from it and
 * score each one for *this* browser and *this* connection.
 */
import type { AddonStream, StreamSubtitle } from '@/features/addons/stremio';
import { parseRelease, scoreSubtitle } from './subtitleMatch';
import { audioLangsOf, baseLang, sourcesSpeaking } from './audioSources';

export type StreamInfo = {
  /** Vertical resolution; 0 when unknown. */
  res: number;
  hevc: boolean;
  h264: boolean;
  av1: boolean;
  hdr: boolean;
  /** AC3 / E-AC3 / DTS / TrueHD: many browsers can't decode these. */
  surroundAudio: boolean;
  /** DTS / TrueHD: no browser decodes these, whatever it says about AC3. */
  undecodableAudio: boolean;
  /** Plain stereo (2.0): plays everywhere. */
  stereo: boolean;
  aac: boolean;
  mp4: boolean;
  remux: boolean;
  /** Dubbed or dual-audio release: the sound isn't the film's original language. */
  dubbed: boolean;
  /** Cam / telesync / screener rips. */
  lowQualitySource: boolean;
  seeders: number | null;
  sizeGB: number | null;
  /** Debrid-cached (⚡, [RD+], …): starts instantly. */
  cached: boolean;
};

export type Candidate = AddonStream & { source: string };

/** What identifies the kind of source that played well, to pick the same kind next time. */
export type Fingerprint = { source: string; res: number; group: string | null };

/**
 * Addon + picture quality + release group (the "-GROUP" at the end of the name, or the
 * tracker an addon like Torrentio names after ⚙️). Episodes of one series are usually
 * released by the same group, so this finds "the same source" even without a bingeGroup.
 */
export function fingerprintOf(
  s: Pick<Candidate, 'source' | 'title' | 'filename' | 'name'>,
  info: Pick<StreamInfo, 'res'>,
): Fingerprint {
  const text = [s.title, s.filename].filter(Boolean).join('\n');
  const first = (s.filename ?? s.title ?? '').split('\n')[0]!.trim();
  const group = /-([A-Za-z0-9]{2,12})(?:\[[^\]]*\])?(?:\.\w{2,4})?$/.exec(first)?.[1];
  const provider = /⚙️\s*([^\s\n]+)/u.exec(text)?.[1];
  return {
    source: s.source,
    res: info.res,
    group: (group ?? provider ?? null)?.toLowerCase() ?? null,
  };
}
export type RankedStream = Candidate & {
  info: StreamInfo;
  score: number;
  /** The score whatever its audio language: what compares the sources of one language. */
  plainScore: number;
};

export type RankContext = {
  /** Estimated download speed in Mbit/s. */
  bandwidthMbps: number;
  canPlayHevc: boolean;
  canPlaySurround: boolean;
  /** Something can convert what the browser can't play: a streaming server, or the device itself. */
  serverAvailable: boolean;
  /** Torrents can be opened: a streaming server is reachable (default: `serverAvailable`). */
  torrentsAvailable?: boolean;
  /** Runtime in minutes, to estimate bitrate from file size. */
  runtimeMin?: number | null;
  /** Hrefs that failed recently. */
  failed?: ReadonlySet<string>;
  /** Href that played fine last time for this title. */
  preferredHref?: string | null;
  /** bingeGroup of the stream used for the previous episode. */
  bingeGroup?: string | null;
  /** The kind of source that played the previous episode (when it has no bingeGroup). */
  fingerprint?: Fingerprint | null;
  /** The viewer's subtitle language: sources that come with it in sync are preferred. */
  wantedLang?: string | null;
  /** Subtitles the addons listed for the title (to see which source they were made for). */
  subtitles?: StreamSubtitle[];
  /** Audio language the viewer chose for the title, when it isn't the film's own. */
  wantedAudio?: string | null;
  /** Movies: its release year and names, to leave out another film's release. */
  year?: number | null;
  names?: string[];
};

/** Said to have the audio the viewer chose (see audioSources.ts). */
const speaksWanted = (s: Candidate, ctx: RankContext) =>
  Boolean(ctx.wantedAudio) && audioLangsOf(s).includes(baseLang(ctx.wantedAudio!));

const has = (re: RegExp, text: string) => re.test(text);

const parsed = new Map<string, StreamInfo>();

/** What a stream's description says about it (remembered: a list is ranked many times). */
export function parseStreamInfo(
  s: Pick<AddonStream, 'name' | 'title' | 'filename' | 'href' | 'kind'>,
): StreamInfo {
  const key = `${s.kind}|${s.name}|${s.title}|${s.filename}|${s.kind === 'direct' ? s.href : ''}`;
  let info = parsed.get(key);
  if (!info) {
    info = readStreamInfo(s);
    if (parsed.size > 3000) parsed.clear();
    parsed.set(key, info);
  }
  return info;
}

function readStreamInfo(
  s: Pick<AddonStream, 'name' | 'title' | 'filename' | 'href' | 'kind'>,
): StreamInfo {
  const text = [s.name, s.title, s.filename, s.kind === 'direct' ? s.href : '']
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  const res = has(/\b(2160p?|4k|uhd)\b/, text)
    ? 2160
    : has(/\b(1080p?|fhd)\b/, text)
      ? 1080
      : has(/\b(720p?|hd)\b/, text)
        ? 720
        : has(/\b(576p?|480p?|360p?|sd)\b/, text)
          ? 480
          : 0;

  const seedMatch = /👤\s*(\d+)|\bseed(?:ers?|s)?\W{0,3}(\d+)/i.exec(text);
  const sizeMatch = /(\d+(?:[.,]\d+)?)\s*(gb|gib|mb|mib)\b/i.exec(text);
  let sizeGB: number | null = null;
  if (sizeMatch) {
    const n = Number(sizeMatch[1]!.replace(',', '.'));
    sizeGB = /^m/i.test(sizeMatch[2]!) ? n / 1024 : n;
  }

  return {
    res,
    hevc: has(/\b(x\.?265|h\.?265|hevc)\b/, text),
    h264: has(/\b(x\.?264|h\.?264|avc)\b/, text),
    av1: has(/\bav1\b/, text),
    hdr: has(/\b(hdr(10)?\+?|dolby\W?vision|dovi|dv)\b/, text),
    surroundAudio: has(/\b(e?-?ac-?3|ddp?\+?(\d\.\d)?|dd\+|dts(-?hd|-?x)?|truehd|atmos)\b/, text),
    undecodableAudio: has(/\b(dts(-?hd|-?x|-?ma)?|truehd|true-hd|pcm|lpcm|flac)\b/, text),
    stereo: has(/\b(2\.0|stereo)\b/, text),
    aac: has(/\baac\b/, text),
    mp4: has(/\.mp4\b|\bmp4\b/, text),
    remux: has(/\bremux\b/, text),
    dubbed: has(
      /\b(dublad[oa]s?|dual[ ._-]?(audio|áudio)|dual|dubbed|dub|multi[ ._-]?(audio|lang)|nacional|latino|castellano|vff?|truefrench|pt-?br[ ._-]?(audio|dub))\b/,
      text,
    ),
    lowQualitySource: has(
      /\b(hd-?cam|cam-?rip|cam|hd-?ts|telesync|telecine|screener|scr|hdtc)\b/,
      text,
    ),
    seeders: seedMatch ? Number(seedMatch[1] ?? seedMatch[2]) : null,
    sizeGB,
    cached: has(
      /⚡|\[(rd|ad|pm|tb|dl|ed|oc|pk|ad)\+\]|\b(rd|ad|tb|pm)\+|\binstant\b|\bcached\b/,
      text,
    ),
  };
}

/** Link a debrid addon resolves for us (it redirects to the real file once the service has it). */
export const DEBRID_RESOLVER =
  /\/(realdebrid|alldebrid|premiumize|debridlink|torbox|offcloud|putio|easydebrid)\//i;

/** Any link a debrid addon resolves for us, cached or not. */
export const isDebridLink = (s: Pick<Candidate, 'kind' | 'href'>) =>
  s.kind === 'direct' && DEBRID_RESOLVER.test(s.href);

/** A debrid link whose file isn't cached yet: opening it makes the service start a download. */
export const isUncachedDebrid = (s: Pick<Candidate, 'kind' | 'href'>, info: { cached: boolean }) =>
  s.kind === 'direct' && DEBRID_RESOLVER.test(s.href) && !info.cached;

/**
 * Debrid addons answer a link they can't serve with a short clip that says why ("Failed
 * opening torrent due to low seeds…"). Real titles are far longer, so a tiny video from a
 * resolver, or any video far shorter than the title, is that clip and not the film.
 */
export function looksLikeErrorClip(
  durationSec: number,
  runtimeMin: number | null | undefined,
  href: string,
): boolean {
  if (!Number.isFinite(durationSec) || durationSec <= 0) return false;
  if (DEBRID_RESOLVER.test(href) && durationSec < 60) return true;
  return Boolean(runtimeMin && runtimeMin >= 20 && durationSec < 150);
}

/** Highest resolution worth trying on this connection. */
export function maxResolutionFor(mbps: number): number {
  if (mbps >= 25) return 2160;
  if (mbps >= 6) return 1080;
  if (mbps >= 2.5) return 720;
  return 480;
}

const RES_POINTS: Record<number, number> = { 2160: 110, 1080: 100, 720: 60, 480: 25, 0: 45 };

const audioScore = (s: Candidate, info: StreamInfo, ctx: RankContext) =>
  speaksWanted(s, ctx) ? 500 : info.dubbed ? -450 : 0;

/** Higher is better; below EXCLUDED means "don't auto-play this". */
export const EXCLUDED = -1000;

export function scoreStream(s: Candidate, info: StreamInfo, ctx: RankContext): number {
  if (s.kind === 'external') return EXCLUDED * 2;
  if (s.kind === 'torrent' && !(ctx.torrentsAvailable ?? ctx.serverAvailable)) return EXCLUDED * 2;
  if (ctx.failed?.has(s.href)) return EXCLUDED * 1.5;

  let score = s.kind === 'direct' ? 600 : 200;
  // Not cached at the debrid service: it may start a download that never finishes.
  if (isUncachedDebrid(s, info)) score -= 700;
  if (info.cached) score += 250;
  if (ctx.preferredHref === s.href) score += 500;
  if (ctx.bingeGroup && s.bingeGroup === ctx.bingeGroup) score += 300;
  else if (ctx.fingerprint) {
    // Same kind of source as the last episode: the same addon at the same quality, even
    // more so from the same release group.
    const fp = fingerprintOf(s, info);
    if (fp.source === ctx.fingerprint.source && fp.res === ctx.fingerprint.res)
      score += fp.group && fp.group === ctx.fingerprint.group ? 260 : 140;
  }

  // Picture: as good as the connection allows, no more.
  const maxRes = maxResolutionFor(ctx.bandwidthMbps);
  score += info.res > maxRes ? -200 : (RES_POINTS[info.res] ?? 45);

  // Browser compatibility (only matters when there is no server to convert).
  const canConvert = ctx.serverAvailable;
  if (info.h264) score += 60;
  if (info.hevc && !ctx.canPlayHevc) score -= canConvert ? 60 : 250;
  if (info.av1) score -= 40;
  if (info.hdr) score -= 90; // looks washed out on most screens/browsers
  // Sound: a file whose audio the browser can't decode plays silently, with no error.
  if (info.undecodableAudio) score -= canConvert ? 120 : 300;
  else if (info.surroundAudio && !ctx.canPlaySurround) score -= canConvert ? 50 : 200;
  if (info.aac) score += 40;
  if (info.stereo && !info.undecodableAudio) score += 15;
  if (info.mp4) score += 30;
  // Converting 4K is more than most computers can do as fast as it plays.
  const converted =
    (info.hevc && !ctx.canPlayHevc) ||
    info.undecodableAudio ||
    (info.surroundAudio && !ctx.canPlaySurround);
  if (canConvert && converted && info.res > 1080) score -= 150;
  if (s.notWebReady) score -= canConvert ? 40 : 150;

  // Source quality.
  if (info.lowQualitySource) score -= 500;
  // The film's own audio, not a dub: only used when nothing in the original is left.
  // Unless the viewer asked for one: then those that have it lead.
  score += audioScore(s, info, ctx);
  if (info.remux) score -= 120; // huge bitrate

  // Bitrate vs connection.
  if (info.sizeGB && ctx.runtimeMin) {
    const mbps = (info.sizeGB * 8 * 1024) / (ctx.runtimeMin * 60);
    if (mbps > ctx.bandwidthMbps * 0.8) score -= 180;
    else if (mbps > ctx.bandwidthMbps * 0.5) score -= 40;
  } else if (info.sizeGB && info.sizeGB > 25) {
    score -= 100;
  }

  // Popularity: the source more people share is the one that starts fast and keeps going.
  // Debrid addons list it too (👤), so it counts for direct links as well.
  if (info.seeders !== null) {
    if (info.seeders === 0 && s.kind === 'torrent') score -= 400;
    else score += Math.min(160, Math.log2(info.seeders + 1) * 17);
  }

  return Math.round(score);
}

/**
 * Does it play well here as it is: right picture for the connection, sound and video the
 * browser can handle, original audio, not a cam or a download still to be made. Popularity
 * only chooses among these, so a much-shared file that would play badly never wins.
 */
export function playsWell(s: Candidate, info: StreamInfo, ctx: RankContext): boolean {
  if (info.dubbed && !speaksWanted(s, ctx)) return false;
  if (info.lowQualitySource || info.remux || info.hdr || info.av1) return false;
  if (info.undecodableAudio || (info.surroundAudio && !ctx.canPlaySurround)) return false;
  if (info.hevc && !ctx.canPlayHevc) return false;
  if (s.notWebReady && !ctx.serverAvailable) return false;
  if (isUncachedDebrid(s, info)) return false;
  if (s.kind === 'torrent' && info.seeders === 0) return false;
  // Not tiny just because many share it, nor more than the connection can carry.
  if (info.res === 480 || info.res > maxResolutionFor(ctx.bandwidthMbps)) return false;
  if (info.sizeGB && ctx.runtimeMin) {
    const mbps = (info.sizeGB * 8 * 1024) / (ctx.runtimeMin * 60);
    if (mbps > ctx.bandwidthMbps * 0.8) return false;
  }
  return true;
}

/** The name of the release a stream is (Torrentio puts it on the first line). */
const releaseOf = (s: Candidate) => s.filename ?? (s.title ?? '').split('\n')[0] ?? '';

/**
 * Does this source come with subtitles in the viewer's language that fit it? 3: it sends
 * them itself; 2: an addon subtitle made for this very release; 0: nothing known (it may
 * still have some once playing).
 */
export function subtitleFit(s: Candidate, wantedSubs: StreamSubtitle[], ctx: RankContext): number {
  const want = ctx.wantedLang ? baseLang(ctx.wantedLang) : null;
  if (!want) return 0;
  if (s.subtitles?.some((x) => baseLang(x.lang) === want)) return 3;
  const name = releaseOf(s);
  if (!name || wantedSubs.length === 0) return 0;
  // Only a subtitle made for this very release counts: "nearly" would let a rarely used
  // source beat the one everybody uses, and the player can sync the rest by itself.
  return wantedSubs.some((sub) => scoreSubtitle(sub, { fileName: name }).synced) ? 2 : 0;
}

function fitOf(s: Candidate, subs: StreamSubtitle[], ctx: RankContext, memo: Map<string, number>) {
  if (s.subtitles?.length) return subtitleFit(s, subs, ctx);
  const r = parseRelease(releaseOf(s));
  const key = `${r.group}|${r.source}|${[...r.editions].sort().join()}`;
  let fit = memo.get(key);
  if (fit === undefined) memo.set(key, (fit = subtitleFit(s, subs, ctx)));
  return fit;
}

/**
 * A release of another film: its name has a year, and none of them is this film's (years
 * that are part of the film's own name, like "1917", don't count).
 */
export function wrongFilm(s: Candidate, ctx: RankContext): boolean {
  if (!ctx.year) return false;
  const own = new Set((ctx.names ?? []).flatMap((n) => n.match(/\b(?:19|20)\d{2}\b/g) ?? []));
  const years = (releaseOf(s).match(/\b(?:19|20)\d{2}\b/g) ?? [])
    .filter((y) => !own.has(y))
    .map(Number);
  return years.length > 0 && !years.some((y) => Math.abs(y - ctx.year!) <= 1);
}

/** The same source as before: the file that worked, or the last episode's kind. */
function continuity(s: Candidate, info: StreamInfo, ctx: RankContext): number {
  if (ctx.preferredHref === s.href) return 4;
  if (ctx.bingeGroup && s.bingeGroup === ctx.bingeGroup) return 3;
  if (!ctx.fingerprint) return 0;
  const fp = fingerprintOf(s, info);
  if (fp.source !== ctx.fingerprint.source || fp.res !== ctx.fingerprint.res) return 0;
  return fp.group && fp.group === ctx.fingerprint.group ? 2 : 1;
}

/**
 * Best first. Among sources that play well: the one used before, then ready-made links
 * before torrents, then the best picture, then the one that comes with the viewer's
 * subtitles, then the one most people are using (👤). The rest
 * follow by score.
 */
export function rankStreams(streams: Candidate[], ctx: RankContext): RankedStream[] {
  // Only the viewer's language matters for the fit, and a few dozen files are plenty.
  const want = ctx.wantedLang ? baseLang(ctx.wantedLang) : null;
  // One subtitle per kind of release is enough to tell if a source has its own (and a
  // hash match is for the file the list was asked for, not for these sources).
  const seen = new Set<string>();
  const wantedSubs = want
    ? (ctx.subtitles ?? [])
        .filter((x) => baseLang(x.lang) === want)
        .map((x) => ({ ...x, match: undefined }))
        .filter((x) => {
          const r = parseRelease(x.fileName);
          const key = `${r.group}|${r.source}|${[...r.editions].sort().join()}`;
          return !seen.has(key) && seen.add(key);
        })
    : [];
  // Sources of one release (a group's 1080p and 720p) fit alike.
  const fits = new Map<string, number>();
  return streams
    .map((s) => {
      const info = parseStreamInfo(s);
      const score = scoreStream(s, info, ctx);
      const good = score > EXCLUDED && playsWell(s, info, ctx) && !wrongFilm(s, ctx);
      // The viewer's audio before anything else, as long as the source isn't a bad one.
      const heard =
        speaksWanted(s, ctx) &&
        score > 0 &&
        !info.lowQualitySource &&
        !isUncachedDebrid(s, info) &&
        !(s.kind === 'torrent' && info.seeders === 0) &&
        !wrongFilm(s, ctx);
      const order = good
        ? [
            1,
            continuity(s, info, ctx),
            s.kind === 'direct' ? 1 : 0,
            info.cached ? 1 : 0,
            // A torrent hardly anyone shares takes ages to start and stalls: no picture
            // quality makes up for it.
            s.kind === 'torrent' && info.seeders !== null && info.seeders < 5 ? 0 : 1,
            // Popularity never costs picture quality (unnamed counts as 720p). Full HD and
            // 4K count the same: past 1080p what people use matters more.
            Math.min(info.res || 720, 1080),
            // Its own subtitles in the viewer's language, in sync, before popularity.
            fitOf(s, wantedSubs, ctx, fits),
            info.seeders ?? -1,
            score,
          ]
        : [0, score];
      const plainScore = score - audioScore(s, info, ctx);
      return { stream: { ...s, info, score, plainScore }, order: [heard ? 1 : 0, ...order] };
    })
    .sort((a, b) => {
      for (let i = 0; i < Math.max(a.order.length, b.order.length); i++) {
        const d = (b.order[i] ?? 0) - (a.order[i] ?? 0);
        if (d) return d;
      }
      return 0;
    })
    .map((x) => x.stream);
}

export const isPlayable = (s: RankedStream) => s.score > EXCLUDED;

/** The sources to open for audio in `lang`, best first. The same order whatever is playing. */
export const audioCandidates = (
  ranked: RankedStream[],
  lang: string,
  original?: string | null,
): RankedStream[] =>
  sourcesSpeaking(
    ranked.filter(isPlayable).sort((a, b) => b.plainScore - a.plainScore),
    lang,
    original,
  );

/** Good enough to open without being asked to: not a cam, and with people to get it from. */
export const dependable = (s: RankedStream) =>
  !s.info.lowQualitySource &&
  !isUncachedDebrid(s, s.info) &&
  (s.info.cached || s.info.seeders === null || s.info.seeders >= 3);

/** Short human label: "1080p · H.264 · 2.1 GB". */
export function streamLabel(info: StreamInfo): string {
  return [
    info.res ? (info.res === 2160 ? '4K' : `${info.res}p`) : null,
    info.hevc ? 'HEVC' : info.h264 ? 'H.264' : info.av1 ? 'AV1' : null,
    info.hdr ? 'HDR' : null,
    info.sizeGB ? `${info.sizeGB.toFixed(1)} GB` : null,
    info.seeders !== null ? `👤 ${info.seeders}` : null,
    info.cached ? '⚡' : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** How far below the best a stream may score and still be raced against it. */
const RACE_MARGIN = 150;

/**
 * Streams worth starting at the same time as `best` so the fastest one wins: same
 * kind, same picture quality, close in score. Torrents are raced on the streaming
 * server; direct links are probed so a dead server is skipped at once. Uncached
 * debrid links are never probed (that would queue downloads on the account).
 */
export function raceGroup(
  ranked: RankedStream[],
  best: RankedStream,
  skip: ReadonlySet<string> = new Set(),
  max = 3,
): RankedStream[] {
  const group = [best];
  for (const s of ranked) {
    if (group.length >= max) break;
    if (s.href === best.href || skip.has(s.href) || !isPlayable(s)) continue;
    if (s.kind !== best.kind || s.score < best.score - RACE_MARGIN) continue;
    if (best.info.res && s.info.res && s.info.res !== best.info.res) continue;
    if (s.kind === 'torrent' && (!s.torrent || s.torrent.infoHash === best.torrent?.infoHash))
      continue;
    // Each debrid link asked for makes the service add a torrent to the account (and take a
    // slot), so one is tried at a time, never several.
    if (isDebridLink(s)) continue;
    group.push(s);
  }
  return group;
}

/**
 * Another source to try when the one playing is slow, without giving up picture quality:
 * same resolution or better, and likely to be quicker (a debrid file the service already
 * has, or a torrent shared by at least twice as many people).
 */
export function fasterAlternative(
  ranked: RankedStream[],
  current: RankedStream,
  skip: ReadonlySet<string>,
): RankedStream | null {
  return (
    ranked.find(
      (s) =>
        s.href !== current.href &&
        !skip.has(s.href) &&
        isPlayable(s) &&
        s.info.res >= current.info.res &&
        (s.kind === 'torrent'
          ? current.kind === 'torrent' &&
            (s.info.seeders ?? 0) >= Math.max(5, 2 * (current.info.seeders ?? 0))
          : !isDebridLink(s) || s.info.cached),
    ) ?? null
  );
}
