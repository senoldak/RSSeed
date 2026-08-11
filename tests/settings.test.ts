import { describe, it, expect } from 'vitest';
import { DEFAULT_SETTINGS, getSettings, setSettings } from '../src/shared/settings.js';

describe('settings', () => {
  it('returns the default settings', async () => {
    const settings = await getSettings();
    expect(settings).toEqual(DEFAULT_SETTINGS);
  });

  it('merges partial updates into the defaults', async () => {
    const updated = await setSettings({ theme: 'dark', fontSize: 20 });
    expect(updated.theme).toBe('dark');
    expect(updated.fontSize).toBe(20);
    expect(updated.font).toBe('sans');
    expect(updated.refreshIntervalMin).toBe(15);
  });

  it('feedListCollapsed defaults to false and is updatable via setter', async () => {
    const defaults = await getSettings();
    expect(defaults.feedListCollapsed).toBe(false);
    const updated = await setSettings({ feedListCollapsed: true });
    expect(updated.feedListCollapsed).toBe(true);
    expect(updated.refreshIntervalMin).toBe(15);
  });
});