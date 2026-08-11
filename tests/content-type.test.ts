import { describe, it, expect } from 'vitest';
import { detectContentType } from '../src/core/content-type.js';

const RSS = `<?xml version="1.0"?><rss version="2.0"><channel><title>t</title></channel></rss>`;
const GHOST = `<!DOCTYPE html><html><head><meta name="generator" content="Ghost 6.57"></head><body>
  <script data-api="https://example.ghost.io/ghost/api/content/" data-key="ghosttestkey00000000000000"></script>
</body></html>`;
const PLAIN = `<!DOCTYPE html><html><head><title>S</title></head><body><div class="item"><h2>Bilgi</h2></div></body></html>`;

const GHOST_LONG = `<!DOCTYPE html><html><head><title>T</title></head><body>
${'<div>' + 'x'.repeat(20000) + '</div>'}
<script data-api="https://s.ghost.io/ghost/api/content/" data-key="K42"></script>
</body></html>`;

describe('detectContentType', () => {
  it('detects RSS content as rss', () => {
    expect(detectContentType(RSS)).toBe('rss');
  });

  it('detects html with a ghost generator or data-key as ghost', () => {
    expect(detectContentType(GHOST)).toBe('ghost');
  });

  it('detects other html pages as html', () => {
    expect(detectContentType(PLAIN)).toBe('html');
  });

  it('detects ghost even when the marker is beyond the first 4000 characters', () => {
    expect(detectContentType(GHOST_LONG)).toBe('ghost');
  });

  it('returns html for empty content', () => {
    expect(detectContentType('')).toBe('html');
  });
});
