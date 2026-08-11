import { describe, it, expect, beforeAll } from 'vitest';
import { JSDOM } from 'jsdom';
import { sanitizeHtml } from '../src/core/sanitize.js';

beforeAll(() => {
  const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'https://rsseed.local' });
  (globalThis as any).DOMParser = dom.window.DOMParser;
});

describe('sanitizeHtml', () => {
  it('strips script tags entirely', () => {
    const out = sanitizeHtml('<p>a<script>alert(1)</script>b</p>');
    expect(out).toContain('<p>ab</p>');
    expect(out).not.toContain('script');
  });

  it('drops on* event handler attributes', () => {
    const out = sanitizeHtml('<img src="https://ornek.com/a.png" onerror="alert(1)" onload="alert(2)">');
    expect(out).not.toContain('onerror');
    expect(out).not.toContain('onload');
    expect(out).toContain('https://ornek.com/a.png');
  });

  it('reduces a javascript: href link to href-less plain text', () => {
    const out = sanitizeHtml('<a href="javascript:alert(1)">x</a>');
    expect(out).toContain('<a>x</a>');
    expect(out).not.toContain('javascript:');
    expect(out).not.toContain('href=');
  });

  it('strips iframe and svg/onload tags entirely', () => {
    const out = sanitizeHtml('<div><iframe src="https://evil.example"></iframe>ok<svg onload="alert(1)"><circle></circle></svg></div>');
    expect(out).toContain('<div>ok</div>');
    expect(out).not.toContain('iframe');
    expect(out).not.toContain('svg');
  });

  it('keeps safe rich formatting and hardens links', () => {
    const out = sanitizeHtml('<p><b>kalın</b> ve <a href="https://ornek.com">link</a></p>');
    expect(out).toContain('<p><b>kalın</b> ve ');
    expect(out).toContain('href="https://ornek.com"');
    expect(out).toContain('rel="noopener noreferrer"');
    expect(out).toContain('target="_blank"');
    expect(out).not.toContain('<script');
  });

  it('drops data: src values', () => {
    const out = sanitizeHtml('<img src="data:image/png;base64,AAAA">');
    expect(out).not.toContain('data:');
  });

  it('drops class/id/style attributes', () => {
    const out = sanitizeHtml('<p class="x" id="y" style="color:red">t</p>');
    expect(out).toContain('<p>t</p>');
    expect(out).not.toContain('class="');
    expect(out).not.toContain('id="');
    expect(out).not.toContain('style="');
  });

  it('returns empty for empty and whitespace-only input', () => {
    expect(sanitizeHtml('')).toBe('');
    expect(sanitizeHtml('   ')).toBe('');
  });

  it('strips uppercase tags and on* handlers', () => {
    const out = sanitizeHtml('<SCRIPT>alert(1)</SCRIPT><img src="https://o.com/a.png" ONERROR="alert(1)">');
    expect(out).not.toContain('SCRIPT');
    expect(out).not.toContain('ONERROR');
    expect(out).toContain('https://o.com/a.png');
  });

  it('strips entity-encoded and control-character javascript: schemes', () => {
    expect(sanitizeHtml('<a href="&#106;avascript:alert(1)">x</a>')).toBe('<a>x</a>');
    expect(sanitizeHtml('<a href="java&#9;script:alert(1)">x</a>')).toBe('<a>x</a>');
  });

  it('strips vbscript: and protocol-relative links', () => {
    const out = sanitizeHtml('<a href="vbscript:msgbox(1)">a</a><a href="//evil.com">b</a>');
    expect(out).not.toContain('href');
  });

  it('strips object, embed, form, button, meta, link and base elements entirely', () => {
    const out = sanitizeHtml('<object>o</object><embed>e</embed><form>f</form><button>b</button><meta><link><base>');
    expect(out).not.toContain('object');
    expect(out).not.toContain('embed');
    expect(out).not.toContain('form');
    expect(out).not.toContain('button');
    expect(out).not.toContain('meta');
    expect(out).not.toContain('link');
    expect(out).not.toContain('base');
  });

  it('keeps mailto: and tel: link schemes', () => {
    const out = sanitizeHtml('<a href="mailto:x@y.com">m</a><a href="tel:+15551234567">t</a>');
    expect(out).toContain('href="mailto:x@y.com"');
    expect(out).toContain('href="tel:+15551234567"');
  });

  it('keeps the dir attribute (RTL content)', () => {
    const out = sanitizeHtml('<p dir="rtl">مرحبا</p>');
    expect(out).toContain('<p dir="rtl">مرحبا</p>');
  });

  it('keeps the dir attribute even with invalid values (no enum check)', () => {
    const out = sanitizeHtml('<p dir="evil">x</p>');
    expect(out).toContain('dir="evil"');
  });

  it('adds an empty alt attribute to img tags', () => {
    const out = sanitizeHtml('<img src="https://o.com/a.png">');
    expect(out).toContain('alt=""');
  });

  it('neutralizes mXSS attempts via RCDATA and foreign content', () => {
    const out = sanitizeHtml('<style>@import "evil"</style><noscript><img src="https://o.com/x.png"></noscript>');
    expect(out).not.toContain('style');
    expect(out).not.toContain('noscript');
    expect(out).not.toContain('@import');
    expect(out).not.toContain('evil');
    expect(out).not.toContain('javascript:');
  });

  it('sanitization is idempotent', () => {
    const once = sanitizeHtml('<p><b>x</b><a href="https://o.com">l</a></p>');
    expect(sanitizeHtml(once)).toBe(once);
  });

  it('extremely deep nesting never throws', () => {
    // Deep enough to prove the depth guard (MAX_DEPTH=256) protects the
    // sanitizer, while staying well under the parser/runtime stack limits.
    const hostile = '<div>'.repeat(2000);
    let out;
    expect(() => { out = sanitizeHtml(hostile); }).not.toThrow();
    expect(typeof out).toBe('string');
    expect(out).not.toContain('<script');
  });
});
