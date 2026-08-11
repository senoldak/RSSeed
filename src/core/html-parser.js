const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const RAW_TAGS = new Set(['script', 'style', 'textarea', 'title']);
const NAV_TAGS = new Set(['nav', 'header', 'footer', 'aside']);
const BLOCK_CLASS_RE = /item|card|post|entry|article/i;

function decodeEntities(s) {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)));
}

export function extractGhostConfig(html) {
  const apiMatch = html.match(/data-api=["']([^"']+)["']/);
  const keyMatch = html.match(/data-key=["']([^"']+)["']/);
  if (!apiMatch || !keyMatch) return null;
  return { apiUrl: apiMatch[1], key: keyMatch[1] };
}

export function slugFromUrl(url) {
  try {
    const path = new URL(url).pathname.replace(/\/+$/, '');
    return path.split('/').filter(Boolean).pop() || '';
  } catch {
    return '';
  }
}

function cleanText(text) {
  return text.replace(/\s+/g, ' ').trim();
}

function parseAttrs(s) {
  const attrs = {};
  const re = /([a-zA-Z_:][a-zA-Z0-9_:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+))/g;
  let m;
  while ((m = re.exec(s)) !== null) {
    attrs[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
  }
  return attrs;
}

function collectElements(html) {
  const elements = [];
  const stack = [];
  const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9-]*)((?:\s[^<>]*)?)\s*(\/?)>/g;
  let m;
  while ((m = tagRe.exec(html)) !== null) {
    const full = m[0];
    const isClose = full[1] === '/';
    const tag = m[1].toLowerCase();
    const selfClose = m[3] === '/';
    if (isClose) {
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i].tag === tag) {
          const open = stack.splice(i, 1)[0];
          open.end = m.index;
          elements.push(open);
          break;
        }
      }
    } else if (!selfClose && !VOID_TAGS.has(tag)) {
      stack.push({ tag, attrs: parseAttrs(m[2]), start: m.index, openEnd: m.index + full.length, end: html.length });
      if (RAW_TAGS.has(tag)) {
        const endIdx = html.indexOf(`</${tag}`, m.index + full.length);
        if (endIdx === -1) break;
        tagRe.lastIndex = endIdx;
      }
    }
  }
  return elements.sort((a, b) => a.start - b.start);
}

function textContent(html, el) {
  const inner = html.slice(el.openEnd, el.end);
  return decodeEntities(inner.replace(/<[^>]*>/g, ' '));
}

function isDescendant(el, ancestor) {
  return el !== ancestor && el.start >= ancestor.openEnd && el.end <= ancestor.end;
}

function isInsideNav(elements, target) {
  for (const anc of elements) {
    if (!isDescendant(target, anc)) continue;
    if (NAV_TAGS.has(anc.tag)) return true;
    if ((anc.attrs.role || '') === 'navigation') return true;
    if (/menu/.test(anc.attrs.class || '')) return true;
  }
  return false;
}

function isTitleElement(el) {
  if (/^h[1-6]$/.test(el.tag)) return true;
  return /title|lead/i.test(el.attrs.class || '');
}

function findTitleElement(elements, block) {
  for (const e of elements) {
    if (isDescendant(e, block) && isTitleElement(e)) return e;
  }
  return null;
}

function parseLinkItems(html, baseUrl) {
  const elements = collectElements(html);
  const out = [];
  const seen = new Set();
  for (const e of elements) {
    if (e.tag !== 'a' || !e.attrs.href) continue;
    if (isInsideNav(elements, e)) continue;
    const title = cleanText(textContent(html, e));
    if (title.length < 12 || title.length > 120) continue;
    let href;
    try {
      href = new URL(e.attrs.href, baseUrl).href;
    } catch {
      continue;
    }
    if (seen.has(href)) continue;
    seen.add(href);
    out.push({ guid: href, link: href, title, author: null, publishedAt: 0, summary: title, imageUrl: null });
  }
  return out;
}

function blockItems(html, baseUrl) {
  const elements = collectElements(html);
  const out = [];
  const seen = new Set();
  for (const block of elements) {
    const cls = block.attrs.class || '';
    if (!BLOCK_CLASS_RE.test(cls)) continue;
    if (isInsideNav(elements, block)) continue;
    const inner = html.slice(block.openEnd, block.end);
    if (!inner.includes('<')) continue;
    const titleEl = findTitleElement(elements, block);
    if (!titleEl) continue;
    const title = cleanText(textContent(html, titleEl));
    if (!title || title.length < 8) continue;
    if (seen.has(title)) continue;
    seen.add(title);
    const bullets = [];
    for (const e of elements) {
      if (e.tag === 'li' && isDescendant(e, block)) {
        const t = cleanText(textContent(html, e));
        if (t.length > 0) bullets.push(t);
      }
    }
    let publishedAt = 0;
    for (const e of elements) {
      if (e.tag === 'time' && isDescendant(e, block)) {
        publishedAt = parseTimeOnly(cleanText(textContent(html, e)));
        break;
      }
    }
    let link = '';
    for (const e of elements) {
      if (e.tag === 'a' && e.attrs.href && isDescendant(e, block)) {
        try {
          link = new URL(e.attrs.href, baseUrl).href;
        } catch {
          link = '';
        }
        break;
      }
    }
    const summary = bullets.length > 0 ? bullets.join(' · ') : cleanText(textContent(html, block)).slice(0, 200);
    out.push({ guid: title, link, title, author: null, publishedAt, summary, imageUrl: null });
  }
  return out;
}

function parseTimeOnly(text) {
  const m = text.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return 0;
  const now = new Date();
  now.setHours(Number(m[1]), Number(m[2]), 0, 0);
  return now.getTime();
}

function feedMeta(html, baseUrl) {
  const metaContent = (name, prop) => {
    const re = new RegExp(`<meta\\b[^>]*${prop}\\s*=\\s*["']${name}["'][^>]*>`, 'i');
    const tag = html.match(re)?.[0];
    if (!tag) return '';
    const c = tag.match(/\bcontent\s*=\s*["']([^"']*)["']/i);
    return c ? decodeEntities(c[1]) : '';
  };
  const ogSite = metaContent('og:site_name', 'property');
  const ogTitle = metaContent('og:title', 'property');
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = ogSite || ogTitle || cleanText(decodeEntities(titleMatch ? titleMatch[1] : ''));
  const description = metaContent('og:description', 'property');
  const canonicalMatch = html.match(/<link[^>]*rel\s*=\s*["']canonical["'][^>]*>/i);
  let siteUrl = baseUrl;
  if (canonicalMatch) {
    const hrefMatch = canonicalMatch[0].match(/\bhref\s*=\s*["']([^"']*)["']/i);
    if (hrefMatch) {
      try {
        siteUrl = new URL(decodeEntities(hrefMatch[1]), baseUrl).href;
      } catch {
        siteUrl = baseUrl;
      }
    }
  }
  return { title, description, siteUrl, iconUrl: '' };
}

export function extractList(html, baseUrl) {
  const links = parseLinkItems(html, baseUrl);
  const articles = links.length >= 3 ? links : blockItems(html, baseUrl);
  return { feed: feedMeta(html, baseUrl), articles };
}
