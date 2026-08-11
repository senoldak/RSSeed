function decodeEntities(s) {
  const withoutCdata = s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  return withoutCdata
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)));
}

function tagContent(xml, tag) {
  const match = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`));
  return match ? decodeEntities(match[1].trim()) : '';
}

function attr(xml, tag, name) {
  const match = xml.match(new RegExp(`<${tag}[^>]*\\b${name}\\s*=\\s*["']([^"']*)["']`));
  return match ? decodeEntities(match[1]) : null;
}

function extractItems(xml) {
  const items = [];
  const re = /<(?:item|entry)[^>]*>([\s\S]*?)<\/(?:item|entry)>/g;
  let m;
  while ((m = re.exec(xml)) !== null) items.push(m[1]);
  return items;
}

function parseRss(xml) {
  const channel = xml.match(/<channel>([\s\S]*?)<\/channel>/)?.[1] || xml;
  const feed = {
    title: tagContent(channel, 'title'),
    description: tagContent(channel, 'description'),
    siteUrl: tagContent(channel, 'link'),
    iconUrl: ''
  };
  const articles = extractItems(xml).map((item) => {
    const link = tagContent(item, 'link') || tagContent(item, 'guid');
    const pubDate = tagContent(item, 'pubDate');
    const summary = tagContent(item, 'description');
    return {
      guid: tagContent(item, 'guid') || link,
      link,
      title: tagContent(item, 'title'),
      author: tagContent(item, 'author') || tagContent(item, 'creator') || null,
      publishedAt: pubDate ? Date.parse(pubDate) || 0 : 0,
      summary,
      imageUrl: null
    };
  });
  return { feed, articles };
}

function parseAtom(xml) {
  const feed = {
    title: tagContent(xml, 'title'),
    description: tagContent(xml, 'subtitle'),
    siteUrl: attr(xml, 'link', 'href') || '',
    iconUrl: tagContent(xml, 'icon')
  };
  const articles = extractItems(xml).map((item) => {
    const href = attr(item, 'link', 'href') || '';
    const updated = tagContent(item, 'published') || tagContent(item, 'updated');
    return {
      guid: tagContent(item, 'id') || href,
      link: href,
      title: tagContent(item, 'title'),
      author: tagContent(item, 'name') || null,
      publishedAt: updated ? Date.parse(updated) || 0 : 0,
      summary: tagContent(item, 'summary') || tagContent(item, 'content'),
      imageUrl: null
    };
  });
  return { feed, articles };
}

function parseJsonFeed(content) {
  const json = JSON.parse(content);
  const items = Array.isArray(json.items) ? json.items : [];
  const feed = {
    title: String(json.title || ''),
    description: String(json.description || ''),
    siteUrl: String(json.home_page_url || ''),
    iconUrl: String(json.icon || json.favicon || '')
  };
  const articles = items.map((item) => ({
    guid: String(item.id || item.url || ''),
    link: String(item.url || ''),
    title: String(item.title || ''),
    author: item.author?.name || String(item.author_name || '') || null,
    publishedAt: item.date_published ? Date.parse(String(item.date_published)) || 0 : 0,
    summary: String(item.content_html || item.summary || ''),
    imageUrl: item.image ? String(item.image) : null
  }));
  return { feed, articles };
}

export function isFeedContent(content) {
  const trimmed = content.trim();
  if (trimmed.startsWith('{') && trimmed.includes('"items"')) {
    try {
      const json = JSON.parse(trimmed);
      return !!(json && typeof json === 'object' && String(json.version || '').includes('jsonfeed'));
    } catch {
      return false;
    }
  }
  if (!trimmed.includes('<')) return false;
  const lower = trimmed.slice(0, 2000).toLowerCase();
  return /<rss|<feed|rss\s+version|xmlns[^>]*atom/.test(lower);
}

export function parseFeed(content) {
  const trimmed = content.trim();
  if (trimmed.startsWith('{')) return parseJsonFeed(trimmed);
  if (/<(item|entry)[\s>]/.test(trimmed) && /<(channel|feed)[\s>]/.test(trimmed)) {
    if (/<(entry)[\s>]/.test(trimmed) || /<feed[^>]*xmlns[^>]*atom/i.test(trimmed.slice(0, 500))) {
      return parseAtom(trimmed);
    }
    return parseRss(trimmed);
  }
  throw new Error('parse: unrecognized feed format');
}
