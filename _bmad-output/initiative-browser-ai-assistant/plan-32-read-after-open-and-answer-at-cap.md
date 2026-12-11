---
title: 'Read freshly opened tabs reliably and answer when the tool cap is hit'
type: bugfix
ticket: ''
created: '2026-12-11'
status: built
baseline_revision: '850ec225fe88ed2c537edf9760df6a7820b94179'
route: oneshot
route_source: auto
risk: medium
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context: ['lib/agent-loop.ts', 'lib/agent-loop.test.ts', 'entrypoints/background/index.ts']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Live testing (2026-12-11) hit the 10-call cap again: the transcript showed only 4
mutating actions but the cap at 10, so the model was spending the invisible calls on `get_page`
(read-only, no action log). Two causes compounded it. (1) `get_page` right after `open_tab` /
`web_search` / `navigate` raced the page load: the content script was not injected yet, so extraction
returned "unavailable" and the model retried or re-searched. (2) When the cap was reached, the loop
stopped on the note alone — it never asked the model to answer from what it had gathered, so the turn
ended with no answer.

**Approach:** (1) In the background, when the active tab is still `status: 'loading'`, wait for it to
reach `complete` (with a short content-script settle and a timeout) before extracting, so `get_page`
reads a just-opened tab instead of returning "unavailable". (2) In the agent loop, when a requested
call would exceed the cap, pair each skipped call with a "skipped" tool result (keeping the message
list valid), then make one final tools-disabled provider round so the model answers from the results
gathered so far; the partial-results note now trails the answer.

**Success signal:** Unit tests cover the final tools-disabled answer round at the cap; the existing
cap tests still assert a completed turn; the full suite is green. Remaining hitl: a live re-test.

</frozen-after-approval>

## Implementation Notes

- 2026-12-11: `entrypoints/background/index.ts` gained `waitForTabLoad` (polls `chrome.tabs.get` for
  `status: 'complete'`, ~15s cap, 300ms settle for the document_idle content script) and
  `extractActivePage` now waits when the active tab reports `loading`. `lib/agent-loop.ts` pushes a
  "Skipped: …limit reached…" tool result for each over-cap call and, when capped, streams one final
  answer with `tools` omitted; `partialResultsNote` is reworded to trail the answer. Tests updated
  (round counts) and one added.
- Why both halves: the wait makes reads reliable; the final round guarantees an answer even when a
  hard research task genuinely exceeds the cap (E02-REQ-07 keeps it a completed turn, not an error).
- `budget.maxToolCalls` stays the settings-driven guard (default 10); users can raise it in Settings
  for heavier research.
- Verified green: typecheck, 201 Vitest tests (one new), ESLint, `wxt build`.

## Plan Change Log

## Review Triage Log

- **Final round could error and drop the partial note** — self-reviewed, accepted: a provider failure
  in the final round fails the turn like any other round (failed turns persist nothing by design,
  story 1.1); the note is not persisted separately. No regression versus the prior behavior.
- **Skipped tool results reach the provider** — verified: each is a normal `role: 'tool'` result with a
  matching `tool_call_id`, so the assistant `tool_calls`/tool pairing stays valid for the final round.
- **Wait could stall a turn** — verified: capped at 15s and only when `status === 'loading'`; a loaded
  tab (the common case at turn start) extracts immediately, and polling API calls keep the MV3 worker
  awake within the 10-minute turn cap.

## Verification

**Commands:**
- `npx vitest run lib/agent-loop.test.ts` -- expected: pass (incl. the new final-answer test)
- `npx tsc --noEmit` -- expected: clean
- `npm test` -- expected: full suite green (201)
- `npm run lint` -- expected: clean
- `npm run build` -- expected: clean build to `.output/chrome-mv3`
