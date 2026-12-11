// Shared http(s)-only URL guard (story 1.5, E01-REQ-07): used by the panel's
// Markdown renderer to decide whether a link is clickable, and re-checked by
// the background before `chrome.tabs.create` (defense in depth).

/**
 * True only when `value` is a string that parses as an absolute URL with an
 * `http:` or `https:` protocol. Everything else — javascript:, data:, file:,
 * mailto:, relative paths, empty strings, non-strings — is refused.
 */
export function isHttpUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value === '') {
    return false;
  }
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Opens one http(s) link through the injected opener (story 1.5): the guard is
 * re-applied here so the background never hands a non-http(s) target to
 * `chrome.tabs.create`. Resolves false for refused targets and opener failures.
 */
export async function openHttpLink(
  value: unknown,
  open: (url: string) => Promise<unknown>,
): Promise<boolean> {
  if (!isHttpUrl(value)) {
    return false;
  }
  try {
    await open(value);
    return true;
  } catch {
    return false;
  }
}
