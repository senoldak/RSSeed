import { describe, it, expect, beforeAll } from 'vitest';
import { JSDOM } from 'jsdom';
import { parseOpml, buildOpml } from '../src/sidepanel/opml.js';

beforeAll(() => {
  const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
  (globalThis as any).DOMParser = dom.window.DOMParser;
});

const OPML = `<?xml version="1.0" encoding="UTF-8"?>
<opml version="2.0"><body>
  <outline text="A" title="A" type="rss" xmlUrl="https://a.com/feed"/>
  <outline text="B" title="B" type="rss" xmlUrl="https://b.com/rss"/>
</body></opml>`;

describe('opml', () => {
  it('extracts feed URLs with parseOpml', () => {
    const feeds = parseOpml(OPML);
    expect(feeds).toHaveLength(2);
    expect(feeds[0].url).toBe('https://a.com/feed');
    expect(feeds[0].title).toBe('A');
  });

  it('reproduces feeds with buildOpml', () => {
    const doc = new DOMParser().parseFromString(
      buildOpml([{ id: 1, url: 'https://x.com/feed', title: 'X & Co', description: '', siteUrl: '', iconUrl: '', lastFetchedAt: 0, lastError: null, refreshIntervalMin: 15 }]),
      'text/xml'
    );
    const outline = doc.querySelector('outline');
    expect(outline?.getAttribute('xmlUrl')).toBe('https://x.com/feed');
    expect(outline?.getAttribute('title')).toBe('X & Co');
  });
});