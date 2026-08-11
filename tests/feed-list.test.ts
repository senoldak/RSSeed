import { describe, it, expect } from 'vitest';
import { renderFeeds } from '../src/sidepanel/feed-list.js';

const FEED = { id: 7, title: 'Emtia Defteri', lastError: null };
const UNREAD = new Map([[7, 3]]);

describe('renderFeeds', () => {
  it('emits a delete button for each feed-item', () => {
    const html = renderFeeds([FEED], UNREAD, null);
    expect(html).toContain('data-feed-id="7"');
    expect(html).toContain('class="del"');
    expect(html).toContain('[x]');
    expect(html).toContain('Emtia Defteri');
  });

  it('keeps the unread counter and error badge', () => {
    const errFeed = { id: 9, title: 'Bozuk', lastError: 'x' };
    const html = renderFeeds([errFeed], new Map([[9, 3]]), null);
    expect(html).toContain('[3]');
    expect(html).toContain('class="err"');
  });
});
