import { sendMessage } from '../shared/messages.js';
import { renderFeeds, renderArticleList } from './feed-list.js';
import { renderReader } from './reader-view.js';
import { parseOpml, buildOpml } from './opml.js';

let feeds = [];
let articles = [];
let activeFeedId = null;
let activeArticleId = null;
let filter = 'all';
let settings = null;

const $ = (sel) => document.querySelector(sel);

async function loadSettings() {
  settings = await sendMessage({ type: 'GET_SETTINGS' });
  document.documentElement.setAttribute('data-theme', settings.theme);
}

async function loadFeeds() {
  feeds = await sendMessage({ type: 'GET_FEEDS' });
  await loadArticles();
}

async function loadArticles() {
  const searchValue = $('#search').value.trim();
  const filters = {};
  if (activeFeedId !== null) filters.feedId = activeFeedId;
  if (filter === 'unread') filters.unreadOnly = true;
  if (filter === 'favorites') filters.favoritesOnly = true;
  if (searchValue) filters.search = searchValue;
  articles = await sendMessage({ type: 'GET_ARTICLES', filters });
  render();
}

async function render() {
  const unreadByFeed = new Map();
  const all = await sendMessage({ type: 'GET_ARTICLES', filters: {} });
  for (const a of all) {
    if (!a.isRead) unreadByFeed.set(a.feedId, (unreadByFeed.get(a.feedId) || 0) + 1);
  }
  const statusEl = $('#status-meta');
  if (statusEl) {
    const unreadTotal = [...unreadByFeed.values()].reduce((sum, n) => sum + n, 0);
    statusEl.textContent = `${feeds.length} feeds · ${unreadTotal} unread`;
  }
  $('#feed-list-items').innerHTML = renderFeeds(feeds, unreadByFeed, activeFeedId);
  $('#article-list').innerHTML = renderArticleList(articles, activeArticleId);

  const active = articles.find((a) => a.id === activeArticleId);
  if (active) {
    await renderReader(active, settings);
  }
}

async function openArticle(id) {
  activeArticleId = id;
  const article = articles.find((a) => a.id === id);
  if (article && !article.isRead && settings?.autoMarkRead) {
    await sendMessage({ type: 'MARK_READ', articleId: id, read: true });
    article.isRead = true;
  }
  await loadArticles();
}

async function init() {
  await loadSettings();
  await loadFeeds();
  await render();

  const applyFeedListState = () => {
    const collapsed = !!settings.feedListCollapsed;
    $('#feed-list').classList.toggle('collapsed', collapsed);
    $('#feed-head-toggle').textContent = collapsed ? '[>]' : '[v]';
  };
  applyFeedListState();

  $('#feed-list-head').addEventListener('click', async () => {
    settings.feedListCollapsed = !settings.feedListCollapsed;
    applyFeedListState();
    await sendMessage({ type: 'SET_SETTINGS', partial: { feedListCollapsed: settings.feedListCollapsed } });
  });
  $('#feed-list-head').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      $('#feed-list-head').click();
    }
  });

  const clockEl = $('#clock');
  const tickClock = () => {
    if (clockEl) clockEl.textContent = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  };
  tickClock();
  setInterval(tickClock, 30000);

  $('#btn-refresh').addEventListener('click', async () => {
    await sendMessage({ type: 'FETCH_NOW' });
    await loadFeeds();
  });

  $('#btn-add-page').addEventListener('click', async () => {
    const input = $('#url-input');
    const url = input.value.trim();
    if (!url) return;
    try {
      await sendMessage({ type: 'ADD_FEED', url });
      input.value = '';
      await loadFeeds();
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    }
  });

  $('#url-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') $('#btn-add-page').click();
  });

  $('#btn-detect').addEventListener('click', async () => {
    const detected = await sendMessage({ type: 'DETECT_FEEDS' });
    for (const d of detected) {
      await sendMessage({ type: 'ADD_FEED', url: d.url });
    }
    await loadFeeds();
  });

  $('#btn-settings').addEventListener('click', async () => {
    const s = settings;
    $('#set-interval').value = String(s.refreshIntervalMin);
    $('#set-notif').checked = s.notificationsEnabled;
    $('#set-autoread').checked = s.autoMarkRead;
    $('#settings-modal').classList.remove('hidden');
  });

  $('#modal-close').addEventListener('click', () => $('#settings-modal').classList.add('hidden'));
  $('#settings-modal').addEventListener('click', (e) => {
    if (e.target.id === 'settings-modal') $('#settings-modal').classList.add('hidden');
  });

  $('#set-interval').addEventListener('change', async (e) => {
    settings.refreshIntervalMin = Number(e.target.value);
    await sendMessage({ type: 'SET_SETTINGS', partial: { refreshIntervalMin: settings.refreshIntervalMin } });
  });
  $('#set-notif').addEventListener('change', async (e) => {
    settings.notificationsEnabled = e.target.checked;
    await sendMessage({ type: 'SET_SETTINGS', partial: { notificationsEnabled: settings.notificationsEnabled } });
  });
  $('#set-autoread').addEventListener('change', async (e) => {
    settings.autoMarkRead = e.target.checked;
    await sendMessage({ type: 'SET_SETTINGS', partial: { autoMarkRead: settings.autoMarkRead } });
  });

  $('#btn-opml-in').addEventListener('click', () => $('#opml-file').click());
  $('#opml-file').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const detected = parseOpml(text);
    for (const d of detected) {
      await sendMessage({ type: 'ADD_FEED', url: d.url });
    }
    e.target.value = '';
    await loadFeeds();
  });

  $('#btn-opml-out').addEventListener('click', async () => {
    const all = await sendMessage({ type: 'GET_FEEDS' });
    const blob = new Blob([buildOpml(all)], { type: 'text/x-opml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'rsseed.opml';
    a.click();
    URL.revokeObjectURL(url);
  });

  $('#search').addEventListener('input', () => loadArticles());

  document.querySelectorAll('.filter').forEach((btn) => {
    btn.addEventListener('click', () => {
      filter = btn.dataset.filter;
      document.querySelectorAll('.filter').forEach((b) => b.classList.toggle('active', b === btn));
      loadArticles();
    });
  });

  $('#feed-list').addEventListener('click', async (e) => {
    const del = e.target.closest('.del');
    if (del) {
      const item = del.closest('.feed-item');
      if (!item) return;
      const feedId = Number(item.dataset.feedId);
      try {
        await sendMessage({ type: 'REMOVE_FEED', feedId });
      } catch (err) {
        alert(err instanceof Error ? err.message : String(err));
        return;
      }
      if (activeFeedId === feedId) {
        activeFeedId = null;
        activeArticleId = null;
      }
      await loadFeeds();
      return;
    }
    const item = e.target.closest('.feed-item');
    if (item) {
      activeFeedId = Number(item.dataset.feedId);
      activeArticleId = null;
      loadArticles();
    }
  });

  $('#article-list').addEventListener('click', (e) => {
    const item = e.target.closest('.article-item');
    if (item) {
      openArticle(item.dataset.articleId);
    }
  });
}

init();
