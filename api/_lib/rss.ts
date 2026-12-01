/** Minimal RSS / Atom reading for the news feed: no dependencies, tolerant of messy feeds. */

/** The body of an article, simplified: text, headings, quotes, list items and pictures. */
export type Block =
  { type: 'p' | 'h' | 'quote' | 'li'; text: string } | { type: 'img'; url: string; alt: string };

export type FeedItem = {
  title: string;
  summary: string;
  url: string;
  image: string | null;
  publishedAt: string;
  author: string | null;
  /** Empty when the feed only carries a summary. */
  content: Block[];
};

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  hellip: '…',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const n = e[1]!.toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

const unCdata = (s: string) => s.replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1');

/** Inner text of the first `<tag>`; `tag` may carry a namespace (`content:encoded`). */
function tagText(block: string, tag: string): string | null {
  const m = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i').exec(block);
  return m ? unCdata(m[1]!) : null;
}

function attr(block: string, tag: string, name: string): string | null {
  const m = new RegExp(`<${tag}\\s[^>]*?${name}\\s*=\\s*["']([^"']+)["']`, 'i').exec(block);
  return m ? decodeEntities(m[1]!) : null;
}

const INLINE =
  /<\/?(a|b|i|em|strong|span|u|mark|small|sup|sub|cite|abbr|font|time|code)(\s[^>]*)?>/gi;

