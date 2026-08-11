export function renderFeeds(feeds, unreadByFeed, activeFeedId) {
  if (feeds.length === 0) return '<div class="empty">> no feeds. Import via [OPML+] or use [Add] above.</div>';
  return feeds.map((feed) => {
    const count = unreadByFeed.get(feed.id) || 0;
    const active = feed.id === activeFeedId ? ' active' : '';
    const badge = count > 0 ? `<span class="count">[${count}]</span>` : '';
    const error = feed.lastError ? ` <span class="err" title="this feed is erroring: ${escapeHtml(feed.lastError)}">!</span>` : '';
    const mark = active ? '>' : '';
    return `<div class="feed-item${active}" data-feed-id="${feed.id}"><span class="mark">${mark}</span><span class="name" title="${escapeHtml(feed.title)}">${escapeHtml(feed.title)}</span>${error}${badge}<span class="del" title="delete feed">[x]</span></div>`;
  }).join('');
}

export function renderArticleList(articles, activeArticleId) {
  if (articles.length === 0) return '<div class="empty">> no articles.</div>';
  return articles.map((a) => {
    const unread = a.isRead ? '' : ' unread';
    const active = a.id === activeArticleId ? ' active' : '';
    const fav = a.isFavorite ? '*' : '';
    const date = a.publishedAt ? new Date(a.publishedAt).toLocaleDateString('en-US') : '';
    const author = a.author ? `${escapeHtml(a.author)} · ` : '';
    return `<div class="article-item${unread}${active}" data-article-id="${a.id}">
      <div class="line"><span class="fav">${fav}</span><span class="title">${escapeHtml(a.title)}</span></div>
      <div class="meta">${author}${date}</div>
    </div>`;
  }).join('');
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}