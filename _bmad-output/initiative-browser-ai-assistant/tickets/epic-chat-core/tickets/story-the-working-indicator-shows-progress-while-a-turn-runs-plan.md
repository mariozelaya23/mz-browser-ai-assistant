---
title: 'The working indicator shows progress while a turn runs'
type: feature
ticket: 4
created: '2026-12-11'
status: built
baseline_revision: 'ee682821afba019c0b5e848ace75b328261f52a4'
route: full
route_source: auto
risk: low
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context:
  - _bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** E01-REQ-06, INV-1

**Problem:** While a turn runs the panel shows only a static "…" bubble: no elapsed time, no indication of what the assistant is doing, and no visibility into streamed reasoning, so long tool turns look stalled.

**Approach:** The client forwards provider reasoning deltas (display-only); the agent loop and background emit additive activity events (page read, tool run, confirmation wait, model round); the panel renders an ephemeral working area with a one-second elapsed ticker, the latest activity, and streamed reasoning text until the turn ends. Reasoning and activity never enter the assistant message or persistence.

## Boundaries & Constraints

**Always:** INV-1 — keys stay local and are untouched; AD-2 — the background still owns the loop and all provider calls; AD-6 — the stored message shape stays user/assistant content only; the keepalive ping and action-log lines keep working unchanged; reasoning text is display-only and ephemeral.

**Never:** persist activity or reasoning anywhere; change the `stream_chunk`/`stream_end`/`stream_error` contract or the confirmation-gate protocol (new events are additive); change keepalive cadence or the action-log format; build Markdown rendering (story 1.5) or screenshots (story 3.3).

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| E01-REQ-06 | ELAPSED | A turn starts and stays in flight | The working area shows elapsed seconds counting up until the turn ends | No error expected |
| E01-REQ-06 | ACTIVITY_TOOL | Agent loop dispatches a tool / confirmation prompt posts | Working area shows the current activity line (tool name or confirmation wait) | No error expected |
| E01-REQ-06 | REASONING_STREAM | SSE delta carries `reasoning_content` or `reasoning` | Text streams into the working area only during the turn | No error expected |
| E01-REQ-06 | FALLBACK | Provider streams no reasoning | Elapsed time and activity lines show; no empty reasoning area renders | No error expected |
| E01-REQ-06 | EPHEMERAL | A turn with reasoning ends | Working area disappears; the assistant message (and persistence payload) excludes reasoning | No error expected |
| INV-1 | KEY_SCOPING | Source tree grepped after the build | No API-key literal in source | Any hit fails verification |

</frozen-after-approval>

## Code Map

- `lib/client.ts` — `ChatCompletionChunk.choices[].delta` (line 157) gains optional `reasoning`/`reasoning_content`; `StreamChatOptions` (135) gains `onReasoning?: (text: string) => void`; the parser (247–272) forwards non-empty string reasoning deltas. Content deltas and tool-call accumulation stay unchanged.
- `types.ts` — `BackgroundToPanel` (210) gains additive `stream_activity { activity: string }` and `stream_reasoning { delta: string }`. No `PanelToBackground` change.
- `lib/agent-loop.ts` — `AgentTurnOptions` (17) gains `onActivity?`/`onReasoning?`; emit activity before the summary pass, page extraction, each tool dispatch, each model round, and the cap answer; pass `onReasoning` into every main `streamChatCompletion` call. Never append reasoning to `assistantText` or `messages`.
- `entrypoints/background/index.ts` — `handleChatSend` posts `stream_activity`/`stream_reasoning` via its existing `post`; `requestConfirmation` (55) posts a "Waiting for confirmation…" activity before the prompt. Keepalive untouched.
- `entrypoints/sidepanel/App.tsx` — `handleMessage` (152) handles the two new events into transient state; a turn-start effect runs a 1s ticker from `streaming`; `stream_end`/`stream_error`/disconnect clear activity, reasoning, and elapsed. Replace the static "…" bubble (643–648) with a `.working-indicator` block rendered while `streaming` (beneath any partial assistant bubble). Reasoning is capped in state to the last 8000 chars.
- `entrypoints/sidepanel/style.css` — `.working-indicator`, activity/elapsed rows, and a scrollable reasoning block following the `.error-banner`/`.queue-strip` conventions.
- `lib/client.test.ts` — reasoning-delta tests beside the existing SSE tests.
- `lib/agent-loop.test.ts` — activity emission and reasoning-not-in-text tests using the existing `streamChatCompletion` mock.
- `lib/working-indicator.test.tsx` — NEW happy-dom component test (fake chrome port harness modeled on `lib/message-queue.test.tsx`; fake timers for elapsed).
- Unchanged: `lib/db.ts`, `lib/settings.ts`, `lib/summary.ts`, `lib/tools.ts`, `entrypoints/content/`, persistence path.

