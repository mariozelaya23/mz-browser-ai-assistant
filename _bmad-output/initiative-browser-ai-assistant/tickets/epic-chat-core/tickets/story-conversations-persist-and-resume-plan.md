---
title: 'Conversations persist and resume across restarts'
type: feature
ticket: 2
created: '2026-12-09'
status: built
baseline_revision: '5e1a953'
route: full
route_source: auto
risk: low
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

**Traces:** E01-REQ-04, INV-1, OKR-1

**Problem:** Chat history lives only in React state, so every browser restart or panel close loses the conversation; Mario cannot list prior conversations or resume one (E01-REQ-04 / OKR-1).

**Approach:** Add Dexie (IndexedDB) persistence owned solely by the background (AD-6): each successful streamed turn is written as user + assistant messages in one transaction; the side panel lists conversations and loads/resumes a selected one over the existing typed port protocol. The S1 streaming path is not reworked — persistence wraps it.

## Boundaries & Constraints

**Always:** INV-1 — provider keys stay only in `chrome.storage.local`, untouched by this story; AD-6 — conversations/messages live in Dexie written only by the background, settings only in `chrome.storage.local`, no component writes both; AD-2 — all provider calls and all Dexie access originate in the background service worker; error envelope `{ step, message }` (new `'store'` step for persistence failures), raw provider bodies never logged; timestamps ISO 8601 UTC; every panel↔background message typed in `types.ts`.

**Never:** change the S1 streaming semantics (chunk → end/error flow, draft preservation on `stream_error`); build page reading (story 2.1) or browser actions (epic 3); conversation delete/rename UI, search, or export (out of scope); persist failed turns or create empty conversations; write Dexie from the side panel; add API-key literals anywhere (INV-1).

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| E01-REQ-04 | RESUME_AFTER_RESTART | Browser restarts; panel reopens with ≥1 stored conversation | Prior conversations listed; selecting one (or auto-resume of the most recent) renders its full history from IndexedDB | List/load failure → `{ step: 'store', message }` banner; chat stays usable |
| E01-REQ-04 | SWITCH_CONVERSATIONS | Two conversations exist; user switches between them | Each conversation renders only its own messages | A `conversation_loaded` for a non-active id is ignored (stale-load guard) |
| E01-REQ-04 | NEW_CONVERSATION | User clicks New, then sends the first message | Empty transcript; background creates the conversation on the first successful turn; switcher gains an entry titled from that message | — |
| E01-REQ-04 | PERSIST_ON_SUCCESS | A streamed turn completes | User + assistant messages persisted atomically in one Dexie transaction; `conversation_created` posted when a new conversation was made | Persist failure: stream unaffected, failure logged to worker console, no retry |
| E01-REQ-04 | PERSIST_ON_FAILURE | A turn ends in `stream_error` | Nothing persisted; S1 drop-and-restore-draft behavior unchanged | — |
| INV-1 | KEY_SCOPING | Source tree grepped after the build | No API-key literal in source; settings store untouched | Grep hit fails verification |

</frozen-after-approval>

## Code Map

- `types.ts` — message protocol; `PanelToBackground`/`BackgroundToPanel` unions (lines 55–77). Add `ConversationSummary`, `StoredMessage`, `conversationId` on `chat_send`, and conversation list/load/created/error messages; extend `ErrorStep` with `'store'`.
- `lib/db.ts` — NEW: Dexie module, the only Dexie access point (AD-6). Schema `conversations: 'id, updatedAt'`, `messages: '++id, conversationId'`; helpers `deriveTitle`, `persistTurn`, `listConversations`, `loadMessages`.
- `entrypoints/background/index.ts` — `handleChatSend` (lines 43–84): accumulate assistant text via `onDelta`, persist on success, post `conversation_created`; `onMessage` listener (line 30): add `conversations_list` / `conversation_load` handlers. Reuse `toProviderError`.
- `entrypoints/sidepanel/App.tsx` — add conversation state + list/load on mount (effect line 38), `send()` includes `conversationId` (lines 165–191), switcher + New button in the header, `conversation_created`/`conversations_result`/`conversation_loaded`/`conversations_error` cases in `handleMessage` (line 50).
- `entrypoints/sidepanel/style.css` — conversation-bar styles following existing conventions (header/border tokens at lines 26–37, 146–169).
- `lib/db.test.ts` — NEW: Vitest tests (fake-indexeddb) for title derivation, persistTurn, ordering, per-conversation isolation.
- `package.json` — add `dexie` dependency + `fake-indexeddb` devDependency; record installed pins.
- Unchanged: `lib/client.ts` (SSE/streaming), `lib/settings.ts`, `lib/platform.ts`, `entrypoints/content/index.ts`, `vitest.config.ts` (already covers `lib/**/*.test.ts`).
- Docs: arch spine §Stack (Dexie pin), four `_local/` docs, AGENTS.md module list (focused edit).

