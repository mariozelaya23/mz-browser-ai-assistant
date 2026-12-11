// Vitest coverage for the shared http(s)-only URL guard (story 1.5, E01-REQ-07
// UNSAFE_LINK): the same predicate the renderer and the background rely on.

import { describe, expect, it, vi } from 'vitest';
import { isHttpUrl, openHttpLink } from '@/lib/links';

describe('isHttpUrl (E01-REQ-07 UNSAFE_LINK)', () => {
  it('accepts absolute http and https URLs', () => {
    expect(isHttpUrl('http://example.com')).toBe(true);
    expect(isHttpUrl('https://example.com/path?q=1#frag')).toBe(true);
    expect(isHttpUrl('HTTPS://EXAMPLE.COM')).toBe(true);
    expect(isHttpUrl('https://localhost:3000/x')).toBe(true);
  });

  it('rejects javascript: and other dangerous schemes', () => {
    expect(isHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isHttpUrl('JaVaScRiPt:alert(1)')).toBe(false);
    expect(isHttpUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isHttpUrl('file:///C:/Windows')).toBe(false);
    expect(isHttpUrl('mailto:someone@example.com')).toBe(false);
    expect(isHttpUrl('ftp://example.com/file')).toBe(false);
    expect(isHttpUrl('chrome://settings')).toBe(false);
  });

  it('rejects relative paths, empty strings, and non-strings', () => {
    expect(isHttpUrl('example.com')).toBe(false);
    expect(isHttpUrl('/relative/path')).toBe(false);
    expect(isHttpUrl('//example.com')).toBe(false);
    expect(isHttpUrl('')).toBe(false);
    expect(isHttpUrl(null)).toBe(false);
    expect(isHttpUrl(undefined)).toBe(false);
    expect(isHttpUrl(42)).toBe(false);
    expect(isHttpUrl({ href: 'https://example.com' })).toBe(false);
  });
});

describe('openHttpLink (story 1.5 background policy)', () => {
  it('opens an http(s) target through the injected opener', async () => {
    const open = vi.fn(async () => undefined);

    await expect(openHttpLink('https://example.com/docs', open)).resolves.toBe(true);

    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith('https://example.com/docs');
  });

  it('refuses a non-http(s) target without calling the opener', async () => {
    const open = vi.fn(async () => undefined);

    await expect(openHttpLink('javascript:alert(1)', open)).resolves.toBe(false);

    expect(open).not.toHaveBeenCalled();
  });

  it('reports failure when the opener rejects', async () => {
    const open = vi.fn(async () => {
      throw new Error('tabs unavailable');
    });

    await expect(openHttpLink('https://example.com', open)).resolves.toBe(false);
  });
});