## Tasks & Acceptance

**Execution:**
- [x] `types.ts` + `lib/client.ts` + `lib/client.test.ts` -- additive event types, reasoning delta forwarding, tests -- E01-REQ-06 stream
- [x] `lib/agent-loop.ts` + `lib/agent-loop.test.ts` -- activity emissions, `onReasoning` pass-through, ephemerality test -- E01-REQ-06 activity/ephemeral
- [x] `entrypoints/background/index.ts` -- post activity/reasoning events; confirmation-wait activity -- E01-REQ-06 confirmation
- [x] `entrypoints/sidepanel/App.tsx` + `entrypoints/sidepanel/style.css` -- working state, ticker, render -- E01-REQ-06 elapsed/fallback
- [x] `lib/working-indicator.test.tsx` -- component tests for elapsed, activity, reasoning, fallback, hidden-on-end -- verification
- [x] Four `_local/` docs + HANDOFF -- phase-close updates -- phase rules

**Acceptance Criteria:**
- E01-REQ-06: WHEN a turn is in flight, the panel shall show elapsed seconds that increase at least once per second until the turn ends.
- E01-REQ-06: WHILE a turn is in flight, the panel shall show the latest activity (tool call, page read, model round, or confirmation wait) as an activity line.
- E01-REQ-06: IF the provider streams reasoning deltas, THEN the panel shall display the accumulated reasoning text only during the turn and never add it to the assistant message or persisted content.
- E01-REQ-06: IF no reasoning deltas stream, THEN the working area shall show elapsed time and activity with no empty reasoning area.
- WHEN typecheck, tests, and lint run, they shall pass with zero errors.
- WHEN the source is grepped for provider-key patterns, no key literal shall be found (INV-1).
- WHEN the phase closes, all four `_local/` docs shall be updated.

## Implementation Notes

- 2026-12-11 (implementer `general-fast`): landed `types.ts`, `lib/client.ts` reasoning deltas, `lib/agent-loop.ts` activity emissions, and the confirmation-wait activity in the background; hit its step cap before wiring `handleChatSend`, `App.tsx`, styles, and tests.
- 2026-12-11 (orchestrator finish): wired `onActivity`/`onReasoning` into `handleChatSend`; added the panel working state, 1s ticker effect, new port-event handlers, `.working-indicator` render and styles; added client reasoning tests, agent-loop activity/ephemerality tests, and `lib/working-indicator.test.tsx` (fake port + fake timers). Reasoning field support confirmed: `reasoning_content` (DeepSeek-style) and `reasoning` (OpenRouter-style), with `||` so an empty primary field falls through.
- Build-time open question from the story resolved: which delta field providers stream — both named fields are handled; absence falls back to elapsed + activity.
- Known nuance: "Summarizing the conversation…" is emitted before the summary pass even when the history is under threshold; it is immediately replaced by "Reading the page…", so the visible effect is a brief status transition.
- Verification green: `tsc --noEmit` clean; 213 Vitest tests (12 files; +3 client, +4 agent-loop, +4 component); ESLint clean; WXT build to `.output/chrome-mv3`; INV-1 grep no hits.
- 2026-12-11 (review patches): an approved confirmation now posts `Running <tool>…` before execution (stale-wait fix); the ARIA live region moved from the whole working indicator to the activity line only; added TEARDOWN component tests for `stream_error` and port disconnect. Re-verified green: 215 tests, typecheck, lint, build.

