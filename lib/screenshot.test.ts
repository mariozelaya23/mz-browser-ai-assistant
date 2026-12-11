// Vitest coverage for active-tab screenshot capture (story 3.3, E03-REQ-11):
// the INV-4 guard runs before the browser capture API, the JPEG options are
// fixed, and a non-image result is rejected.

import { describe, expect, it, vi } from 'vitest';
import { captureActiveTab, SCREENSHOT_QUALITY, type ScreenshotApi } from '@/lib/screenshot';

const DATA_URL = 'data:image/jpeg;base64,AAAA';

function makeApi(overrides?: Partial<ScreenshotApi>): ScreenshotApi {
  return {
    query: vi.fn(async () => [{ id: 1, windowId: 7, url: 'https://example.com/page' }]),
    capture: vi.fn(async () => DATA_URL),
    ...overrides,
  };
}

describe('captureActiveTab (E03-REQ-11)', () => {
  it('captures the active tab with JPEG quality options', async () => {
    const api = makeApi();

    await expect(captureActiveTab(api)).resolves.toBe(DATA_URL);

    expect(api.capture).toHaveBeenCalledWith(7, {
      format: 'jpeg',
      quality: SCREENSHOT_QUALITY,
    });
  });

  it('refuses a browser-internal active page before any capture (INV-4)', async () => {
    const api = makeApi({
      query: vi.fn(async () => [{ id: 1, windowId: 7, url: 'chrome://settings/' }]),
    });

    await expect(captureActiveTab(api)).rejects.toThrow(/browser-internal or unavailable/);
    expect(api.capture).not.toHaveBeenCalled();
  });

  it('refuses a non-http(s) active page such as a local file before capture', async () => {
    const api = makeApi({
      query: vi.fn(async () => [{ id: 1, windowId: 7, url: 'file:///C:/secret.txt' }]),
    });

    await expect(captureActiveTab(api)).rejects.toThrow(/browser-internal or unavailable/);
    expect(api.capture).not.toHaveBeenCalled();
  });

  it('refuses a missing active tab before any capture', async () => {
    const api = makeApi({ query: vi.fn(async () => []) });

    await expect(captureActiveTab(api)).rejects.toThrow(/browser-internal or unavailable/);
    expect(api.capture).not.toHaveBeenCalled();
  });

  it('rejects a capture that returns no image data', async () => {
    const api = makeApi({ capture: vi.fn(async () => 'not-an-image') });

    await expect(captureActiveTab(api)).rejects.toThrow(/returned no image/);
  });
});
