import { isFeedContent } from './rss-parser.js';

export function detectContentType(content) {
  const trimmed = content.trim();
  if (isFeedContent(trimmed)) return 'rss';
  const isGhostMeta = /<meta[^>]*name=["']generator["'][^>]*content=["']Ghost/i.test(trimmed);
  const isGhostScript = /data-api=["'][^"']*\/ghost\/api\/content\/["'][^>]*data-key=/i.test(trimmed) || /data-key=["'][^"']*["'][^>]*data-api=/i.test(trimmed);
  if (isGhostMeta || isGhostScript) return 'ghost';
  return 'html';
}