## Plan Change Log

## Review Triage Log

Quick lens (`explore-fast`), 2026-12-11. Verdict counts: high 0 · medium 1 · low 2 · false 2 · maybe-false 0.

| # | Finding | Verdict | Route | Evidence |
|---|---------|---------|-------|----------|
| 1 | Plan task and acceptance criterion for the four `_local/` docs are unmet because the diff touches no docs | false | reject | The docs update is the planned phase-close task (TODO.md phase rules; HANDOFF next section), scheduled after review and before the commit; a transient state during review, not a code defect. |
| 2 | Confirmation activity goes stale after approval: "Waiting for confirmation…" remains while the approved tool executes | low | patch | Verified: `dispatchTool` runs after `requestConfirmation` resolves with no new activity until the next round. Patched in `requestConfirmation.settle`: an approved decision posts `Running <tool>…` before the tool executes. |
| 3 | `role="status" aria-live="polite"` wraps the elapsed ticker and growing reasoning text, re-announcing the whole region every second/delta | medium | patch | Verified: the live region contains `.working-elapsed` (1s updates) and `.working-reasoning` (per-delta growth). Patched: the live region is now the activity line only; elapsed and reasoning are non-live. |
| 4 | No automated coverage for the background wiring and for panel clearing on `stream_error`/disconnect | low | patch | Verified the coverage gap. Added panel TEARDOWN tests for both `stream_error` and port disconnect. The background callbacks are two pass-through posts over already-tested event types; adding a background-module harness would be new test infrastructure, so that part is accepted as inspection-only. |
| 5 | The component test mutates `Element.prototype.scrollIntoView` and never restores it | false | reject | Vitest isolates test files in separate workers; the same shim is the established pattern in `lib/message-queue.test.tsx`, and happy-dom implements no real `scrollIntoView` behavior to protect. |

No intent_gap or bad_plan entries — no loopback. Patches: #2 (`entrypoints/background/index.ts`), #3 (`entrypoints/sidepanel/App.tsx`), #4 (`lib/working-indicator.test.tsx`). Full verification re-run green after patching (215 tests).

## Design Notes

- Elapsed display: `Math.floor((Date.now() - startedAt) / 1000)` rendered as `Ns`; the ticker starts when `streaming` flips true and is cleared when it flips false, on error, and on port disconnect.
- Activity strings are human-facing, not wire ids: `Summarizing the conversation…`, `Reading the page…`, `Running get_page…`, `Waiting for confirmation (navigate)…`, `Waiting for the model…`, `Writing the answer…`. The panel only displays them; no parsing.
- Reasoning field precedence: `delta.reasoning_content` (DeepSeek-style) then `delta.reasoning` (OpenRouter-style); any other shape is ignored and the fallback UI still works.
- The working indicator renders beneath the streamed assistant bubble rather than replacing it, so text and reasoning/activity are visible together; the old "…" bubble only disappears because the indicator replaces its empty state.
- The reasoning string is capped at the last 8000 characters by `setReasoning((prev) => (prev + delta).slice(-8000))` to bound memory in a long reasoning turn.

## Verification

**Commands:**
- `npx tsc --noEmit` -- expected: zero type errors
- `npm test` -- expected: all Vitest tests pass (existing 202 + 13 new = 215)
- `npm run lint` -- expected: zero lint errors
- `npm run build` -- expected: `.output/chrome-mv3` builds without errors
- `git grep --untracked -nE "oc_sk_[A-Za-z0-9]+|sk-or-[A-Za-z0-9]+"` -- expected: no output (INV-1)

**Manual checks (optional, hitl — user performs):**
- Load unpacked with a reasoning-capable model: the working area streams thinking text with elapsed time; a non-reasoning model shows elapsed time and activity lines.
