import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { JSDOM } from 'jsdom';
import { addFeedFromUrl, getFeeds, refreshFeed, getArticles, markRead, toggleFavorite, countUnread, removeFeed } from '../src/store/queries.js';
import { putRecord } from '../src/store/db.js';

const FEED_XML = `<?xml version="1.0"?>
<rss version="2.0"><channel>
  <title>Kaynak</title><description>d</description><link>https://kaynak.com</link>
  <item><guid>g1</guid><title>Bir</title><link>https://kaynak.com/1</link><pubDate>Mon, 10 Aug 2026 10:00:00 +0000</pubDate><description>ozet1</description></item>
</channel></rss>`;

beforeAll(() => {
  globalThis.indexedDB = new IDBFactory() as unknown as IDBFactory;
  const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
  (globalThis as any).DOMParser = dom.window.DOMParser;
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, text: async () => FEED_XML }) as unknown as Response));
});

afterAll(() => {
  delete (globalThis as any).indexedDB;
  vi.unstubAllGlobals();
});

describe('queries', () => {
  it('adds and lists a feed', async () => {
    const feed = await addFeedFromUrl('https://kaynak.com/feed');
    expect(feed.title).toBe('Kaynak');
    const feeds = await getFeeds();
    expect(feeds).toHaveLength(1);
    expect(feeds[0].lastError).toBeNull();
  });

  it('refresh adds new articles', async () => {
    const feed = await addFeedFromUrl('https://kaynak.com/feed');
    const added = await refreshFeed(feed);
    expect(added).toBe(1);
    const articles = await getArticles({});
    expect(articles).toHaveLength(1);
    expect(articles[0].isRead).toBe(false);
  });

  it('a second refresh does not add duplicates', async () => {
    const feed = await addFeedFromUrl('https://kaynak.com/feed');
    await refreshFeed(feed);
    const added = await refreshFeed(feed);
    expect(added).toBe(0);
  });

  it('read/favorite/count work', async () => {
    const feed = await addFeedFromUrl('https://kaynak.com/feed');
    await refreshFeed(feed);
    const [a] = await getArticles({});
    await markRead(a.id, true);
    expect(await countUnread()).toBe(0);
    await toggleFavorite(a.id);
    expect((await getArticles({ favoritesOnly: true })).map((x) => x.id)).toContain(a.id);
  });

  it('deleting a feed also deletes its articles', async () => {
    const feed = await addFeedFromUrl('https://kaynak.com/feed');
    await refreshFeed(feed);
    await removeFeed(feed.id);
    expect(await getFeeds()).toHaveLength(0);
    expect(await getArticles({})).toHaveLength(0);
  });
});

const GHOST_PAGE = `<!DOCTYPE html><html><head><title>Canlı Piyasa</title></head><body>
  <script data-api="https://a.ghost.io/ghost/api/content/" data-key="K123"></script>
  <section class="ed-live-wrap">
    <article class="ed-item"><time>23:41</time><div class="ed-lead">Brent petrol fonu yükseldi</div><ul class="ed-bullets"><li>Altın ETF %1,02</li></ul></article>
    <article class="ed-item"><time>22:41</time><div class="ed-lead">Gümüş güne yükselişle başladı</div><ul class="ed-bullets"><li>66,05 dolar</li></ul></article>
    <article class="ed-item"><time>21:41</time><div class="ed-lead">WTI yükseldi</div><ul class="ed-bullets"><li>82,13 dolar</li></ul></article>
    <article class="ed-item"><time>20:41</time><div class="ed-lead">Brent yükseldi</div><ul class="ed-bullets"><li>87,32 dolar</li></ul></article>
  </section>
</body></html>`;

describe('queries - html/ghost feed', () => {
  it('a previously failing record is fixed when re-added', async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValueOnce({ ok: false, status: 500, text: async () => '' } as unknown as Response);
    const bad = await addFeedFromUrl('https://kaynak.com/feed');
    expect(bad.lastError).toBeTruthy();
    const good = await addFeedFromUrl('https://kaynak.com/feed');
    expect(good.lastError).toBeNull();
    expect(good.title).toBe('Kaynak');
  });

  it('the feed type of a legacy html record without feedType is detected on refresh', async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, text: async () => GHOST_PAGE } as unknown as Response);
    const feed = await addFeedFromUrl('https://www.dragonomi.com/canli-piyasa/');
    expect(feed.feedType).toBe('ghost');
    delete (feed as { feedType?: string }).feedType;
    const legacy = { ...feed, feedType: undefined as unknown as 'rss' | undefined };
    const saved = await getFeeds();
    const rec = saved.find((f) => f.url === feed.url)!;
    await putRecord('feeds', { ...rec, feedType: undefined });
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, text: async () => GHOST_PAGE } as unknown as Response);
    const added = await refreshFeed(legacy);
    expect(added).toBeGreaterThan(0);
    expect(legacy.lastError).toBeNull();
  });

  it('a ghost page is added with feedType=ghost', async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, text: async () => GHOST_PAGE } as unknown as Response);
    const feed = await addFeedFromUrl('https://www.emtiadefteri.com/canli-piyasa/');
    expect(feed.feedType).toBe('ghost');
    expect(feed.title).toBe('Canlı Piyasa');
  });

  it('when the ghost content api succeeds, the title comes from the api title field (head-less meta fragment)', async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockReset();
    const fragment = `<section class="ed-live-wrap">
      <article class="ed-item"><time>23:41</time><div class="ed-lead">Brent petrol fonu yükseldi</div><ul class="ed-bullets"><li>Altın ETF %1,02</li></ul></article>
      <article class="ed-item"><time>22:41</time><div class="ed-lead">Gümüş güne yükselişle başladı</div><ul class="ed-bullets"><li>66,05 dolar</li></ul></article>
    </section>`;
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, text: async () => GHOST_PAGE } as unknown as Response);
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ pages: [{ title: 'Canlı Piyasa', html: fragment }] }) } as unknown as Response);
    const feed = await addFeedFromUrl('https://www.emtiadefteri.com/canli-piyasa/');
    expect(feed.feedType).toBe('ghost');
    expect(feed.title).toBe('Canlı Piyasa');
    expect(feed.lastError).toBeNull();
  });

  it('rss feeds keep the existing behavior (feedType=rss)', async () => {
    const feed = await addFeedFromUrl('https://kaynak.com/feed');
    expect(feed.feedType).toBe('rss');
  });

  it('html/ghost feed refresh adds items', async () => {
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, text: async () => GHOST_PAGE } as unknown as Response);
    const feed = await addFeedFromUrl('https://www.emtiadefteri.com/canli-piyasa/');
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, text: async () => GHOST_PAGE } as unknown as Response);
    const added = await refreshFeed(feed);
    expect(added).toBeGreaterThan(0);
    const articles = await getArticles({});
    expect(articles.length).toBeGreaterThan(0);
  });
});