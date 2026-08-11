import { refreshAllFeeds, refreshFeed, countUnread, addFeedFromUrl, removeFeed, getArticles, getFeeds, markRead, toggleFavorite, saveFullContent, getSettingsRecord, updateSettings } from './store/queries.js';
import { fetchHtml } from './core/fetch.js';

async function updateBadge() {
  const unread = await countUnread();
  await chrome.action.setBadgeText({ text: unread > 0 ? String(unread) : '' });
  await chrome.action.setBadgeBackgroundColor({ color: '#b91c1c' });
}

async function openSidePanel() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.windowId) {
    await chrome.sidePanel.open({ windowId: tab.windowId });
  }
}

function safeOrigin(url) {
  try {
    return new URL(url).origin;
  } catch {
    return '';
  }
}

async function handleFetchNow() {
  const result = await refreshAllFeeds();
  await updateBadge();
  const settings = await getSettingsRecord();
  if (result.newArticles > 0 && settings.notificationsEnabled) {
    await chrome.notifications.create({
      type: 'basic',
      iconUrl: 'icons/icon128.png',
      title: 'RSSeed',
      message: `${result.newArticles} new article${result.newArticles === 1 ? '' : 's'} added.`
    });
  }
  return { newArticles: result.newArticles };
}

export async function detectFeeds() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return [];
  const results = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => {
      const links = Array.from(document.querySelectorAll('link[rel="alternate"]'));
      return links
        .filter((l) => /rss|atom|feed|xml/i.test(l.getAttribute('type') || ''))
        .map((l) => ({ title: l.getAttribute('title') || document.title, url: l.getAttribute('href') || '' }))
        .filter((f) => f.url);
    }
  });
  const found = results[0]?.result || [];
  const base = tab.url ? safeOrigin(tab.url) : '';
  const seen = new Set();
  const normalize = (u) => {
    try {
      return new URL(u, base).href;
    } catch {
      try {
        return new URL(u).href;
      } catch {
        return '';
      }
    }
  };
  const output = [];
  for (const f of found) {
    const href = normalize(f.url);
    if (!href || seen.has(href)) continue;
    seen.add(href);
    output.push({ ...f, url: href });
  }
  const pageUrl = tab.url || '';
  if (/^https?:\/\//i.test(pageUrl)) {
    const href = normalize(pageUrl);
    if (!seen.has(href)) {
      seen.add(href);
      output.push({ title: tab.title || '', url: href });
    }
  }
  return output;
}

chrome.runtime.onInstalled.addListener(async () => {
  const settings = await getSettingsRecord();
  await chrome.alarms.create('rsseed-refresh', { periodInMinutes: settings.refreshIntervalMin });
  await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  await handleFetchNow();
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'rsseed-refresh') {
    await handleFetchNow();
  }
});

chrome.notifications.onClicked.addListener(async () => {
  await chrome.notifications.clear('rsseed-news');
  await openSidePanel();
});

chrome.action.onClicked.addListener(async () => {
  await openSidePanel();
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command === 'toggle-panel') {
    await openSidePanel();
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    switch (message.type) {
      case 'FETCH_NOW':
        return handleFetchNow();
      case 'GET_FEEDS':
        return getFeeds();
      case 'ADD_FEED': {
        const feed = await addFeedFromUrl(message.url);
        await refreshFeed(feed);
        return feed;
      }
      case 'REMOVE_FEED':
        await removeFeed(message.feedId);
        return undefined;
      case 'MARK_READ':
        await markRead(message.articleId, message.read);
        return undefined;
      case 'TOGGLE_FAVORITE':
        await toggleFavorite(message.articleId);
        return undefined;
      case 'GET_ARTICLES':
        return getArticles(message.filters);
      case 'GET_FULL_CONTENT':
        return { html: await fetchHtml(message.url) };
      case 'SAVE_FULL_CONTENT':
        await saveFullContent(message.articleId, message.fullContent);
        return undefined;
      case 'GET_SETTINGS':
        return getSettingsRecord();
      case 'SET_SETTINGS': {
        const settings = await updateSettings(message.partial);
        await chrome.alarms.clear('rsseed-refresh');
        await chrome.alarms.create('rsseed-refresh', { periodInMinutes: settings.refreshIntervalMin });
        return settings;
      }
      case 'DETECT_FEEDS':
        return detectFeeds();
      case 'GET_UNREAD':
        return countUnread();
    }
  })().then(sendResponse).catch((err) => sendResponse({ error: String(err) }));
  return true;
});

updateBadge();