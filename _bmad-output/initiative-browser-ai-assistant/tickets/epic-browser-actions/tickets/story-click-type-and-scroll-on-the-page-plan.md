---
title: 'Click, type, and scroll on the page'
type: feature
ticket: 2
created: '2026-12-10'
status: built
baseline_revision: 'a924f285672c285823c2a729b75ad492355f6f5b'
route: full
route_source: auto
risk: medium
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context:
  - _bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md
  - _local/ARCHITECTURE.md
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** E03-REQ-07, E03-REQ-08, INV-2, INV-4, OKR-3

**Problem:** The assistant can read pages and move tabs but has no hands on the page: it cannot click, type, or scroll. The model only sees page innerText, so targets must be resolvable from visible text, not DOM knowledge it lacks.

**Approach:** A content-script actor (pure DOM functions in `lib/page-actor.ts`) resolves text-described targets and dispatches synthetic click/type/scroll events. Three registry tools — `click`, `type`, `scroll`, all `mutates: true`, category `page-actions` — run through the existing validate → gate → execute → log dispatch unchanged, activating the story-3.4 auto-approve category.

## Boundaries & Constraints

**Always:** INV-2 — the gate is enforced in background dispatch (AD-4); `page-actions` auto-approve skips the prompt only while the gate is ON and logs `auto-approved`; declines are recorded and the turn continues. INV-4 — the background refuses before any content-script message when the active tab is browser-internal, unavailable, or unparseable. The story-3.1 gate/log machinery, the page reader, and the `page_extract` protocol stay unchanged; log format `[Action] tool → target — outcome` stays; fail-closed confirms stay; results echo only model-supplied target text and static wording, so no page-derived text enters context unwrapped (AD-3); error envelopes keep `{ step, message }`; keys stay local (INV-1).

**Never:** build `screenshot` (story 3.3); change the reader or `page_extract` protocol; change gate semantics or log format; persist tool calls/results or touch the Dexie schema; add runtime dependencies (happy-dom is a dev-only test double); gate read-only tools; let the panel decide beyond rendering/answering prompts; add API-key literals.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| E03-REQ-07 | CLICK | Gate ON, `click { target: "Sign in" }` | Prompt shows tool, target, category `page-actions`; confirm → content script resolves the element by text and dispatches a click event; `[Action] click → … — done: …` streams and persists | Decline → no event, decline logged, fed back; not found → TARGET_NOT_FOUND |
| E03-REQ-07 | TYPE | Gated `type { target: "search box", value: "hello" }` | Resolved input gets the value via focus + native setter + `input`/`change` events; action logged | Decline → never types; not found → no value set |
| E03-REQ-08 | SCROLL | Gated `scroll { direction, amount?, target? }` | No target: window scrolls by the amount (default 600px, clamp 100–5000); `top`/`bottom` jump to ends; with target: element scrolled into view; action logged | Bad direction/amount → validation error before prompting, nothing dispatched |
| E03-REQ-07 | TARGET_NOT_FOUND | No visible interactive element matches the text | Actor dispatches nothing; model receives a not-found result naming the target; log records the failure reason | Negative test: no event dispatched, turn continues |
| INV-4 | BLOCKED_PAGE | Active tab browser-internal, missing, or unparseable | Refused before any content-script message; refusal reason reported to the model and logged | No-receiver/timeout → "page did not respond"; turn continues |
| INV-2 | GATE_OFF_OR_APPROVED | Gate OFF, or `page-actions` approved with gate ON | Executes unprompted; GATE_OFF logs `done`, approved logs `auto-approved` | Navigation/search approvals never skip page tools and vice versa |

</frozen-after-approval>

## Code Map

