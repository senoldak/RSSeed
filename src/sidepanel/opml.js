export function parseOpml(opml) {
  const doc = new DOMParser().parseFromString(opml, 'text/xml');
  const urls = [];
  doc.querySelectorAll('outline[type="rss"], outline[type="atom"], outline[type="feed"]').forEach((o) => {
    const url = o.getAttribute('xmlUrl') || o.getAttribute('url');
    if (url) urls.push({ title: o.getAttribute('title') || url, url });
  });
  return urls;
}

export function buildOpml(feeds) {
  const outlines = feeds
    .map((f) => `  <outline text="${esc(f.title)}" title="${esc(f.title)}" type="rss" xmlUrl="${esc(f.url)}"/>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<opml version="2.0">
  <head><title>RSSeed</title></head>
  <body>
${outlines}
  </body>
</opml>`;
}

function esc(s) {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}
