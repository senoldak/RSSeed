import { describe, it, expect, beforeAll } from 'vitest';
import { JSDOM } from 'jsdom';
import { renderReader } from '../src/sidepanel/reader-view.js';

beforeAll(() => {
  const dom = new JSDOM('<!DOCTYPE html><html><body><article id="reader"></article></body></html>', { url: 'https://rsseed.local' });
  (globalThis as any).document = dom.window.document;
  (globalThis as any).window = dom.window;
  (globalThis as any).DOMParser = dom.window.DOMParser;
  (globalThis as any).speechSynthesis = { speaking: false, cancel: () => {}, speak: () => {} };
  (globalThis as any).chrome = {
    tabs: { create: () => {} },
    runtime: { sendMessage: async () => ({ html: '<html><body></body></html>' }) }
  };
});

const article = {
  id: 'a1', feedId: 1, title: 'An untitled update', link: '', author: null,
  publishedAt: Date.now(), summary: 'Content', fullContent: null, contentType: 'summary',
  isRead: false, isFavorite: false, imageUrl: null
};

const settings = { refreshIntervalMin: 15, theme: 'light', font: 'sans', fontSize: 18, ttsRate: 1, notificationsEnabled: true, autoMarkRead: true };

describe('renderReader', () => {
  it('hides the Original link and open button when link is missing', async () => {
    await renderReader(article, settings);
    const html = (globalThis as any).document.querySelector('#reader').innerHTML;
    expect(html).not.toContain('Original');
    expect(html).not.toContain('open-original');
  });

  it('sanitizes malicious summary content', async () => {
    const malicious = { ...article, summary: '<b>safe</b><script>alert(1)</script>' };
    await renderReader(malicious, settings);
    const html = (globalThis as any).document.querySelector('#reader').innerHTML;
    expect(html).toContain('<b>safe</b>');
    expect(html).not.toContain('<script');
  });

  it('hides the Original link and open button for a malicious article.link scheme', async () => {
    const malicious = { ...article, link: 'javascript:alert(1)' };
    await renderReader(malicious, settings);
    const html = (globalThis as any).document.querySelector('#reader').innerHTML;
    expect(html).not.toContain('Original');
    expect(html).not.toContain('open-original');
    expect(html).not.toContain('javascript:');
  });

  it('shows the Original link for a safe article.link', async () => {
    const safe = { ...article, link: 'https://example.com/article' };
    await renderReader(safe, settings);
    const html = (globalThis as any).document.querySelector('#reader').innerHTML;
    expect(html).toContain('Original');
    expect(html).toContain('open-original');
    expect(html).toContain('href="https://example.com/article"');
  });
});