- `types.ts` -- `BackgroundToContent` (:231) / `ContentToBackground` (:234): add `page_action` request + `page_action_result` / `page_action_error`; new shared `PageActionRequest` (`click`/`type`/`scroll`) and `PageActionResult { ok, message }`.
- `lib/page-actor.ts` (new) -- `performPageAction(root, action)` + internal resolvers (candidates, text/label/placeholder matching, visibility, event dispatch). Imported by the content script; unit-tested under happy-dom (vitest `include` is `lib/**`, environment `node`).
- `lib/tools.ts` -- registry (:97); `ToolContext` (:26) gains `pageActions?: PageActionOperations { run(action): Promise<PageActionResult> }`; `ToolDefinition` (:79) gains `needs?: 'tabs' | 'pageActions'`; the dispatch mutates guard (:377) checks the tool's required dependency before the gate (tab tools keep their current message). Three tools: schema, `validate`, `target`, `execute` — executor throws on `ok: false` so the existing catch yields `Error: tool execution failed (reason)` + `failed:` log. `requirePageActions` mirrors `requireTabs` (:280).
- `lib/agent-loop.ts` -- `AgentTurnOptions` (:17) gains `pageActions?`, forwarded into the dispatch context (:101).
- `entrypoints/content/index.ts` -- handle `page_action` via `performPageAction(document, action)`, reply `page_action_result` / `page_action_error` with the requestId; `page_extract` untouched.
- `entrypoints/background/index.ts` -- `runPageAction` + `requestPageAction` mirroring `extractActivePage` / `requestPageExtraction` (:275–322): active-tab query, `isBlockedPageUrl` refusal, 10s timeout, requestId matching; wire `pageActions` into `runAgentTurn` (:220). `requestPageExtraction` stays as-is.
- `lib/context.ts` -- `SYSTEM_PROMPT` (:9): name click/type/scroll in the mutating-tools sentence; add one sentence that click/type targets match visible text, labels, placeholders.
- Tests -- `lib/page-actor.test.ts` (new, `// @vitest-environment happy-dom`); `lib/tools.test.ts`; `lib/agent-loop.test.ts`; `lib/context.test.ts`.

## Tasks & Acceptance

