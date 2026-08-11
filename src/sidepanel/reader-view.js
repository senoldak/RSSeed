import { extractFullContent } from '../core/full-content.js';
import { sendMessage } from '../shared/messages.js';
import { sanitizeHtml, sanitizeUrl } from '../core/sanitize.js';

let utterance = null;

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

async function resolveContent(article) {
  if (article.contentType === 'full' && article.fullContent) return article.fullContent;
  if (article.summary) return article.summary;
  try {
    const { html } = await sendMessage({ type: 'GET_FULL_CONTENT', url: article.link });
    const content = extractFullContent(html, article.link);
    if (content) {
      await sendMessage({ type: 'SAVE_FULL_CONTENT', articleId: article.id, fullContent: content });
      return content;
    }
  } catch {
  }
  return article.summary;
}

function renderToolbar(article, settings) {
  const fav = article.isFavorite ? 'Fav*' : 'Fav';
  const openBtn = sanitizeUrl(article.link || '') ? '<button id="open-original">[Original]</button>' : '';
  return `<div class="toolbar">
    <button id="tts-btn">[TTS]</button>
    <button id="fav-btn"${article.isFavorite ? ' class="on"' : ''}>[${fav}]</button>
    ${openBtn}
    <select id="theme-select">
      <option value="light" ${settings.theme === 'light' ? 'selected' : ''}>Theme: Light</option>
      <option value="dark" ${settings.theme === 'dark' ? 'selected' : ''}>Theme: Dark</option>
      <option value="sepia" ${settings.theme === 'sepia' ? 'selected' : ''}>Theme: Sepia</option>
    </select>
    <select id="font-select">
      <option value="sans" ${settings.font === 'sans' ? 'selected' : ''}>Font: Sans</option>
      <option value="serif" ${settings.font === 'serif' ? 'selected' : ''}>Font: Serif</option>
      <option value="mono" ${settings.font === 'mono' ? 'selected' : ''}>Font: Mono</option>
    </select>
    <button id="font-inc">[A+]</button>
    <button id="font-dec">[A-]</button>
  </div>`;
}

function detectLang(text) {
  return /[çğıöşüÇĞİÖŞÜ]/.test(text) ? 'tr-TR' : 'en-US';
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
}

function applyFont(font, fontSize) {
  const reader = document.querySelector('#reader');
  if (!reader) return;
  const family = font === 'serif'
    ? 'Georgia, "Times New Roman", serif'
    : font === 'mono'
      ? 'ui-monospace, Consolas, "Courier New", monospace'
      : '"Segoe UI", system-ui, sans-serif';
  reader.style.fontSize = `${fontSize}px`;
  const title = reader.querySelector('h1');
  if (title) title.style.fontFamily = family;
  const content = reader.querySelector('.content');
  if (content) content.style.fontFamily = family;
}

export async function renderReader(article, settings) {
  const reader = document.querySelector('#reader');
  reader.classList.remove('hidden');
  reader.innerHTML = '<div class="standby">> loading…</div>';
  const content = sanitizeHtml(await resolveContent(article));
  const safeLink = sanitizeUrl(article.link || '');
  reader.innerHTML = `
    ${renderToolbar(article, settings)}
    <h1>${escapeHtml(article.title)}</h1>
    <div class="meta">
      ${escapeHtml(article.author || '')}${article.author ? ' · ' : ''}${article.publishedAt ? new Date(article.publishedAt).toLocaleString('en-US') : ''}
      ${safeLink ? ` · <a href="${escapeHtml(safeLink)}" target="_blank" rel="noopener noreferrer">Original</a>` : ''}
    </div>
    <div class="content">${content}</div>
  `;
  applyTheme(settings.theme);
  applyFont(settings.font, settings.fontSize);
  attachReaderEvents(article, settings);
}

export function attachReaderEvents(article, settings) {
  const $ = (sel) => document.querySelector(sel);

  $('#tts-btn').addEventListener('click', () => {
    if (speechSynthesis.speaking) {
      speechSynthesis.cancel();
      return;
    }
    const text = document.querySelector('#reader .content').innerText;
    utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = detectLang(text);
    utterance.rate = settings.ttsRate;
    speechSynthesis.speak(utterance);
  });

  $('#fav-btn').addEventListener('click', async () => {
    await sendMessage({ type: 'TOGGLE_FAVORITE', articleId: article.id });
    article.isFavorite = !article.isFavorite;
    const btn = $('#fav-btn');
    btn.textContent = article.isFavorite ? '[Fav*]' : '[Fav]';
    btn.classList.toggle('on', article.isFavorite);
  });

  const openOriginal = document.querySelector('#open-original');
  if (openOriginal) {
    openOriginal.addEventListener('click', () => {
      const url = sanitizeUrl(article.link || '');
      if (url) chrome.tabs.create({ url });
    });
  }

  $('#theme-select').addEventListener('change', async (e) => {
    const theme = e.target.value;
    applyTheme(theme);
    settings.theme = theme;
    await sendMessage({ type: 'SET_SETTINGS', partial: { theme } });
  });

  $('#font-select').addEventListener('change', async (e) => {
    const font = e.target.value;
    settings.font = font;
    applyFont(font, settings.fontSize);
    await sendMessage({ type: 'SET_SETTINGS', partial: { font } });
  });

  $('#font-inc').addEventListener('click', async () => {
    settings.fontSize = Math.min(28, settings.fontSize + 2);
    applyFont(settings.font, settings.fontSize);
    await sendMessage({ type: 'SET_SETTINGS', partial: { fontSize: settings.fontSize } });
  });

  $('#font-dec').addEventListener('click', async () => {
    settings.fontSize = Math.max(12, settings.fontSize - 2);
    applyFont(settings.font, settings.fontSize);
    await sendMessage({ type: 'SET_SETTINGS', partial: { fontSize: settings.fontSize } });
  });
}