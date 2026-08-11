const ALLOWED_TAGS = new Set([
  'p', 'br', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li',
  'blockquote', 'pre', 'code', 'em', 'strong', 'b', 'i', 'u', 'a', 'img',
  'figure', 'figcaption', 'div', 'span', 'table', 'thead', 'tbody', 'tr',
  'th', 'td', 'hr', 'sub', 'sup', 'dl', 'dt', 'dd'
]);

const ALLOWED_ATTRS = new Set([
  'href', 'src', 'alt', 'title', 'lang', 'dir', 'colspan', 'rowspan', 'rel', 'target'
]);

const SAFE_SCHEMES = /^(https?:|mailto:|tel:)/i;

const MAX_DEPTH = 256; // limits hostile nesting (prevents stack overflow)

export function sanitizeUrl(value) {
  const trimmed = value.trim();
  if (!trimmed || !SAFE_SCHEMES.test(trimmed)) return null;
  return trimmed;
}

function sanitizeNode(node, depth) {
  if (depth > MAX_DEPTH) {
    node.remove();
    return;
  }
  if (node.nodeType === 3) return;
  if (node.nodeType !== 1) {
    node.remove();
    return;
  }
  const tag = node.tagName.toLowerCase();
  if (!ALLOWED_TAGS.has(tag)) {
    node.remove();
    return;
  }
  for (const attr of [...node.attributes]) {
    const name = attr.name;
    if (name.startsWith('on') || !ALLOWED_ATTRS.has(name)) {
      node.removeAttribute(name);
      continue;
    }
    if (name === 'href' || name === 'src') {
      const clean = sanitizeUrl(attr.value);
      if (clean) node.setAttribute(name, clean);
      else node.removeAttribute(name);
    }
  }
  if (tag === 'a' && node.hasAttribute('href')) {
    node.setAttribute('rel', 'noopener noreferrer');
    node.setAttribute('target', '_blank');
  }
  if (tag === 'img' && !node.hasAttribute('alt')) {
    node.setAttribute('alt', '');
  }
  for (const child of [...node.childNodes]) {
    sanitizeNode(child, depth + 1);
  }
}

export function sanitizeHtml(html) {
  if (!html || !html.trim()) return '';
  const doc = new DOMParser().parseFromString(html, 'text/html');
  for (const child of [...doc.body.childNodes]) {
    sanitizeNode(child, 0);
  }
  return doc.body.innerHTML;
}
