// Content script (AD-2): reads the DOM for page_extract requests and performs
// gated page actions (story 3.2) via the pure actor in `lib/page-actor.ts`. It
// never contacts providers and never talks to the side panel directly.

import { performPageAction } from '@/lib/page-actor';
import { collectPageLinks } from '@/lib/page-links';
import type { BackgroundToContent, ContentToBackground, PageExtraction } from '@/types';

/**
 * Safety valve on pathological pages only: 40k chars ≈ 10k tokens sits above the
 * default `budget.pageTokens` (8k tokens), so the settings budget is the
 * effective control and truncation happens in the background wrapper (E02-REQ-04).
 */
const MAX_PAGE_TEXT_CHARS = 40000;

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_idle',
  main() {
    chrome.runtime.onMessage.addListener(
      (message: BackgroundToContent, _sender, sendResponse) => {
        if (message?.type === 'page_extract') {
          try {
            const extraction: PageExtraction = {
              title: document.title,
              url: location.href,
              text: (document.body?.innerText ?? '').slice(0, MAX_PAGE_TEXT_CHARS),
              links: collectPageLinks(document),
            };
            const response: ContentToBackground = {
              type: 'page_extract_result',
              requestId: message.requestId,
              extraction,
            };
            sendResponse(response);
          } catch {
            sendResponse({ type: 'page_extract_error', requestId: message.requestId });
          }
          return false; // Synchronous response; no async channel needed.
        }
        if (message?.type === 'page_action') {
          void performPageAction(document, message.action)
            .then((result) => {
              const response: ContentToBackground = {
                type: 'page_action_result',
                requestId: message.requestId,
                result,
              };
              sendResponse(response);
            })
            .catch((error: unknown) => {
              const response: ContentToBackground = {
                type: 'page_action_error',
                requestId: message.requestId,
                message: error instanceof Error ? error.message : 'the page action failed',
              };
              sendResponse(response);
            });
          return true; // Keep the message channel open for the async response.
        }
        return false;
      },
    );
  },
});
