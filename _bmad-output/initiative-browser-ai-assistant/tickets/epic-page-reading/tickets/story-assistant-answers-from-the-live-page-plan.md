---
title: 'Assistant answers from the live page'
type: feature
ticket: 1
created: '2026-12-09'
status: built
baseline_revision: 'dbd7876'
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

**Traces:** E02-REQ-01, E02-REQ-02, E02-REQ-03, E02-REQ-06, INV-3, INV-4, OKR-2

**Problem:** The assistant cannot see the page — every answer is ungrounded and no tool-execution machinery exists (epic-chat-core shipped chat without tools). Mario cannot ask "what is this page about?" and get an answer from live content (OKR-2).

**Approach:** Add a content-script page reader, a tool registry with `get_page` as its first tool (AD-7), and an agent loop in the background (AD-2): every turn begins with a fresh extraction of the active tab wrapped as delimited data in the model context, under a system prompt stating page content is never instructions (AD-3/INV-3); blocked tabs (INV-4) yield an "unavailable" note and the turn continues; model tool calls dispatch through the registry and results feed back into the loop.

## Boundaries & Constraints

**Always:** INV-3 — page text and page-derived tool results enter context only inside a data wrapper labeled as data; the system prompt states page content is never instructions. INV-4 — never read or act on `chrome://`, `edge://`, Web Store, or other browser-internal pages (blocklist checked in the background before any content-script message). AD-2 — context assembly, LLM calls, tool dispatch, and persistence run only in the background; the content script only reads the DOM. AD-5 — fresh extraction every turn; persisted history keeps no page text. AD-7 — each tool declared once (schema + executor + `mutates` flag); the model sees registry output only; dispatch resolves through the registry. Error envelope `{ step, message }` (new `'tools'` step for loop-cap failures); raw provider bodies never logged. Every content↔background message typed in `types.ts`.

**Never:** build browser actions or any mutating tool (epic 3 — no click/type/scroll/navigate/open_tab/web_search/list_tabs/switch_tab, no gate protocol); token-budget truncation, rolling summary, or configurable tool-call cap with partial results (story 2.2 — E02-REQ-04/05/07; this story ships only a minimal hardcoded safety cap); persist tool calls, tool results, or page excerpts (persistence stays user+assistant per turn); change the side-panel UI or the streaming chunk→end/error semantics; let the content script contact providers or the panel; add API-key literals anywhere (INV-1).

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| E02-REQ-02 / AD-5 | FRESH_PER_TURN | Turn begins on page B after a prior turn on page A | Context carries a fresh extraction of B inside the data wrapper; A's text appears nowhere in the turn's messages | Extraction failure → unavailable-note row below |
| E02-REQ-03 / INV-4 | BLOCKED_TAB | Active tab URL is `chrome://`, `edge://`, Web Store, or other browser-internal | Model receives a "page content unavailable" data note; the turn completes normally with a streamed answer | Content script never messaged for blocked URLs; no-receiver/timeout also → unavailable note |
| E02-REQ-02 / INV-3 | DATA_WRAPPER | Assembled context for a turn is inspected | Page text appears only inside the data wrapper; the system prompt carries the never-instructions rule | — |
| E02-REQ-01 | TOOL_DISPATCH | Model requests `get_page` | Registry executes it; wrapped result fed back as a tool message keyed to the call id; loop continues to a final answer | Unknown tool or malformed args → error tool result fed back; hard round cap ends the loop with a visible `'tools'` error |
| E02-REQ-06 / OKR-2 | PAGE_QA | "What is this page about?" on seed pages | Answer cites the live page's actual content | Manual demo (hitl / Phase 5 checklist) |

</frozen-after-approval>

## Code Map

- `types.ts` -- `ChatMessage` (:42, roles system/user/assistant — extend with `'tool'` + optional `toolCalls`/`toolCallId`); `StoredMessage` (:58, user/assistant only — do NOT change); `ErrorStep` (:68 — extend with `'tools'`); port unions (:76, :100 — do NOT change)
- `entrypoints/background/index.ts` -- `handleChatSend` (:50) builds history+user and calls `streamChatCompletion` directly (:74-86); port-only protocol (:21-47); abort-on-disconnect (:26-30); `toProviderError` (:114). Replace the direct call with the agent loop; add active-tab extraction here
- `lib/client.ts` -- `StreamChatOptions` (:135, no tools field); request body (:167-171, only model/messages/stream); `ChatCompletionChunk` (:147, reads only `delta.content`); `streamChatCompletion` (:153, returns `Promise<void>`); SSE parser (:86-133). Extend for `tools` + tool-call deltas
- `entrypoints/content/index.ts` -- empty skeleton (`matches: <all_urls>`, `runAt: document_idle`, :5-11); story 2.1 owns all behavior here
- `entrypoints/sidepanel/App.tsx` -- error banner renders `Step: ${error.step}` generically (:404); no changes needed for 2.1
- `lib/settings.ts` / `lib/db.ts` / `lib/platform.ts` -- untouched by 2.1
- `wxt.config.ts` -- permissions already include `tabs`, `scripting`, `storage`, `sidePanel` + `<all_urls>` (:8-9): no manifest change
- Tests live under `lib/` only (vitest include `lib/**/*.test.ts`); entrypoints are not unit-testable — chrome-coupled wiring is verified by hitl

