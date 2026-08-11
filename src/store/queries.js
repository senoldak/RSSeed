import { getAll, putRecord, deleteRecord, getRecord } from './db.js';
import { articleId } from '../core/hash.js';
import { parseFeed } from '../core/rss-parser.js';
import { detectContentType } from '../core/content-type.js';
import { extractList, extractGhostConfig, slugFromUrl } from '../core/html-parser.js';
import { fetchFeedText } from '../core/fetch.js';
import { getSettings, setSettings } from '../shared/settings.js';

async function upsertArticle(feedUrl, article) {
  const existing = await getRecord('articles', articleId(feedUrl, article.guid));
  if (existing) return null;
  const record = {
    id: articleId(feedUrl, article.guid),
    feedId: 0,
    title: article.title,
    link: article.link,
    author: article.author,
    publishedAt: article.publishedAt,
    summary: article.summary,
    fullContent: null,
    contentType: 'summary',
    isRead: false,
    isFavorite: false,
    imageUrl: article.imageUrl
  };
  await putRecord('articles', record);
  return record;
}

export async function getFeeds() {
  return getAll('feeds');
}

export async function addFeedFromUrl(url) {
  const feeds = await getFeeds();
  const existing = feeds.find((f) => f.url === url);
  if (existing && !existing.lastError) return existing;
  let title = url;
  let siteUrl = '';
  let description = '';
  let lastError = null;
  let parsed = null;
  let feedType;
  try {
    const content = await fetchFeedText(url);
    const type = detectContentType(content);
    feedType = type;
    if (type === 'rss') {
      parsed = parseFeed(content);
    } else {
      parsed = await parseHtmlSource(content, url, type);
    }
    title = parsed.feed.title || url;
    siteUrl = parsed.feed.siteUrl || url;
    description = parsed.feed.description;
  } catch (err) {
    lastError = err instanceof Error ? err.message : String(err);
  }
  const feed = {
    url,
    title,
    description,
    siteUrl,
    iconUrl: '',
    lastFetchedAt: 0,
    lastError,
    refreshIntervalMin: 15,
    feedType
  };
  if (existing) {
    feed.lastFetchedAt = existing.lastFetchedAt;
    await putRecord('feeds', { ...feed, id: existing.id });
    const saved = await getRecord('feeds', existing.id);
    if (!saved) throw new Error('feed save failed');
    return saved;
  }
  await putRecord('feeds', feed);
  const all = await getFeeds();
  const saved = all.find((f) => f.url === url);
  if (!saved) throw new Error('feed save failed');
  return saved;
}

export async function removeFeed(feedId) {
  await deleteRecord('feeds', feedId);
  const articles = await getAll('articles');
  for (const a of articles) {
    if (a.feedId === feedId) await deleteRecord('articles', a.id);
  }
}

export async function refreshFeed(feed) {
  let added = 0;
  let lastError = null;
  try {
    const content = await fetchFeedText(feed.url);
    const type = feed.feedType ?? detectContentType(content);
    feed.feedType = type;
    const parsed = type === 'rss' ? parseFeed(content) : await parseHtmlSource(content, feed.url, type);
    for (const pa of parsed.articles) {
      const created = await upsertArticle(feed.url, pa);
      if (created) {
        created.feedId = feed.id;
        await putRecord('articles', created);
        added++;
      }
    }
    if (parsed.feed.title) feed.title = parsed.feed.title;
    if (parsed.feed.siteUrl) feed.siteUrl = parsed.feed.siteUrl;
    if (parsed.feed.description) feed.description = parsed.feed.description;
  } catch (err) {
    lastError = err instanceof Error ? err.message : String(err);
  }
  feed.lastFetchedAt = Date.now();
  feed.lastError = lastError;
  await putRecord('feeds', feed);
  return added;
}

async function parseHtmlSource(content, url, type) {
  let html = content;
  let ghostTitle = '';
  if (type === 'ghost') {
    const config = extractGhostConfig(content);
    const slug = slugFromUrl(url);
    if (config && slug) {
      try {
        const apiUrl = config.apiUrl.replace(/\/$/, '');
        const endpoint = `${apiUrl}/pages/?key=${encodeURIComponent(config.key)}&filter=slug:${encodeURIComponent(slug)}&fields=title,html,updated_at`;
        const res = await fetch(endpoint);
        if (res.ok) {
          const json = await res.json();
          const page = json?.pages?.[0];
          if (typeof page?.html === 'string' && page.html.length > 0) {
            html = page.html;
            if (typeof page.title === 'string') ghostTitle = page.title;
          }
        }
      } catch {
        html = content;
      }
    }
  }
  const parsed = extractList(html, url);
  if (!parsed.feed.title && ghostTitle) parsed.feed.title = ghostTitle;
  return parsed;
}

export async function refreshAllFeeds() {
  const feeds = await getFeeds();
  let newArticles = 0;
  let failed = 0;
  for (const feed of feeds) {
    try {
      newArticles += await refreshFeed(feed);
    } catch {
      failed++;
    }
  }
  return { feeds: feeds.length, newArticles, failed };
}

export async function getArticles(filters = {}) {
  let articles = await getAll('articles');
  if (filters.feedId !== undefined) articles = articles.filter((a) => a.feedId === filters.feedId);
  if (filters.unreadOnly) articles = articles.filter((a) => !a.isRead);
  if (filters.favoritesOnly) articles = articles.filter((a) => a.isFavorite);
  if (filters.search) {
    const q = filters.search.toLowerCase();
    articles = articles.filter((a) => a.title.toLowerCase().includes(q) || a.summary.toLowerCase().includes(q));
  }
  return articles.sort((a, b) => b.publishedAt - a.publishedAt);
}

export async function markRead(articleIdValue, read) {
  const article = await getRecord('articles', articleIdValue);
  if (article) {
    article.isRead = read;
    await putRecord('articles', article);
  }
}

export async function toggleFavorite(articleIdValue) {
  const article = await getRecord('articles', articleIdValue);
  if (article) {
    article.isFavorite = !article.isFavorite;
    await putRecord('articles', article);
  }
}

export async function saveFullContent(articleIdValue, fullContent) {
  const article = await getRecord('articles', articleIdValue);
  if (article) {
    article.fullContent = fullContent;
    article.contentType = 'full';
    await putRecord('articles', article);
  }
}

export async function countUnread() {
  const articles = await getAll('articles');
  return articles.filter((a) => !a.isRead).length;
}

export async function getSettingsRecord() {
  return getSettings();
}

export async function updateSettings(partial) {
  return setSettings(partial);
}