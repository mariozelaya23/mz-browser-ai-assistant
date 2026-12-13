// Page link extraction (2026-12-13): source citations need the URLs behind the
// visible text, but `innerText` drops hrefs. The content script collects a
// bounded, deduped list of http(s) links so the agent can cite direct item URLs
// (e.g., each rental listing) instead of only the search page.

import type { PageLink } from '@/types';

/** At most this many links are extracted from one page. */
export const MAX_PAGE_LINKS_EXTRACTED = 80;
/** Visible-link-text cap; longer text is truncated. */
export const MAX_LINK_TEXT_CHARS = 120;

/**
 * Collects visible-text http(s) anchors in document order. Anchors without
 * text, non-http(s) schemes (javascript:, mailto:, …), and duplicate URLs are
 * skipped; the result is capped at `limit`.
 */
export function collectPageLinks(
  root: ParentNode,
  limit: number = MAX_PAGE_LINKS_EXTRACTED,
): PageLink[] {
  const links: PageLink[] = [];
  const seen = new Set<string>();
  for (const anchor of Array.from(root.querySelectorAll<HTMLAnchorElement>('a[href]'))) {
    if (links.length >= limit) {
      break;
    }
    const url = anchor.href.trim();
    if (!/^https?:\/\//i.test(url) || seen.has(url)) {
      continue;
    }
    const text = (anchor.textContent ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_LINK_TEXT_CHARS);
    if (!text) {
      continue;
    }
    seen.add(url);
    links.push({ text, url });
  }
  return links;
}
