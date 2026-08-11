import { describe, it, expect, afterEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { DEFAULT_SETTINGS } from '../src/shared/settings.js';

const FEEDS = [
  { id: 7, title: 'Trading Journal', lastError: null },
  { id: 9, title: 'Broken', lastError: 'x' }
];
const ARTICLES = [
  { id: 'a1', feedId: 7, title: 'Article 1', author: null, publishedAt: null, isRead: false, isFavorite: false },
  { id: 'a2', feedId: 9, title: 'Article 2', author: null, publishedAt: null, isRead: false, isFavorite: false }
];

const HTML = `<!DOCTYPE html><html><body>
  <header class="statusbar">
    <span class="brand">RSSeed</span>
    <span class="status-meta" id="status-meta"></span>
    <span class="clock" id="clock"></span>
  </header>
  <section class="cmd-row">
    <label class="prompt" for="search">search:</label>
    <input id="search" type="search" />
  </section>
  <section class="cmd-row">
    <label class="prompt" for="url-input">add:</label>
    <input id="url-input" type="text" />
    <button id="btn-add-page" class="btn">[Add]</button>
    <button id="btn-detect" class="btn">[Detect]</button>
  </section>
  <nav class="actions">
    <button id="btn-opml-in" class="btn">[OPML+]</button>
    <button id="btn-opml-out" class="btn">[OPML-]</button>
    <button id="btn-refresh" class="btn">[Refresh]</button>
    <button id="btn-settings" class="btn">[Settings]</button>
  </nav>
  <nav class="filters">
    <button data-filter="all" class="filter active">[All]</button>
    <button data-filter="unread" class="filter">[Unread]</button>
    <button data-filter="favorites" class="filter">[Favorites]</button>
  </nav>
  <main>
    <aside id="feed-list">
      <div class="feed-list-head" id="feed-list-head" role="button" tabindex="0">
        <span class="feed-head-toggle" id="feed-head-toggle">[v]</span>
        <span class="feed-head-label">sources</span>
      </div>
      <div id="feed-list-items"></div>
    </aside>
    <section id="article-list"></section>
    <article id="reader" class="hidden"></article>
  </main>
  <input id="opml-file" type="file" hidden />
  <div id="settings-modal" class="modal hidden">
    <div class="modal-card">
      <h2>Settings</h2>
      <label class="setting">Update interval
        <select id="set-interval"><option value="15">15 min</option></select>
      </label>
      <label class="setting"><input id="set-notif" type="checkbox" /></label>
      <label class="setting"><input id="set-autoread" type="checkbox" /></label>
      <div class="modal-actions"><button id="modal-close" class="btn">[Close]</button></div>
    </div>
  </div>
</body></html>`;

type Feed = { id: number; title: string; lastError: string | null };
type Message = { type: string; [key: string]: unknown };

async function flush(n = 8) {
  for (let i = 0; i < n; i++) {
    await new Promise((r) => setTimeout(r, 0));
  }
}

async function setupPanel(options: {
  feeds?: Feed[];
  settings?: Record<string, unknown>;
  onRemoveFeed?: (feedId: number) => void;
} = {}) {
  vi.resetModules();
  const dom = new JSDOM(HTML, { url: 'https://rsseed.local' });
  (globalThis as any).document = dom.window.document;
  (globalThis as any).window = dom.window;

  const feeds = [...(options.feeds ?? FEEDS)];
  const articles = ARTICLES.map((a) => ({ ...a }));
  const settings = { ...DEFAULT_SETTINGS, ...(options.settings ?? {}) };
  const messages: Message[] = [];
  const alertSpy = vi.fn();

  const sendMessage = vi.fn(async (message: Message) => {
    messages.push(message);
    switch (message.type) {
      case 'GET_SETTINGS':
        return { ...settings };
      case 'SET_SETTINGS':
        Object.assign(settings, message.partial);
        return { ...settings };
      case 'GET_FEEDS':
        return feeds.map((f) => ({ ...f }));
      case 'GET_ARTICLES': {
        const filters = (message.filters ?? {}) as { feedId?: number };
        return articles.filter((a) => filters.feedId == null || a.feedId === filters.feedId);
      }
      case 'REMOVE_FEED':
        options.onRemoveFeed?.(message.feedId as number);
        const idx = feeds.findIndex((f) => f.id === message.feedId);
        if (idx !== -1) feeds.splice(idx, 1);
        for (let i = articles.length - 1; i >= 0; i--) {
          if (articles[i].feedId === message.feedId) articles.splice(i, 1);
        }
        return undefined;
      default:
        return undefined;
    }
  });

  (globalThis as any).chrome = { runtime: { sendMessage } };
  (globalThis as any).alert = alertSpy;
  (globalThis as any).setInterval = vi.fn(() => 1);

  await import('../src/sidepanel/sidepanel.js');
  await flush();

  return {
    dom,
    get: (sel: string) => dom.window.document.querySelector(sel),
    messages,
    sendMessage,
    alertSpy,
    state: { feeds, articles, settings }
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('sidepanel toggle + delete', () => {
  it('renders the feed list into the #feed-list-items container', async () => {
    const h = await setupPanel();
    expect(h.get('#feed-list-items')?.querySelector('.feed-item')).not.toBeNull();
    const aside = h.get('#feed-list');
    expect(Array.from(aside?.children ?? []).some((c) => c.classList.contains('feed-item'))).toBe(false);
  });

  it('applies the expanded state on start (feedListCollapsed=false)', async () => {
    const h = await setupPanel();
    expect(h.get('#feed-list')?.classList.contains('collapsed')).toBe(false);
    expect(h.get('#feed-head-toggle')?.textContent).toBe('[v]');
  });

  it('applies the collapsed state on start (feedListCollapsed=true)', async () => {
    const h = await setupPanel({ settings: { feedListCollapsed: true } });
    expect(h.get('#feed-list')?.classList.contains('collapsed')).toBe(true);
    expect(h.get('#feed-head-toggle')?.textContent).toBe('[>]');
  });

  it('collapses/expands when the header toggle is clicked and persists the setting', async () => {
    const h = await setupPanel();
    const head = h.get('#feed-list-head') as HTMLElement;
    head.click();
    expect(h.get('#feed-list')?.classList.contains('collapsed')).toBe(true);
    expect(h.get('#feed-head-toggle')?.textContent).toBe('[>]');
    await flush();
    expect(h.state.settings.feedListCollapsed).toBe(true);
    expect(h.sendMessage).toHaveBeenCalledWith({ type: 'SET_SETTINGS', partial: { feedListCollapsed: true } });

    head.click();
    expect(h.get('#feed-list')?.classList.contains('collapsed')).toBe(false);
    expect(h.get('#feed-head-toggle')?.textContent).toBe('[v]');
    await flush();
    expect(h.state.settings.feedListCollapsed).toBe(false);
    expect(h.sendMessage).toHaveBeenCalledWith({ type: 'SET_SETTINGS', partial: { feedListCollapsed: false } });
  });

  it('keyboard Enter and Space collapse/expand work', async () => {
    const h = await setupPanel();
    const head = h.get('#feed-list-head') as HTMLElement;
    head.dispatchEvent(new h.dom.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(h.get('#feed-list')?.classList.contains('collapsed')).toBe(true);
    head.dispatchEvent(new h.dom.window.KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
    expect(h.get('#feed-list')?.classList.contains('collapsed')).toBe(false);
  });

  it('removes the right feed on [x] click and re-renders the list', async () => {
    const h = await setupPanel();
    const del = h.get('#feed-list-items')?.querySelector('.feed-item[data-feed-id="7"] .del') as HTMLElement;
    del.click();
    await flush();
    expect(h.sendMessage).toHaveBeenCalledWith({ type: 'REMOVE_FEED', feedId: 7 });
    const ids = Array.from(h.get('#feed-list-items')?.querySelectorAll('.feed-item') ?? [])
      .map((el) => el.getAttribute('data-feed-id'));
    expect(ids).toEqual(['9']);
  });

  it('clears the selection when the active feed is deleted and drops its articles', async () => {
    const h = await setupPanel();
    const item = h.get('#feed-list-items')?.querySelector('.feed-item[data-feed-id="7"]') as HTMLElement;
    item.click();
    await flush();
    expect(h.messages).toContainEqual({ type: 'GET_ARTICLES', filters: { feedId: 7 } });

    const del = h.get('#feed-list-items')?.querySelector('.feed-item[data-feed-id="7"] .del') as HTMLElement;
    del.click();
    await flush();
    expect(h.sendMessage).toHaveBeenCalledWith({ type: 'REMOVE_FEED', feedId: 7 });
    expect(h.get('#feed-list-items')?.querySelector('[data-feed-id="7"]')).toBeNull();
    expect(h.get('#feed-list-items')?.querySelector('[data-feed-id="9"]')).not.toBeNull();
    const removeIdx = h.messages.findIndex((m) => m.type === 'REMOVE_FEED');
    const after = h.messages.slice(removeIdx);
    expect(after.some((m) => m.type === 'GET_ARTICLES' && m.filters?.feedId != null)).toBe(false);
    expect(after.filter((m) => m.type === 'GET_ARTICLES').at(-1)).toEqual({ type: 'GET_ARTICLES', filters: {} });
  });

  it('shows an alert on delete failure and keeps the feed', async () => {
    const h = await setupPanel({
      onRemoveFeed: () => {
        throw new Error('delete failed');
      }
    });
    const del = h.get('#feed-list-items')?.querySelector('.feed-item[data-feed-id="9"] .del') as HTMLElement;
    del.click();
    await flush();
    expect(h.alertSpy).toHaveBeenCalledWith('delete failed');
    expect(h.get('#feed-list-items')?.querySelector('[data-feed-id="9"]')).not.toBeNull();
  });

  it('selects a feed when the feed-item content is clicked (selection preserved)', async () => {
    const h = await setupPanel();
    const item = h.get('#feed-list-items')?.querySelector('.feed-item[data-feed-id="9"]') as HTMLElement;
    (item.querySelector('.name') as HTMLElement).click();
    await flush();
    expect(h.sendMessage).toHaveBeenCalledWith({ type: 'GET_ARTICLES', filters: { feedId: 9 } });
    const rendered = h.get('#feed-list-items')?.querySelector('.feed-item[data-feed-id="9"]');
    expect(rendered?.classList.contains('active')).toBe(true);
  });
});