## Tasks & Acceptance

**Execution:**
- [x] `package.json` -- add `dexie` dep + `fake-indexeddb` devDep -- persistence stack for story 1.2
- [x] `types.ts` -- add conversation types + port messages, `conversationId` on `chat_send`, `'store'` error step -- typed protocol (spine convention)
- [x] `lib/db.ts` -- NEW Dexie module: schema, `deriveTitle`, `persistTurn`, `listConversations`, `loadMessages` -- AD-6 sole writer
- [x] `entrypoints/background/index.ts` -- persist successful turns, handle list/load messages, post `conversation_created` -- AD-2/AD-6; E01-REQ-04
- [x] `entrypoints/sidepanel/App.tsx` -- conversation state, mount-time list + auto-resume, switcher + New button, `conversationId` on send, stale-load guard -- E01-REQ-04
- [x] `entrypoints/sidepanel/style.css` -- conversation-bar styles -- UI polish
- [x] `lib/db.test.ts` -- NEW Vitest tests: title, persistTurn, ordering, isolation -- matrix edge cases
- [x] Arch spine §Stack + four `_local/` docs + AGENTS.md module list -- record Dexie/fake-indexeddb pins, phase-close updates

**Acceptance Criteria:**
- E01-REQ-04: WHEN the browser restarts and the side panel reopens, the panel shall list prior conversations and, on selection, render the selected conversation's full message history from IndexedDB.
- E01-REQ-04: WHEN two conversations exist and the user switches between them, each shall display only its own messages.
- WHEN a streamed turn completes, the background shall persist its user and assistant messages in a single Dexie transaction.
- WHEN a streamed turn fails, no messages shall be persisted and the S1 error behavior shall be unchanged.
- WHEN typecheck, tests, and lint run, they shall pass with zero errors.
- WHEN the source is grepped for provider-key patterns, no key literal shall be found (INV-1).
- WHEN the phase closes, the arch spine §Stack shall record the Dexie pin and all four `_local/` docs shall be updated.

## Implementation Notes

- 2026-12-09 (subagent `general-fast`): installed dexie@4.4.7 + fake-indexeddb@6.2.9; wrote `types.ts` additions, `lib/db.ts`, background persistence/list/load handlers, and most of `App.tsx`; hit its step cap before the switcher UI, CSS, tests, and verification.
- 2026-12-09 (orchestrator finish): completed the `App.tsx` switcher (New button + conversation select), `connectPortRef` assignment, mount-time list refresh, `style.css` conversation-bar, and `lib/db.test.ts` (12 tests). Fixes: `conversations[0]` possibly-undefined (noUncheckedIndexedAccess); `let title = ''` useless-assignment (lint).
- Review patches (quick lens, applied by orchestrator — the implementer hit its step cap): auto-resume disarmed by explicit New (`autoResumeRef`); send blocked while a conversation load is pending (`loadingConversation` + disabled Send); `lib/db.ts` now imports the shared `ConversationSummary`/`StoredMessage` instead of re-declaring row interfaces; receipt logs added for the two new dispatch arms.
- Verification green on the patched tree: `tsc --noEmit` clean; `vitest` 32/32; `eslint` clean; `wxt build` -> `.output/chrome-mv3`; INV-1 grep no hits.
- Matrix audit: RESUME/SWITCH/NEW/PERSIST_ON_SUCCESS covered by ran db tests; PERSIST_ON_FAILURE and the background-handler halves of PERSIST_ON_SUCCESS covered by code inspection + the story's designated manual demo (same pattern story 1.1 used for non-unit-testable rows); INV-1 by the grep command.

