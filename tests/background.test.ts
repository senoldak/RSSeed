import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';

function makeEvent() {
  return { addListener: vi.fn() };
}

function makeChrome(overrides: Record<string, unknown> = {}) {
  const base: Record<string, unknown> = {
    runtime: { onInstalled: makeEvent(), onMessage: makeEvent() },
    alarms: { onAlarm: makeEvent(), create: vi.fn(async () => {}), clear: vi.fn(async () => {}) },
    notifications: { onClicked: makeEvent(), create: vi.fn(async () => {}), clear: vi.fn(async () => {}) },
    action: { onClicked: makeEvent(), setBadgeText: vi.fn(async () => {}), setBadgeBackgroundColor: vi.fn(async () => {}) },
    commands: { onCommand: makeEvent() },
    sidePanel: { open: vi.fn(async () => {}), setPanelBehavior: vi.fn(async () => {}) },
    tabs: { query: vi.fn(async () => []) },
    scripting: { executeScript: vi.fn(async () => []) },
    storage: { local: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) } }
  };
  return { ...base, ...overrides };
}

describe('detectFeeds', () => {
  let detectFeeds: () => Promise<Array<{ title: string; url: string }>>;

  beforeEach(async () => {
    vi.stubGlobal('chrome', makeChrome());
    (globalThis as any).indexedDB = new IDBFactory() as unknown as IDBFactory;
    const mod = await import('../src/background.js');
    for (let i = 0; i < 5; i++) {
      await new Promise((r) => setTimeout(r, 0));
    }
    detectFeeds = mod.detectFeeds;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete (globalThis as any).indexedDB;
  });

  it('returns alternate RSS and the page itself together, RSS first', async () => {
    vi.stubGlobal('chrome', makeChrome({
      tabs: { query: vi.fn(async () => [{ id: 1, url: 'https://www.emtiadefteri.com/canli-piyasa/', title: 'Canlı Piyasa' }]) },
      scripting: { executeScript: vi.fn(async () => [{ result: [{ title: 'Emtia Defteri', url: '/newsletters/rss/' }] }]) }
    }));
    const result = await detectFeeds();
    expect(result).toEqual([
      { title: 'Emtia Defteri', url: 'https://www.emtiadefteri.com/newsletters/rss/' },
      { title: 'Canlı Piyasa', url: 'https://www.emtiadefteri.com/canli-piyasa/' }
    ]);
  });

  it('returns only the page when there is no alternate RSS', async () => {
    vi.stubGlobal('chrome', makeChrome({
      tabs: { query: vi.fn(async () => [{ id: 1, url: 'https://ornek.com/sayfa/', title: 'Ornek' }]) },
      scripting: { executeScript: vi.fn(async () => [{ result: [] }]) }
    }));
    const result = await detectFeeds();
    expect(result).toEqual([{ title: 'Ornek', url: 'https://ornek.com/sayfa/' }]);
  });

  it('deduplicates an alternate RSS matching the page URL', async () => {
    vi.stubGlobal('chrome', makeChrome({
      tabs: { query: vi.fn(async () => [{ id: 1, url: 'https://ornek.com/sayfa/', title: 'Ornek' }]) },
      scripting: { executeScript: vi.fn(async () => [{ result: [{ title: 'Ornek', url: '/sayfa/' }] }]) }
    }));
    const result = await detectFeeds();
    expect(result).toEqual([{ title: 'Ornek', url: 'https://ornek.com/sayfa/' }]);
  });

  it('skips non-http page URL candidates and still returns alternate RSS', async () => {
    vi.stubGlobal('chrome', makeChrome({
      tabs: { query: vi.fn(async () => [{ id: 1, url: 'chrome://extensions', title: 'Ext' }]) },
      scripting: { executeScript: vi.fn(async () => [{ result: [{ title: 'Feed', url: 'https://ornek.com/feed.xml' }] }]) }
    }));
    const result = await detectFeeds();
    expect(result).toEqual([{ title: 'Feed', url: 'https://ornek.com/feed.xml' }]);
  });
});