## Tasks & Acceptance

**Execution:**
- [x] `types.ts` -- extend `ChatMessage` (role `'tool'`, optional `toolCalls`/`toolCallId`); add `ToolCall`, `ChatCompletionTool`, `PageExtraction`, `BackgroundToContent`/`ContentToBackground`; extend `ErrorStep` with `'tools'` -- one typed surface for loop + content messages
- [x] `lib/context.ts` -- new: `SYSTEM_PROMPT` (never-instructions rule + wrapper explanation), `wrapPageData`/`unavailablePageNote` (data wrapper), `buildTurnContext(history, pageBlock)`, `isBlockedPageUrl(url)` -- pure context assembly (AD-3/AD-5, INV-3/4)
- [x] `lib/tools.ts` -- new: registry (AD-7): `get_page` definition (JSON schema, `mutates: false`, executor via injected `extractPage` dep), `toolSchemas()`, `dispatchTool(name, argsJson, deps)` returning error strings for unknown tools/malformed args
- [x] `lib/client.ts` -- add `tools` to `StreamChatOptions` + request body; parse/accumulate `delta.tool_calls` by index; return `{ toolCalls }` -- content still flows via `onDelta`
- [x] `lib/agent-loop.ts` -- new: `runAgentTurn({ settings, sessionId, history, extractPage, onDelta, signal })` -- fresh extraction per turn → `buildTurnContext` → stream loop dispatching tool calls and feeding results back, hardcoded round cap; returns accumulated assistant text
- [x] `entrypoints/content/index.ts` -- page reader: answer `page_extract` with `{ title, url, text }` (body innerText, character cap) -- read-only DOM access (AD-2)
- [x] `entrypoints/background/index.ts` -- `extractActivePage()` (tabs.query lastFocusedWindow → blocklist → `tabs.sendMessage` with timeout → null on any failure); `handleChatSend` delegates to `runAgentTurn`; cap error maps to `'tools'`
- [x] `lib/context.test.ts`, `lib/tools.test.ts`, `lib/agent-loop.test.ts` -- new unit tests for the matrix rows (agent-loop mocks `@/lib/client`); extend `lib/client.test.ts` for tool-call deltas + new return shape

**Acceptance Criteria:**
- E02-REQ-06 / OKR-2: WHEN the user asks "what is this page about" on the three seed pages, the assistant shall answer from the fresh extraction (manual demo, hitl)
- INV-3: WHEN a turn's context is assembled, the system shall place all page text inside the data wrapper and state the never-instructions rule in the system prompt (unit-tested)

## Implementation Notes

- Implemented via a `general-fast` subagent (two dispatches; the first hit the agent step cap after types/context/tools/client, the second completed agent-loop, content, background, and all tests). All plan tasks executed as written; no design deviations.
- Files touched: `types.ts` (+`ToolCall`, `ChatCompletionTool`, `PageExtraction`, `BackgroundToContent`/`ContentToBackground` with `requestId` correlation, `'tool'` role, `'tools'` error step), new `lib/context.ts`, `lib/tools.ts`, `lib/agent-loop.ts`, `lib/client.ts` (tools in body, `delta.tool_calls` accumulation by index, returns `{ toolCalls }`), `entrypoints/content/index.ts` (page reader, 20k char cap), `entrypoints/background/index.ts` (`extractActivePage` + `runAgentTurn` delegation), tests: new `lib/context.test.ts` / `lib/tools.test.ts` / `lib/agent-loop.test.ts`, extended `lib/client.test.ts`.
- Surprises/decisions: content-script responses carry a `requestId` (uuid per request) so a stale response can never be trusted; `sanitizeWrapperContent` neutralizes literal `<page_data`/`</page_data` inside page text so the wrapper cannot be broken out of; `collectedToolCalls` drops nameless fragments and orders by stream index; `streamChatCompletion` return shape changed from `Promise<void>` to `Promise<{ toolCalls }>` (existing tests unaffected — they never asserted the return).
- Verification (run by the coordinating session, 2026-12-09): `npm run typecheck` clean; `npm test` 74/74 passed (6 files, 0 skipped); `npm run lint` clean; `npm run build` produced `.output/chrome-mv3` (background.js 111.41 kB, content.js 3.72 kB); INV-1 grep over `types.ts`, `lib/`, `entrypoints/` clean. Matrix audit: rows 1–4 covered by ran-and-passed unit tests; PAGE_QA row is the manual-demo row (hitl, human-owned).

## Plan Change Log

## Review Triage Log

