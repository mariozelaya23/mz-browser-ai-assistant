// Page reader (AD-2): the content script only reads the DOM and answers
// page_extract requests from the background. It never contacts providers and
// never talks to the side panel directly; story 2.1 owns all behavior here and
// epic 3 extends it with gated actions.

import type { BackgroundToContent, ContentToBackground, PageExtraction } from '@/types';

/** Safety valve on extraction size; token-budget truncation is story 2.2 (E02-REQ-04). */
const MAX_PAGE_TEXT_CHARS = 20000;

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_idle',
  main() {
    chrome.runtime.onMessage.addListener(
      (message: BackgroundToContent, _sender, sendResponse) => {
        if (message?.type !== 'page_extract') {
          return false;
        }
        try {
          const extraction: PageExtraction = {
            title: document.title,
            url: location.href,
            text: (document.body?.innerText ?? '').slice(0, MAX_PAGE_TEXT_CHARS),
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
      },
    );
  },
});