export function stripHtml(html: string): string {
  return decodeEntities(
    html
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
      .replace(INLINE, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' '),
  )
    .replace(/\s+([,.;:!?)\]’”])/g, '$1')
    .replace(/([([‘“])\s+/g, '$1')
    .trim();
}

const httpUrl = (u: string | null | undefined): string | null => {
  if (!u) return null;
  try {
    const url = new URL(decodeEntities(u.trim()));
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
};

function imageOf(block: string, html: string): string | null {
  const enclosure = /<enclosure\s[^>]*>/i.exec(block)?.[0];
  const candidates = [
    attr(block, 'media:content', 'url'),
    attr(block, 'media:thumbnail', 'url'),
    enclosure && /type=["']image/i.test(enclosure) ? attr(enclosure, 'enclosure', 'url') : null,
    /<img\s[^>]*?src\s*=\s*["']([^"']+)["']/i.exec(html)?.[1],
  ];
  for (const c of candidates) {
    const url = httpUrl(c);
    if (url) return url;
  }
  return null;
}

const BOILERPLATE =
  /^(the post .* appeared first on|read more:|related:|sign up for|subscribe to|click here|advertisement|more from|follow us|source:)/i;

/** The article's HTML as simple blocks (what a reader needs, none of the page's styling). */
export function contentBlocks(html: string, max = 70): Block[] {
  const blocks: Block[] = [];
  const seenImg = new Set<string>();
  const re = /<(h[1-6]|p|li|blockquote)(?:\s[^>]*)?>([\s\S]*?)<\/\1>|<img\s[^>]*>/gi;
  let total = 0;
  for (const m of html.matchAll(re)) {
    if (blocks.length >= max || total > 14_000) break;
    if (!m[1]) {
      const tag = m[0];
      const src = httpUrl(
        /\sdata-src\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1] ??
          /\ssrc\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1],
      );
      const w = Number(/\swidth\s*=\s*["']?(\d+)/i.exec(tag)?.[1] ?? 999);
      if (src && w > 100 && !seenImg.has(src)) {
        seenImg.add(src);
        blocks.push({
          type: 'img',
          url: src,
          alt: stripHtml(decodeEntities(/\salt\s*=\s*["']([^"']*)["']/i.exec(tag)?.[1] ?? '')),
        });
      }
      continue;
    }
    const text = stripHtml(m[2]!);
    if (text.length < 2 || BOILERPLATE.test(text)) continue;
    const tag = m[1]!.toLowerCase();
    blocks.push({
      type: tag === 'p' ? 'p' : tag === 'li' ? 'li' : tag === 'blockquote' ? 'quote' : 'h',
      text,
    });
    total += text.length;
  }
  return blocks;
}

/** Items of an RSS (`<item>`) or Atom (`<entry>`) feed, newest first. */
export function parseFeed(xml: string): FeedItem[] {
  const blocks = xml.match(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi) ?? [];
  const items: FeedItem[] = [];
  for (const block of blocks) {
    const title = stripHtml(tagText(block, 'title') ?? '');
    const link =
      httpUrl(tagText(block, 'link')?.trim()) ??
      httpUrl(attr(block, 'link', 'href')) ??
      httpUrl(tagText(block, 'guid')?.trim());
    const date = new Date(
      (tagText(block, 'pubDate') ??
        tagText(block, 'published') ??
        tagText(block, 'updated') ??
        tagText(block, 'dc:date') ??
        '')!.trim(),
    );
    if (!title || !link || Number.isNaN(date.getTime())) continue;
    const full = tagText(block, 'content:encoded');
    const html = full ?? tagText(block, 'description') ?? tagText(block, 'summary') ?? '';
    const summary = stripHtml(tagText(block, 'description') ?? tagText(block, 'summary') ?? html)
      .replace(/\s*(\[…\]|\[&hellip;\]|The post .* appeared first on .*)$/i, '')
      .slice(0, 260);
    items.push({
      title,
      summary,
      url: link,
      image: imageOf(block, decodeEntities(html) + html),
      publishedAt: date.toISOString(),
      author: stripHtml(tagText(block, 'dc:creator') ?? tagText(block, 'author') ?? '') || null,
      content: full ? contentBlocks(full) : [],
    });
  }
  return items.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

const NOISE_TAGS =
  /<(script|style|nav|header|footer|aside|form|noscript|svg|iframe|button|figcaption)\b[\s\S]*?<\/\1>/gi;
const NOISE_TEXT =
  /(disable your adblocker|share on (facebook|x|twitter)|sign up for|subscribe|newsletter|all rights reserved|advertisement|click here|follow us|read more|related:|getty images|\(c\)|©|cookie|privacy policy|skip to|how would you rate|community score|^back to |^episodes? \d|^photo:|^image:|^credit:)/i;

/** Without the query: the same picture comes in many sizes. */
const imageKey = (url: string) => url.split('?')[0]!.replace(/-\d+x\d+(?=\.\w+$)/, '');

/** True for avatars, thumbnails and icons: pictures too small to belong in an article. */
function tinyImage(url: string): boolean {
  const q = url.split('?')[1] ?? '';
  const sizes = [...q.matchAll(/(?:^|&)(?:w|width|h|height)=(\d+)/g)].map((m) => Number(m[1]));
  const resize = /(?:^|&)resize=(\d+),(\d+)/.exec(q);
  if (resize) sizes.push(Number(resize[1]), Number(resize[2]));
  return sizes.some((n) => n < 400) && !sizes.some((n) => n >= 600);
}

const words = (t: string) =>
  t
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/**
 * The text of an article page, the way a reader view shows it, the same whichever site it
 * came from. Pages are full of menus, share buttons, ads and "more stories", so only
 * paragraphs of real sentences are kept, with the headings and pictures between them; what
 * the page header already shows (the title, the main picture) is not repeated.
 */
export function readerBlocks(
  html: string,
  opts: { title?: string; image?: string | null } = {},
): Block[] {
  const cleaned = html.replace(NOISE_TAGS, ' ').replace(/<!--[\s\S]*?-->/g, '');
  const region =
    /<article[\s>][\s\S]*<\/article>/i.exec(cleaned)?.[0] ??
    /<main[\s>][\s\S]*<\/main>/i.exec(cleaned)?.[0] ??
    cleaned;
  const title = words(opts.title ?? '');
  const hero = opts.image ? imageKey(opts.image) : null;
  const kept: Block[] = [];
  for (const b of contentBlocks(region, 400)) {
    if (b.type === 'img') {
      if (!tinyImage(b.url) && imageKey(b.url) !== hero) kept.push(b);
    } else if (b.type === 'h') {
      const w = words(b.text);
      const isTitle = title && (w === title || title.includes(w) || w.includes(title));
      if (b.text.length >= 4 && b.text.length <= 140 && !isTitle && !NOISE_TEXT.test(b.text))
        kept.push(b);
    } else if (b.text.length >= (b.type === 'li' ? 40 : 60) && !NOISE_TEXT.test(b.text)) {
      kept.push(b);
    }
  }
  // The article starts at its first paragraph (what is before is bylines and avatars) and
  // ends at its last one (after it come "related stories" lists and galleries).
  const first = kept.findIndex((b) => b.type === 'p');
  let last = kept.length - 1;
  while (last >= 0 && kept[last]!.type !== 'p' && kept[last]!.type !== 'quote') last--;
  const body = first < 0 ? [] : kept.slice(first, last + 1);
  // A heading must have text under it; repeats go.
  const seen = new Set<string>();
  const out = body
    .filter((b, i) => b.type !== 'h' || body[i + 1]?.type === 'p')
    .filter((b) => {
      const k = b.type === 'img' ? imageKey(b.url) : b.text;
      return !seen.has(k) && seen.add(k);
    });
  let chars = 0;
  const capped: Block[] = [];
  for (const b of out) {
    chars += 'text' in b ? b.text.length : 0;
    if (chars > 16_000 || capped.length >= 80) break;
    capped.push(b);
  }
  return capped;
}

/** The picture a page names for sharing (`og:image` / `twitter:image`). */
export function pageImage(html: string): string | null {
  const head = html.slice(0, 800_000); // some sites put thousands of lines of scripts first
  for (const key of ['og:image:secure_url', 'og:image', 'twitter:image', 'twitter:image:src']) {
    const re = new RegExp(`<meta\\s[^>]*?(?:property|name)\\s*=\\s*["']${key}["'][^>]*?>`, 'i');
    const tag = re.exec(head)?.[0];
    const url = tag && /\scontent\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1];
    const ok = httpUrl(url);
    if (ok) return ok;
  }
  return null;
}
