import { describe, it, expect, beforeAll } from 'vitest';
import { JSDOM } from 'jsdom';
import { extractFullContent } from '../src/core/full-content.js';

beforeAll(() => {
  const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
  (globalThis as any).DOMParser = dom.window.DOMParser;
});

const ARTICLE_HTML = `<!DOCTYPE html><html><head><title>Makale</title></head><body>
  <nav>Menü bağlantıları ve reklamlar</nav>
  <div class="ad">Reklam içeriği</div>
  <article><h1>Gerçek Başlık</h1><p>Birinci paragraf metni burada.</p><p>İkinci paragraf metni de burada.</p></article>
  <footer>Footer içeriği</footer>
</body></html>`;

describe('extractFullContent', () => {
  it('extracts the article body', () => {
    const content = extractFullContent(ARTICLE_HTML, 'https://kaynak.com/post');
    expect(content).toBeTruthy();
    expect(content).toContain('Birinci paragraf metni');
    expect(content).toContain('İkinci paragraf metni');
  });

  it('skips noise like nav and ads', () => {
    const content = extractFullContent(ARTICLE_HTML, 'https://kaynak.com/post')!;
    expect(content.toLowerCase()).not.toContain('menü bağlantıları');
  });

  it('returns null when no content can be extracted', () => {
    const content = extractFullContent('<html><body></body></html>', 'https://x.com');
    expect(content).toBeNull();
  });
});