// Active-tab screenshot capture (story 3.3, E03-REQ-11): the guard runs before
// the browser API so browser-internal/unavailable pages are refused (INV-4),
// and the API is injected so the policy and options are unit-testable.

import { isBlockedPageUrl } from '@/lib/context';
import { isHttpUrl } from '@/lib/links';

/** Minimal capture surface, injected by the background (or a test double). */
export interface ScreenshotApi {
  /** Query the active tab in the last focused window. */
  query(): Promise<Array<{ id?: number; windowId?: number; url?: string }>>;
  /** Capture the visible tab of one window as a data URL. */
  capture(windowId: number, options: { format: 'jpeg' | 'png'; quality?: number }): Promise<string>;
}

/** JPEG quality keeps screenshot data URLs modest in the model context. */
export const SCREENSHOT_QUALITY = 70;

/**
 * Captures the visible active tab. Rejects for a missing tab, a missing
 * window/url, or a browser-internal/blocked page before any capture call, and
 * for a capture that returns no image data.
 */
export async function captureActiveTab(api: ScreenshotApi): Promise<string> {
  const [tab] = await api.query();
  if (
    typeof tab?.id !== 'number' ||
    typeof tab.windowId !== 'number' ||
    !tab.url ||
    isBlockedPageUrl(tab.url) ||
    !isHttpUrl(tab.url)
  ) {
    throw new Error('the active page is browser-internal or unavailable — screenshots are refused');
  }
  const dataUrl = await api.capture(tab.windowId, {
    format: 'jpeg',
    quality: SCREENSHOT_QUALITY,
  });
  if (!dataUrl.startsWith('data:image/')) {
    throw new Error('the screenshot capture returned no image');
  }
  return dataUrl;
}
