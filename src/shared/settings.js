export const DEFAULT_SETTINGS = {
  refreshIntervalMin: 15,
  theme: 'light',
  font: 'sans',
  fontSize: 18,
  ttsRate: 1.0,
  notificationsEnabled: true,
  autoMarkRead: true,
  feedListCollapsed: false
};

export async function getSettings() {
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    const result = await chrome.storage.local.get('rsseed_settings');
    return { ...DEFAULT_SETTINGS, ...(result.rsseed_settings || {}) };
  }
  return DEFAULT_SETTINGS;
}

export async function setSettings(partial) {
  const current = await getSettings();
  const updated = { ...current, ...partial };
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    await chrome.storage.local.set({ rsseed_settings: updated });
  }
  return updated;
}