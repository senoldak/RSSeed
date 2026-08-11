const USER_AGENT = 'Mozilla/5.0 (compatible; RSSeed/1.0; +https://rsseed.local)';

async function fetchText(url) {
  const response = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: '*/*' }
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${url}`);
  }
  return response.text();
}

export function fetchFeedText(url) {
  return fetchText(url);
}

export function fetchHtml(url) {
  return fetchText(url);
}