**Execution:**
- [x] `types.ts` -- add `PageActionRequest` / `PageActionResult` + the three protocol variants
- [x] `lib/page-actor.ts` + `lib/page-actor.test.ts` -- actor: resolution, click/type/scroll dispatch, not-found, clamping, visibility
- [x] `lib/tools.ts` -- `needs` field, `pageActions` context, `click`/`type`/`scroll` with correct `mutates`/`category`/schema/target/execute`
- [x] `lib/agent-loop.ts` -- inject and forward `pageActions`
- [x] `entrypoints/content/index.ts` -- `page_action` handler over the actor; reader untouched
- [x] `entrypoints/background/index.ts` -- blocked-page refusal, tab messaging with timeout, wiring into the turn
- [x] `lib/context.ts` -- system-prompt update (+ `lib/context.test.ts`)
- [x] `lib/tools.test.ts` + `lib/agent-loop.test.ts` -- gate confirm/decline/off, page-actions auto-approve + category isolation, TARGET_NOT_FOUND, BLOCKED_PAGE, log lines
- [x] dev-dep `happy-dom` installed; resolved version pinned in arch spine §Stack (fake-indexeddb precedent)

**Acceptance Criteria:**
- E03-REQ-07: WHEN the model requests click or type, the content script shall dispatch the matching synthetic event on the resolved element (unit-tested at actor and tool layers).
- E03-REQ-08: WHEN the model requests scroll, the content script shall scroll the page or the resolved element by the requested amount (unit-tested).
- OKR-3 Passable: each of click, type, scroll executes only after confirmation when the gate is ON; a decline is recorded without execution (unit-tested via the shared gate path).
- OKR-3 Good: `page-actions` auto-approve runs the tools unprompted and logs them as auto-approved while other categories still prompt (unit-tested).

## Implementation Notes

- 2026-12-10: built via full-route dispatch to a `general-fast` subagent (happy-dom install, `types.ts`, `lib/page-actor.ts`, content-script handler, partial `lib/tools.ts`); the subagent hit its step cap, and the coordinating session finished the rest from this plan (registry entries + dispatch guard, agent-loop plumbing, background request path, system prompt, all test updates, arch-spine pin) and ran verification.
- Files touched: `types.ts` (`PageActionRequest`/`PageActionResult`, `page_action` protocol variants), `lib/page-actor.ts` (new actor), `lib/tools.ts` (`needs`, `pageActions`, three tools, `requirePageActions`, `runPageActionRequest`, `asTextTarget`, per-tool dispatch guard), `lib/agent-loop.ts` (option + forward), `entrypoints/content/index.ts` (`page_action` handler; reader untouched), `entrypoints/background/index.ts` (`runPageAction`/`requestPageAction`/`isPageActionResult`, wiring), `lib/context.ts` (prompt), tests (`lib/page-actor.test.ts` new — 20 tests under happy-dom; `lib/tools.test.ts`, `lib/agent-loop.test.ts`, `lib/context.test.ts` updated), `package.json` (happy-dom ^21.0.4 dev), arch spine §Stack pin.
- Decisions & surprises: (1) the happy-dom tests caught a real resolution bug — a `<label for>` matched by its text precedes its input in document order, so `type` resolved to the label; the actor now follows a matched label to its control (`for` → `getElementById`, else nested control) for type targets only. (2) Visibility is inline-style-first (`hidden`, `aria-hidden`, inline display/visibility) with computed style as a secondary real-DOM check, so the double exercises it. (3) Two typecheck fixes in the subagent's actor code (`isContentEditable` needs an `instanceof HTMLElement` guard; a no-op `best !== 0` comparison removed). (4) The pre-existing unknown-tool test used `click` as its example — switched to `fly` since `click` is now registered. (5) `package-lock.json` (happy-dom addition) was excluded from the review diff as noise.
- Verification (2026-12-10): `npm run typecheck` clean; `npm test` 185/185 passed (10 files); `npm run lint` clean; `npm run build` produced `.output/chrome-mv3`; INV-1 grep clean. Matrix audit: all six I/O rows covered by ran-and-passed tests; the BLOCKED_PAGE "before any content-script message" ordering is structural in `runPageAction` (early return before `requestPageAction`) — `isBlockedPageUrl` is unit-tested in `context.test.ts` and the background chrome wiring follows the 2.1/3.1 manual-demo precedent.
- Review patches (coordinating session; the step-03 implementation subagent hit its step cap and could not be re-engaged, so the patches were applied directly per the fallback clause): hidden-ancestor visibility walk + type-control visibility check (finding 1), deepest-exact-match resolution (finding 4), clamped scroll amount in the confirmation target (finding 3), honest click/type schema descriptions (finding 2); 4 tests added. Re-verification after patching: typecheck clean, 189/189 tests (10 files), lint clean, build → `.output/chrome-mv3`, INV-1 grep clean.
- Clarification on the lockfile note above: the step-03 diff excluded `package-lock.json` (happy-dom addition only); the step-04 review diff re-staged all changes per its rule, so the lockfile additions appear there.

## Plan Change Log

## Review Triage Log

Quick lens (1 pass, `review_loop_iteration: 0`). 7 findings: 3 medium, 2 low, 2 false.

- **Finding 1 — visibility check ignores hidden ancestors** (`lib/page-actor.ts`): verdict **medium**. Real: computed `display` is not inherited, so links inside `display:none`/`hidden`/`aria-hidden` subtrees passed the self-only check; the actor reported success for actions on hidden elements, and `type` could write a hidden field behind a visible label. Route **patch**: `isVisibleElement` walks every ancestor (attributes, inline style, computed style) and `type` re-checks the followed control's visibility; hidden-ancestor and hidden-field-behind-label tests added.
- **Finding 2 — schema promises "nearby descriptive text" the resolver never uses** (`lib/tools.ts`): verdict **low**. Real but mild: `candidateTexts` has no sibling-text matching, so the descriptions steered the model toward avoidable not-founds. Route **patch**: click/type descriptions and target parameters now promise only visible text, labels, placeholders, and accessible names — what the resolver matches.
- **Finding 3 — scroll target/log reports the unclamped amount** (`lib/tools.ts`): verdict **medium**. Real: the prompt and log could say "down by 50px" while the actor executed 100px (and a negative amount became +100), misrepresenting a gated action. Route **patch**: `clampScrollAmount` is exported from the actor and `scroll.target` formats the clamped value; test added.
- **Finding 4 — a role-bearing wrapper wins an exact match over its inner control** (`lib/page-actor.ts`): verdict **medium**. Real: `<div role="navigation"><a>Sign in</a></div>` resolved to the wrapper (aggregated textContent, first in document order), dispatching on a non-activatable container while reporting success. Route **patch**: exact matches now prefer the deepest element; test added asserting the click lands on the inner link.
- **Finding 5 — `_local/ARCHITECTURE.md` stale ("inert until 3.2")**: verdict **low**. Real but transient: the phase's own docs step resolves it, and the 3.1/3.4 commits carried all four `_local/` docs. Route **patch** (phase docs step): update all four `_local/` docs as part of this story's commit.
- **Finding 6 — Implementation Notes say the lockfile was excluded but the review diff includes it**: verdict **false**. The note describes the step-03 staging decision as made; step-04 re-staged all changes per its own rule. No code or claim affected; a clarification is appended to Implementation Notes.
- **Finding 7 — contenteditable typing fires `input` but not `change`**: verdict **false**. The frozen TYPE row's "native setter + `input`/`change`" describes the form-field path, implemented exactly and asserted by tests; contenteditable is a supplementary capability governed by Design Notes (set text + `input`), where `change` has no defined semantics.

No deferrals: every real finding patched in this change.

## Design Notes

- **Text-first resolution because the model only sees innerText.** Candidates: `a, button, input, select, textarea, summary, label, [role], [onclick], [contenteditable]`. Match the normalized description against textContent, aria-label, placeholder, associated label, title; exact > prefix > contains; first visible match in document order. Visibility is attribute-based (`hidden`, `aria-hidden`, `display/visibility: none`) so the DOM double can test it; geometry checks deferred.
- **Events:** click = focus + `MouseEvent('click', { bubbles, cancelable })`; type = focus + native value setter (React-compatible) + `input`/`change`; contenteditable = set text + `input`; scroll = `window.scrollBy/scrollTo` (default 600px, clamp 100–5000), element target = `scrollIntoView({ block: 'center' })`. Synthetic-event resistance on some sites is the accepted MVP limitation (ticket Notes / FOLLOWUP #7).
- **Outcome mapping reuses dispatch:** the executor throws on `!ok`, so not-found and blocked-page cases flow through the existing catch into `Error: tool execution failed (reason)` + `[Action] … — failed: reason`. No new dispatch semantics; wording makes refusals explicit.
- **`needs: 'tabs' | 'pageActions'`** replaces the blanket `!ctx.tabs` guard with a per-tool pre-gate availability check (no test asserts the old message; tab-tool wording preserved).
- **happy-dom is dev-only** (actor test double, like fake-indexeddb in story 1.2); the runtime bundle is unchanged.

## Verification

**Commands:**
- `npm run typecheck` -- expected: no errors
- `npm test` -- expected: all Vitest tests pass, including the new actor + tool coverage
- `npm run lint` -- expected: clean
- `npm run build` -- expected: `.output/chrome-mv3` produced
- INV-1 grep -- expected: no provider-key literals in application code

**Manual checks (recommended; ticket hitl is false — unit tests carry acceptance):**
- Load unpacked with a real key, gate ON: gated click / type / scroll on a test page each prompt, execute after Confirm, and log; a decline logs without acting; `chrome://` reports unavailable; Page-actions auto-approve runs them unprompted as `auto-approved`