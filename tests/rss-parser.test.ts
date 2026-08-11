import { describe, it, expect } from 'vitest';
import { parseFeed, isFeedContent } from '../src/core/rss-parser.js';

const RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
  <title>Test Blog</title>
  <description>Aciklama</description>
  <link>https://test.com</link>
  <item>
    <guid>post-1</guid>
    <title>Ilk Yazi</title>
    <link>https://test.com/post/1</link>
    <author>yazar@test.com</author>
    <pubDate>Mon, 10 Aug 2026 10:00:00 +0000</pubDate>
    <description><![CDATA[<p>Ozet metni</p>]]></description>
  </item>
</channel></rss>`;

const ATOM = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Atom Blog</title>
  <link href="https://atom.com"/>
  <entry>
    <id>urn:uuid:123</id>
    <title>Atom Yazi</title>
    <link href="https://atom.com/entry/1"/>
    <author><name>Ahmet</name></author>
    <updated>2026-08-10T10:00:00Z</updated>
    <summary>Atom ozeti</summary>
  </entry>
</feed>`;

const JSON_FEED = JSON.stringify({
  version: 'https://jsonfeed.org/version/1.1',
  title: 'JSON Blog',
  home_page_url: 'https://json.com',
  items: [
    { id: 'j1', url: 'https://json.com/1', title: 'JSON Yazi', date_published: '2026-08-10T10:00:00Z', summary: 'JSON ozeti' }
  ]
});

const RSS_CDATA = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
  <title><![CDATA[BBC News]]></title>
  <description><![CDATA[Aciklama]]></description>
  <link>https://www.bbc.com/news</link>
  <item>
    <guid>c1</guid>
    <title><![CDATA[Haber Basligi]]></title>
    <link>https://www.bbc.com/news/1</link>
    <pubDate>Mon, 10 Aug 2026 10:00:00 +0000</pubDate>
    <description><![CDATA[<p>Ozet metni burada.</p>]]></description>
  </item>
</channel></rss>`;

describe('parseFeed', () => {
  it('parses RSS 2.0', () => {
    const result = parseFeed(RSS);
    expect(result.feed.title).toBe('Test Blog');
    expect(result.articles).toHaveLength(1);
    const a = result.articles[0];
    expect(a.title).toBe('Ilk Yazi');
    expect(a.link).toBe('https://test.com/post/1');
    expect(a.publishedAt).toBeGreaterThan(0);
    expect(a.summary).toContain('Ozet metni');
  });

  it('parses Atom', () => {
    const result = parseFeed(ATOM);
    expect(result.feed.title).toBe('Atom Blog');
    expect(result.articles[0].title).toBe('Atom Yazi');
    expect(result.articles[0].author).toBe('Ahmet');
  });

  it('parses JSON Feed', () => {
    const result = parseFeed(JSON_FEED);
    expect(result.feed.title).toBe('JSON Blog');
    expect(result.articles[0].title).toBe('JSON Yazi');
  });

  it('cleans titles and summaries wrapped in CDATA', () => {
    const result = parseFeed(RSS_CDATA);
    expect(result.feed.title).toBe('BBC News');
    expect(result.feed.title).not.toContain('CDATA');
    expect(result.articles[0].title).toBe('Haber Basligi');
    expect(result.articles[0].summary).toContain('Ozet metni');
    expect(result.articles[0].summary).not.toContain('CDATA');
  });

  it('rejects invalid content', () => {
    expect(isFeedContent('<html><body>sayfa</body></html>')).toBe(false);
    expect(isFeedContent('{ "foo": 1 }')).toBe(false);
    expect(isFeedContent(RSS)).toBe(true);
  });
});