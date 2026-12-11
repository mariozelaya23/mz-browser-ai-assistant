---
title: 'Teach the model that opened tabs become active and are read with get_page'
type: bugfix
ticket: ''
created: '2026-12-11'
status: built
baseline_revision: 'ba436dc894077da70b4f8e373f26baec268601f6'
route: oneshot
route_source: auto
risk: low
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context: ['lib/context.ts', 'lib/context.test.ts', 'lib/tools.ts', 'entrypoints/background/index.ts']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Live testing (2026-12-11, after fix #30) showed a research-style turn burning all 10
tool calls on repeated `web_search`/`open_tab` calls and ending on the partial-results cap without
an answer. The capability exists — `openTab` creates the tab with `active: true`
(`entrypoints/background/index.ts:113`) and `get_page` reads the active tab — but neither the system
prompt nor the tool descriptions said so, so the model never called `get_page` after opening a page
and kept re-searching instead.

**Approach:** Add one system-prompt sentence stating that navigate/open_tab/web_search make the
resulting page the active tab, that `get_page` must be called to read it, and that the model should
search once and answer once it has enough information; clarify the `get_page`, `open_tab`, and
`web_search` tool descriptions the same way. No code behavior changes — prompt and description text
only (plus a test pinning the wording).

**Success signal:** `lib/context.test.ts` pins the tab-flow guidance; the full check suite is green.
The remaining hitl is a live re-test of a search-style request.

</frozen-after-approval>

## Implementation Notes

- 2026-12-11: added the tab-flow sentence to `SYSTEM_PROMPT` (`lib/context.ts`) and updated the
  `get_page`/`open_tab`/`web_search` descriptions (`lib/tools.ts`); added one assertion block in
  `lib/context.test.ts`. Behavior code (gate, dispatch, tab ops) untouched.
- Root cause read from the live transcript: repeated `web_search` lines with `opened … in a new tab`,
  then `[Stopped: reached the maximum of 10 tool calls …]`. The model can read any opened tab via
  `get_page`; it just was never told.
- Residual: if a task still needs more than 10 calls, `budget.maxToolCalls` is settings-driven.
- Verified green: typecheck, 200 Vitest tests, lint, `wxt build`.

## Plan Change Log

## Review Triage Log

- **Prompt could push the model to read on every turn** — self-reviewed, acceptable: the sentence
  scopes `get_page` to after navigate/open_tab/web_search and to "when the answer needs page
  content"; it does not require a read when the trailing page block already answers.
- **Description duplication with the prompt** — self-reviewed, intentional: the registry descriptions
  are what the model sees per tool and are the more reliable place to state the follow-up; the prompt
  sentence reinforces the ordering. Both are short and non-contradictory.

## Verification

**Commands:**
- `npx vitest run lib/context.test.ts lib/tools.test.ts` -- expected: pass
- `npx tsc --noEmit` -- expected: clean
- `npm test` -- expected: full suite green (200)
- `npm run lint` -- expected: clean
- `npm run build` -- expected: clean build to `.output/chrome-mv3`
