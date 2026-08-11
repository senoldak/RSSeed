import { Readability } from '../vendor/readability.js';

export function extractFullContent(html, baseUrl) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const base = doc.createElement('base');
  base.href = baseUrl;
  doc.head.appendChild(base);
  const reader = new Readability(doc);
  const article = reader.parse();
  return article ? article.content : null;
}