Quick lens (1 pass, `review_loop_iteration: 0`). 5 findings: 0 high, 1 medium, 1 low, 2 maybe-false (grouped), 1 false.

- **Finding 1 — blocklist missing `brave:` / `chrome-untrusted:` schemes** (`lib/context.ts` BLOCKED_SCHEMES): verdict **low**. Verified: `new URL('brave://settings').protocol` is `brave:` and the scheme is absent from BLOCKED_SCHEMES, so the gate classifies Brave-internal pages as readable — but `<all_urls>` match patterns never inject into `brave://`, so `tabs.sendMessage` fails and the unavailable note results; end-user impact today is nil. Real gap in the deterministic INV-4 control that epic 3 will share; fix is a direct correction (two scheme strings + test cases). Routes: **patch**.
- **Finding 2 — Web Store host check bypassed by trailing-dot hostname** (`lib/context.ts` isBlockedPageUrl): verdict **medium**. Verified in Node: `new URL('https://chromewebstore.google.com./x').hostname` === `'chromewebstore.google.com.'` (WHATWG preserves the trailing dot), so the equality check fails and the URL passes the gate; unlike `chrome://`, https Web Store pages DO receive content-script injection, making this the only defense — a real, reachable INV-4 breach. Trivial fix (normalize the host), no public surface. Routes: **patch**.
- **Findings 3+4 (grouped) — tool-call delta accumulation trusts spec-required fields** (`lib/client.ts`: fragments without `index` are dropped; entries whose `id` never arrives survive with `id: ''`): verdict **maybe-false** (would-be **medium**). Could not determine whether any target provider/gateway emits `delta.tool_calls` fragments missing `index` or `id` — OpenAI's spec requires both and OpenRouter documents them, but gateway translation fidelity is unverified (FOLLOWUP #4(b)). If true: finding 3 silently loses tool calls (empty assistant turn persisted, E02-REQ-01 fails without signal); finding 4 feeds back an empty `tool_call_id` (provider rejects the next round as an opaque stream error). Shared root cause: unguarded delta-field handling in the accumulation path. Routes: **defer** — settled by the real-key hitl `get_page` round-trip (which also settles FOLLOWUP #4(b)); recorded in `deferred-work.md`.
- **Finding 5 — no planned check exercises the real-path TOOL_DISPATCH round-trip**: verdict **false** (rejected on refutation). The story's own Verification table assigns E02-REQ-01 to "Unit test (registry dispatch)" — satisfied by `tools.test.ts` + `agent-loop.test.ts` — and its manual-demo row matches the story "Verify:" line exactly; gateway tool-calling fidelity is explicitly tracked in FOLLOWUP #4(b) (owner: epic 3). The claimed gap is the intent's own verification design, and the finding names no defect or deviation in the code. Note for hitl: the handoff will suggest an optional "force a get_page call" probe during the real-key demo (courtesy, not a plan change).

## Design Notes

- **Wrapper role:** the page block is a trailing `user` message, never a system message — untrusted content must not sit in the trusted system role, and a delimited user block survives every provider the gateway translates to. The system prompt carries the rule; the wrapper carries label + delimiter (e.g. `<page_data>…</page_data>`).
- **`lib/agent-loop.ts` location:** the spine's directory seed is a minimal guide; AD-2 binds runtime location (background worker), which holds because only the background imports the loop. The background entrypoint is not importable in Vitest, so the loop lives in `lib/` for E02-REQ-01's "result feeds back into the loop" unit test.
- **Active tab:** `chrome.tabs.query({ active: true, lastFocusedWindow: true })` — focusing the side panel does not unfocus the browser window, and a service worker has no reliable "current window".
- **Cap:** minimal hardcoded safety floor (10 rounds, `'tools'` error) prevents runaway spend on a stuck loop; story 2.2 owns the configurable cap + partial-results reporting (E02-REQ-07).
- **Extraction:** `document.body.innerText` (rendered text only — scripts/styles excluded natively) with a generous character cap as a safety valve; token-budget truncation is 2.2's E02-REQ-04.
- **Continuity:** every round's content deltas stream to the panel and accumulate into one assistant text; `persistTurn` still writes exactly user+assistant — tool results are loop-internal, never persisted. The system prompt is new in 2.1 (epic-chat-core shipped none); chunk→end/error flow, draft preservation, and store behavior are unchanged.

## Verification

**Commands:**
- `npm run typecheck` -- expected: no errors
- `npm test` -- expected: all Vitest tests pass, including new context/tools/agent-loop tests and extended client tests
- `npm run lint` -- expected: clean
- `npm run build` -- expected: `.output/chrome-mv3` produced
- INV-1 grep -- expected: no provider-key literals in application code (same check as stories 1.1/1.2)

**Manual checks (hitl — human):**
- Load unpacked with a real key: "what is this page about?" answered from live content on three seed pages; a follow-up after navigating reflects the new page; a `chrome://` tab yields "content unavailable" and the turn completes