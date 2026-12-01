import { describe, expect, it } from 'vitest';
import {
  pageImage,
  contentBlocks,
  decodeEntities,
  parseFeed,
  readerBlocks,
  stripHtml,
} from '../api/_lib/rss';

const RSS = `<?xml version="1.0"?><rss xmlns:media="http://search.yahoo.com/mrss/" xmlns:content="x"><channel>
<item>
  <title>John Wayne&#8217;s Name &amp; More</title>
  <link>https://a.example/one</link>
  <pubDate>Tue, 01 Dec 2026 21:29:42 +0000</pubDate>
  <description><![CDATA[A <b>short</b> story [&#8230;]]]></description>
  <media:content url="https://img.example/one.jpg" medium="image"/>
</item>
<item>
  <title><![CDATA[Older story]]></title>
  <link>https://a.example/two</link>
  <pubDate>Mon, 30 Nov 2026 10:00:00 +0000</pubDate>
  <content:encoded><![CDATA[<p><img src="https://img.example/two.png"> Body text here.</p>]]></content:encoded>
</item>
<item><title>No date</title><link>https://a.example/three</link></item>
</channel></rss>`;

describe('parseFeed', () => {
  it('reads titles, links, dates, summaries and images, newest first', () => {
    const items = parseFeed(RSS);
    expect(items.map((i) => i.url)).toEqual(['https://a.example/one', 'https://a.example/two']);
    expect(items[0]!.title).toBe('John Wayne’s Name & More');
    expect(items[0]!.summary).toBe('A short story');
    expect(items[0]!.image).toBe('https://img.example/one.jpg');
    expect(items[1]!.image).toBe('https://img.example/two.png');
    expect(items[1]!.summary).toBe('Body text here.');
    expect(items[0]!.publishedAt).toBe('2026-12-01T21:29:42.000Z');
  });

  it('reads Atom entries', () => {
    const atom = `<feed><entry><title>Hi</title><link href="https://b.example/x"/><updated>2026-12-01T10:00:00Z</updated><summary>Sum</summary></entry></feed>`;
    expect(parseFeed(atom)).toMatchObject([
      { title: 'Hi', url: 'https://b.example/x', summary: 'Sum' },
    ]);
  });

  it('drops non-http links and images', () => {
    const xml = `<rss><channel><item><title>T</title><link>javascript:alert(1)</link><pubDate>Tue, 01 Dec 2026 21:29:42 +0000</pubDate></item></channel></rss>`;
    expect(parseFeed(xml)).toEqual([]);
  });
});

describe('contentBlocks', () => {
  it('turns an article into text, headings, quotes, list items and pictures', () => {
    const html = `<p>One <b>bold</b> claim.</p><h2>Cast</h2><ul><li>Anna</li></ul><blockquote>Quote</blockquote>
      <img src="https://i.example/a.jpg" alt="A"><img src="https://i.example/a.jpg"><img src="https://i.example/px.gif" width="1">
      <p>The post Foo appeared first on Bar.</p><p>Last.</p>`;
    expect(contentBlocks(html)).toEqual([
      { type: 'p', text: 'One bold claim.' },
      { type: 'h', text: 'Cast' },
      { type: 'li', text: 'Anna' },
      { type: 'quote', text: 'Quote' },
      { type: 'img', url: 'https://i.example/a.jpg', alt: 'A' },
      { type: 'p', text: 'Last.' },
    ]);
  });

  it('is part of the parsed item, with the author', () => {
    const xml = `<rss xmlns:dc="d" xmlns:content="c"><channel><item><title>T</title><link>https://a.example/x</link>
      <pubDate>Tue, 01 Dec 2026 21:29:42 +0000</pubDate><dc:creator><![CDATA[Jane Doe]]></dc:creator>
      <content:encoded><![CDATA[<p>Hello world.</p>]]></content:encoded></item></channel></rss>`;
    const [item] = parseFeed(xml);
    expect(item!.author).toBe('Jane Doe');
    expect(item!.content).toEqual([{ type: 'p', text: 'Hello world.' }]);
  });
});

describe('readerBlocks', () => {
  it('keeps the article and drops menus, share buttons and ads', () => {
    const page = `<html><body><nav><ul><li>Movies</li></ul></nav>
      <article><p>Share on Facebook</p><h1>Big news today</h1>
      <p>The studio said on Tuesday that the long awaited sequel will arrive next summer, with the original cast.</p>
      <p>Disable Your Adblocker. We use ads to keep our content free for everybody who reads it here.</p>
      <h2>What we know</h2>
      <p>Filming wrapped in October after several months on location, and the first trailer is due before the holidays.</p>
      <h2>Menu</h2></article><footer><p>All rights reserved by the publisher of this very long footer text here.</p></footer></body></html>`;
    expect(readerBlocks(page).map((b) => ('text' in b ? b.text.slice(0, 20) : 'img'))).toEqual([
      'The studio said on T',
      'What we know',
      'Filming wrapped in O',
    ]);
  });
});

describe('readerBlocks, the same whichever site', () => {
  const page = `<article>
    <img src="https://i.example/avatar.jpg?w=300&h=300&crop=1" alt="Author">
    <h1>Big News: The Sequel Is Coming</h1>
    <img src="https://i.example/hero.jpg?w=1000&h=600" alt="Hero">
    <p>The studio said on Tuesday that the long awaited <a href="/x">sequel</a> , will arrive next summer, with the original cast.</p>
    <h2>What we know</h2>
    <p>Filming wrapped in October after several months on location, and the first trailer is due before the holidays.</p>
    <img src="https://i.example/set.jpg?w=1200" alt="On set">
    <p>Episodes 1-3 Episode 4 Episode 5 Episode 6 Episode 7 and a lot more words here to pass the length filter.</p>
    <ul><li>Another story about something else entirely that we recommend to you today</li></ul>
    <img src="https://i.example/more.jpg?resize=232,175" alt="More"></article>`;

  it('drops the title, the main picture, avatars, nav text and trailing related items', () => {
    const out = readerBlocks(page, {
      title: 'Big News: The Sequel Is Coming',
      image: 'https://i.example/hero.jpg?w=2000',
    });
    expect(out.map((b) => b.type)).toEqual(['p', 'h', 'p']);
  });

  it('closes up spaces left where links and emphasis were', () => {
    const [p] = readerBlocks(page);
    expect(p).toMatchObject({ text: expect.stringContaining('sequel, will arrive') });
  });
});

describe('pageImage', () => {
  it('reads the sharing picture whatever the attribute order', () => {
    expect(
      pageImage(
        '<head><meta property="og:image" content="https://i.example/a.jpg?x=1&amp;y=2"></head>',
      ),
    ).toBe('https://i.example/a.jpg?x=1&y=2');
    expect(pageImage('<meta content="https://i.example/b.png" name="twitter:image">')).toBe(
      'https://i.example/b.png',
    );
    expect(pageImage('<meta property="og:image" content="javascript:x">')).toBeNull();
  });
});

describe('text helpers', () => {
  it('decodes entities and strips tags', () => {
    expect(decodeEntities('&#x41;&amp;&#66;&nbsp;&unknown;')).toBe('A&B &unknown;');
    expect(stripHtml('<p>Hi <i>there</i></p><script>x()</script>')).toBe('Hi there');
  });
});
