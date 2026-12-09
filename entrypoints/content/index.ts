// Content-script skeleton: no page access. Story 2.1 (page reading) owns every
// behavior here; epic 3 extends it with gated actions. It never contacts
// providers and never talks to the side panel directly.

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_idle',
  main() {
    // Intentionally empty — page access arrives with story 2.1.
  },
});
