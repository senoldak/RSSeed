import { describe, it, expect } from 'vitest';
import { articleId } from '../src/core/hash.js';

describe('articleId', () => {
  it('is deterministic: same input always produces the same output', () => {
    expect(articleId('https://a.com/feed.xml', 'guid-1')).toBe(articleId('https://a.com/feed.xml', 'guid-1'));
  });

  it('produces different outputs for different inputs', () => {
    expect(articleId('https://a.com/feed.xml', 'guid-1')).not.toBe(articleId('https://a.com/feed.xml', 'guid-2'));
    expect(articleId('https://a.com/feed.xml', 'guid-1')).not.toBe(articleId('https://b.com/feed.xml', 'guid-1'));
  });

  it('does not return an empty string for an empty guid and link fallback works', () => {
    expect(articleId('https://a.com/feed.xml', '')).toBeTruthy();
    expect(articleId('https://a.com/feed.xml', 'https://a.com/post/1')).toBeTruthy();
  });
});