## Plan Change Log

## Review Triage Log

Quick lens (`general-fast`), 2026-12-09. Verdict counts: high 0 · medium 2 · low 2 · false 3 · maybe-false 0.

| # | Finding | Verdict | Route | Evidence |
|---|---------|---------|-------|----------|
| 1 | Docs not updated (spine §Stack, four `_local/` docs, AGENTS.md module list) | false | reject | Pending planned phase-close work (plan task 8), scheduled before commit per the phase rules; names no code defect. Docs are updated in this phase before the commit. |
| 2 | Staged diff's plan-file hunk stale (`lenses_ran: []`, no trailing newline) vs on-disk plan | false | reject | The diff is a transient review artifact captured before `lenses_ran` was written; the on-disk plan is authoritative and current, and the diff is never applied. |
| 3 | Auto-resume re-binds after an explicit New when a list response is in flight | medium | patch | Verified: `stream_end` fires `refreshConversations()`; a `conversations_result` arriving after `startNewConversation` passes the clean-state guard and re-loads the just-left conversation, contradicting the NEW_CONVERSATION matrix row. Patch: `autoResumeRef` disarmed by New. |
| 4 | Send during a pending conversation load misattributes the turn; a late `conversation_loaded` can clobber a live stream | medium | patch | Verified: `requestLoad` sets the active id immediately but send is unblocked until `conversation_loaded` arrives; a stale-closure `history` plus the new id, or a mid-stream load response, corrupts the transcript. Patch: `loadingConversation` blocks send and disables Send until the load resolves. |
| 5 | `lib/db.ts` re-declares row interfaces identical to `types.ts` | low | patch | Verified: `ConversationRecord`/`MessageRecord` duplicate `ConversationSummary`/`StoredMessage`; only structural identity keeps port payloads in sync. Patch: db.ts imports the shared types. |
| 6 | Code Map said "Reuse `toProviderError`" but handlers add `toStoreError` | false | reject | The frozen matrix mandates `{ step: 'store' }` on store failures, which `toProviderError` cannot produce; `toStoreError` is the correct reading. The Code Map line was an imprecise planning note, not a code defect. |
| 7 | New dispatch arms lack the `[background] … received` receipt log | low | patch | Verified: pre-existing arms log receipt; the new arms did not. Patch: two log lines added for convention consistency. |

No intent_gap or bad_plan entries — no loopback. Patches: #3, #4, #5, #7. Rejections: #1, #2, #6. Patches applied directly by the orchestrator (the step-03 implementer hit its step cap); full verification re-run green after patching.

## Design Notes

- Persist-on-success: a turn is written (user + assistant, one `rw` transaction) only when the reply completes; a failed turn persists nothing, mirroring S1's drop-and-restore-draft. No empty conversations can exist.
- Sole-writer via the port: the panel never opens Dexie; it lists/loads through typed port messages, keeping AD-2/AD-6 intact and avoiding a second DB connection in the panel.
- Title: first user message, whitespace-collapsed, capped at 60 chars + `…`; fallback `New conversation` for blank text.
- Ordering: messages by auto-increment id (`where('conversationId').equals(id).sortBy('id')`); conversations by `updatedAt` desc.
- Stale-load guard: `conversation_loaded` is applied only when its `conversationId` equals the panel's active id.
- MV3: IndexedDB in the service worker is expected available (FOLLOWUP #5); persist failures are logged and never break streaming. `conversation_created` carries the new id so the panel can bind subsequent sends; the list is re-requested after each successful turn so `updatedAt` stays fresh.
- The switcher is an inline header control (select + New button); no new component file until the list grows search/delete.

## Verification

**Commands:**
- `npx tsc --noEmit` -- expected: zero type errors
- `npm test` -- expected: all Vitest tests pass (existing 20 + new db tests)
- `npm run lint` -- expected: zero lint errors
- `npm run build` -- expected: `.output/chrome-mv3` builds without errors
- `rg "oc_sk_\w+|sk-or-\w+"` -- expected: no hits (INV-1)

**Manual checks (hitl — user performs):**
- Restart the browser, reopen the side panel: prior conversations are listed and the most recent resumes with full history; selecting another conversation shows its own history; a second conversation coexists and switches cleanly (OKR-1 Good band).