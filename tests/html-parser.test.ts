import { describe, it, expect, beforeAll } from 'vitest';
import { JSDOM } from 'jsdom';
import { extractList, extractGhostConfig, slugFromUrl } from '../src/core/html-parser.js';

beforeAll(() => {
  const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
  (globalThis as any).DOMParser = dom.window.DOMParser;
});

const LINK_PAGE = `<!DOCTYPE html><html><head>
  <title>Haberler</title>
  <meta property="og:site_name" content="Haber Sitesi">
  <link rel="canonical" href="https://haber.com/">
</head><body>
  <nav><a href="/menu">Menü bağlantısı burada duruyor</a></nav>
  <main>
    <a href="https://haber.com/1">Birinci haber başlığı burada yazıyor</a>
    <a href="https://haber.com/2">İkinci haber başlığı burada yazıyor</a>
    <a href="https://haber.com/3">Üçüncü haber başlığı burada yazıyor</a>
  </main>
</body></html>`;

const BLOCK_PAGE = `<!DOCTYPE html><html><head><title>Canlı Piyasa</title></head><body>
  <section class="ed-live-wrap">
    <article class="ed-item"><time>23:41</time><div class="ed-lead">Brent petrol fonu yükseldi</div><ul class="ed-bullets"><li>Altın ETF %1,02</li></ul></article>
    <article class="ed-item"><time>22:41</time><div class="ed-lead">Gümüş güne yükselişle başladı</div><ul class="ed-bullets"><li>66,05 dolar</li></ul></article>
    <article class="ed-item"><time>21:41</time><div class="ed-lead">WTI yükseldi</div><ul class="ed-bullets"><li>82,13 dolar</li></ul></article>
    <article class="ed-item"><time>20:41</time><div class="ed-lead">Brent yükseldi</div><ul class="ed-bullets"><li>87,32 dolar</li></ul></article>
  </section>
</body></html>`;

describe('extractList', () => {
  it('converts a link list into articles', () => {
    const result = extractList(LINK_PAGE, 'https://haber.com/');
    expect(result.feed.title).toBe('Haber Sitesi');
    expect(result.feed.siteUrl).toBe('https://haber.com/');
    expect(result.articles).toHaveLength(3);
    expect(result.articles[0].link).toBe('https://haber.com/1');
    expect(result.articles[0].title.length).toBeGreaterThan(10);
  });

  it('skips links inside nav', () => {
    const result = extractList(LINK_PAGE, 'https://haber.com/');
    expect(result.articles.some((a) => a.title.includes('Menü'))).toBe(false);
  });

  it('converts a block list into link-less articles (fills fullContent)', () => {
    const result = extractList(BLOCK_PAGE, 'https://www.emtiadefteri.com/canli-piyasa/');
    expect(result.articles.length).toBeGreaterThanOrEqual(3);
    const first = result.articles[0];
    expect(first.link).toBe('');
    expect(first.title).toContain('Brent petrol');
    expect(first.summary).toContain('Altın ETF');
  });

  it('returns an empty list when no content can be extracted', () => {
    const result = extractList('<html><body><p>tek paragraf</p></body></html>', 'https://x.com');
    expect(result.articles).toEqual([]);
  });
});

describe('extractList - service worker (no DOMParser)', () => {
  beforeAll(() => {
    delete (globalThis as any).DOMParser;
  });

  it('extracts a link list without DOMParser (MV3 SW environment)', () => {
    const result = extractList(LINK_PAGE, 'https://haber.com/');
    expect(result.feed.title).toBe('Haber Sitesi');
    expect(result.feed.siteUrl).toBe('https://haber.com/');
    expect(result.articles).toHaveLength(3);
    expect(result.articles[0].link).toBe('https://haber.com/1');
  });

  it('converts a block list to articles without DOMParser', () => {
    const result = extractList(BLOCK_PAGE, 'https://www.emtiadefteri.com/canli-piyasa/');
    expect(result.articles.length).toBeGreaterThanOrEqual(3);
    const first = result.articles[0];
    expect(first.link).toBe('');
    expect(first.title).toContain('Brent petrol');
    expect(first.summary).toContain('Altın ETF');
  });

  it('ghost config works without DOMParser', () => {
    const html = `<script data-api="https://a.ghost.io/ghost/api/content/" data-key="K123"></script>`;
    expect(extractGhostConfig(html)).toEqual({ apiUrl: 'https://a.ghost.io/ghost/api/content/', key: 'K123' });
  });
});

describe('extractGhostConfig', () => {
  it('extracts the data-api and data-key attributes', () => {
    const html = `<script data-api="https://a.ghost.io/ghost/api/content/" data-key="K123"></script>`;
    expect(extractGhostConfig(html)).toEqual({ apiUrl: 'https://a.ghost.io/ghost/api/content/', key: 'K123' });
  });

  it('returns null when absent', () => {
    expect(extractGhostConfig('<html></html>')).toBeNull();
  });
});

describe('slugFromUrl', () => {
  it('extracts the slug from the canonical path', () => {
    expect(slugFromUrl('https://www.emtiadefteri.com/canli-piyasa/')).toBe('canli-piyasa');
  });
});
