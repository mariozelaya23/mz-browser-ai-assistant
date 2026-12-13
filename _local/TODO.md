# TODO — MZ browser AI Assistant

Operational tracker for this project. **Mandatory:** every phase updates this file, plus
`ARCHITECTURE.md`, `FOLLOWUP.md`, and `HANDOFF.md` before its commit.

## Phase rules (agreed with user, 2026-12-09)

- Work in **small phases**. Each phase: (1) implement, (2) test, (3) commit only if tests pass
  with no errors, (4) report everything in these `_local/` docs, (5) provide instructions to
  start the next fresh conversation.
- A phase may span more than one conversation if context grows; the user will say so.
- **No application code before the BMad planning artifacts (Phase 2) are approved by the user.**
- BMad Method V7 is mandatory for planning and development. Skills live in `.agents/skills/`,
  runtime config in `_bmad/`, planning artifacts in `_bmad-output/`.

## Phases

| # | Phase | Scope | Exit criteria | Status |
|---|-------|-------|---------------|--------|
| 0 | Prerequisites | Node 22+, npm, Git, uv present | All four verified | **done** (node v22.13.0, npm 11.21.3, git 2.47.1, uv 0.7.19) |
| 1 | Bootstrap | git init; BMad V7 skills (core-tools + method) installed; `bmad setup`; `_local/` docs; first commit | Repo initialized, BMad setup `current: true`, docs committed | **done** (2026-12-09) |
| 2 | BMad planning | `bmad-project-context` (AGENTS.md, deferred from Phase 1); initiative spec, architecture doc, epic/story tickets in `_bmad-output/` | User reviews and approves planning artifacts | **done** (2026-12-09 — artifacts committed; exit = user approval, next conversation) |
| 3 | Scaffold | WXT + React + TypeScript extension project; deps (dexie); side panel + background + content script entrypoints skeleton — folds into story 1.1 (`epic-chat-core`) | `npm run dev` builds; extension loads unpacked in Chrome | **done** (2026-12-09 — story 1.1 built, verified, and hitl-confirmed: a real OpenCode Go key streamed a reply in Chrome; Dexie deferred to story 1.2) |
| 4 | MVP stories | Per `_bmad-output/initiative-browser-ai-assistant/` tickets: 3 epics, 8 stories (chat core → page reading → browser actions → auto-approve); start at story 1.1 via `bmad-build` | Each story verified end-to-end per its acceptance criteria | **done** (story 1.1 hitl-verified 2026-12-09; story 1.2 built + hitl-verified 2026-12-09 — Dexie persistence + resume; story 2.1 built + hitl-verified 2026-12-09 — page reading + tool loop; story 2.2 built 2026-12-09 — context budget; story 3.1 built 2026-12-10 — confirmation gate + navigation/tab/search tools; story 3.4 built 2026-12-10 — per-category auto-approve; extension renamed and published publicly; story 3.2 built 2026-12-10 — click/type/scroll page actions; story 1.3 built 2026-12-11 — panel-side send queue; story 1.4 built 2026-12-11 — working indicator; story 1.5 built 2026-12-11 — sanitized Markdown; story 3.3 built 2026-12-11 — vision-gated screenshots; all 8 stories built) |
| 5 | Verify & document | typecheck, tests, lint; manual test checklist; usage docs; Firefox load check | Clean build + checklist passed; docs updated | **in progress** (2026-12-11 — automated checks green: typecheck, 246 tests, lint, Chrome + Firefox builds; manual hitl checklist in `_local/PHASE5-VERIFICATION.md`. **2026-12-13: user confirmed OKR-1 and OKR-2 passed**; OKR-3, the optional demos, and the Firefox temporary load remain pending) |
| 6 | Panel UX (Phase 6) | Seven user-requested improvements: stop button, copy response, conversation history + delete, model chip in the composer, image/document attachments, voice input, segmented action/reasoning/reply cards; follow-up: copy final report only + cited source URLs | Clean typecheck/tests/lint/builds; new behavior covered by tests | **built, pending commit** (2026-12-13 — typecheck, 21 files / 291 tests, lint, Chromium + Firefox builds green; plans `plan-34-panel-ux-phase6.md` + `plan-35-copy-and-source-citations.md`; live attachment/voice/citation demos are the remaining hitl) |

## Notes

- Phase 1 also answered the OpenCode API question: **usable directly** (see `ARCHITECTURE.md`
  §Providers). OpenRouter remains an equal alternative, not a fallback.
- Phase 2 resolved all three open decisions (2026-12-09, user-confirmed): screenshot tool
  **included, vision-gated**; DuckDuckGo **default** for web_search; AGENTS.md **created**
  (seeded from these docs, no extra rules). See `FOLLOWUP.md` for what remains.
- Phase 2 artifacts (all in `_bmad-output/initiative-browser-ai-assistant/`): initiative spec,
  arch spine (`arch-spine-browser-ai-assistant/`), 3 epics + 7 stories under `tickets/`.
  Active initiative is set in `_bmad/custom/config.user.toml` (gitignored, local state).
- Phase 3 note: the TODO's old "scaffold" scope now lives inside story 1.1
  (`epic-chat-core/tickets/story-first-streamed-conversation.md`) — build it with `bmad-build`,
  no separate scaffold phase work.
- Phase 3 / story 1.1 (2026-12-09): built via `bmad-build` — WXT + React + TS scaffold, four provider
  presets (OpenCode Go / OpenCode Pay-as-you-go / OpenRouter / Custom), settings in `chrome.storage.local`,
  OpenAI-compatible streaming client in the background, streaming side-panel chat. Verified green
  (typecheck, 20 Vitest tests, lint, `npm run build`); quick-lens reviewed, 3 patches applied, 1 deferred
   (OpenCode Go User-Agent — see `deferred-work.md` + FOLLOWUP #4). Hitl PASSED 2026-12-09: a real
  OpenCode Go key streamed a reply after picking the model slug from the new settings model picker.
  Post-build fixes: MV3 port reconnect (6897d92), model picker (5de6700). Dexie landed in story 1.2.
  Pins recorded in the arch spine §Stack.
- Phase 4 / story 1.2 (2026-12-09): built via `bmad-build` — Dexie (IndexedDB) conversation + message
  persistence written only by the background (AD-6); successful turns persist user+assistant in one
  transaction; the side panel lists conversations, auto-resumes the most recent on open, and switches
  via a header select + New button (E01-REQ-04 / OKR-1). New `lib/db.ts` + `lib/db.test.ts`; Dexie
  4.4.7 + fake-indexeddb 6.2.9 pinned. Verified green (typecheck, 32 Vitest tests, lint, build);
  quick-lens reviewed, 4 patches applied (auto-resume/New race, send-during-load guard, shared row
  types, receipt logs), 0 deferred. Hitl PASSED 2026-12-09: closing and reopening the browser listed
  both conversations and switching showed each one's own history (OKR-1 Good band); MV3-worker
  IndexedDB confirmed (FOLLOWUP #5 resolved). Next: story 2.1 (page reading).
- Phase 4 / story 2.1 (2026-12-09): built via `bmad-build` — content-script page reader + tool
  registry (AD-7) with `get_page` as first tool + agent loop: every turn starts with a fresh active-tab
  extraction wrapped as `<page_data>` data (AD-3/INV-3, trailing user-role block; system prompt carries
  the never-instructions rule), INV-4 URL blocklist gate in the background (blocked/no-receiver/timeout
  → unavailable note, turn continues), tool-call delta parsing in the client, results fed back through
  the loop, hardcoded 10-round safety cap (`'tools'` error step; configurable cap + partial results are
  story 2.2). New `lib/context.ts`, `lib/tools.ts`, `lib/agent-loop.ts` + tests; `types.ts` extended
  (tool role/messages, `PageExtraction`, content↔background types). Verified green (typecheck, 78
  Vitest tests, lint, build). Quick-lens reviewed: 2 patches applied (blocklist `brave:`/
  `chrome-untrusted:` schemes; trailing-dot Web Store host normalization), 1 deferred (tool-call delta
  field robustness — settled by the hitl `get_page` probe, FOLLOWUP #4(b)), 1 false. Hitl PASSED
  2026-12-09: live page summary (arbeitnow.nl listing), same-conversation navigate follow-up
  freshness, and the `chrome://newtab` unavailable path all verified live; optional `get_page` probe
   skipped at user discretion. Next: story 2.2 (context budget).
- Phase 4 / story 2.2 (2026-12-09): built via `bmad-build` — settings-driven context budgets:
  `budget.pageTokens` (8000) truncates page text inside the `<page_data>` wrapper (and `get_page`
  results) at ≈4 chars/token with a visible marker; `budget.summaryThreshold` (6000, absolute
  estimated tokens per user decision) rolls older history into one labeled `<conversation_summary>`
  message via a provider call, keeping the 8 most recent messages verbatim, with a drop-oldest
  fallback if the summary call fails; `budget.maxToolCalls` (10) replaces the hardcoded cap — a cap
  hit completes the turn with a visible partial-results report instead of an error. Content-script
  valve raised 20k → 40k chars so the budget is the effective control; three budget number inputs
  added to the settings form. New `lib/tokens.ts`, `lib/summary.ts` + tests; `wrapPageData`,
  `ToolContext`, `runAgentTurn` extended. Verified green (typecheck, 102 Vitest tests, lint, build);
  quick-lens reviewed: 8 findings → 2 patches applied (summary catch rethrows on abort; cap
  enforcement moved to the dispatch path so an exactly-at-cap turn still gets its answer round),
  4 false, 2 low rejected, 1 deferred (malformed-retry limit → `deferred-work.md`). Ticket hitl is
  false — unit tests carry acceptance; the E02-REQ-05 manual demo is recommended, not required.
  Epic-page-reading is complete.
- Phase 4 / story 3.1 (2026-12-10): built via `bmad-build` — epic 3's safety machinery and first
  acting tools. `lib/tools.ts` now holds the AD-7 registry with six tools: `navigate`, `open_tab`,
  `web_search` (`mutates: true`), `list_tabs`, `switch_tab` (read-only, auto-execute), plus `get_page`.
  Dispatch runs validate → gate → execute → log; `gate.confirmEnabled` (setting from 1.1) triggers a
  panel confirmation through `action_confirm`/`action_confirm_result` (per-port pending map, 5-minute
  timeout, disconnect/abort fail-closed as decline). Confirm executes and logs; decline logs and feeds
  the decline back to the model. Blocked/non-http(s) targets are refused before prompting; tab data is
  wrapped in a sanitized `<tabs_data>` block (AD-3); `web_search` uses `search.engine` (blank =
  DuckDuckGo, new settings field). Action-log lines stream and persist with the assistant message on
  successful turns. Background owns the chrome.tabs operations; the panel renders the confirm bar.
  Verified green: typecheck, 132 Vitest tests, lint, build (`.output/chrome-mv3`), INV-1 grep.
  Quick-lens review: 7 findings → 3 patches applied (blocked `switch_tab` refusal logging, AD-3
  `<tabs_data>` wrapping, full http(s) policy for tab tools), 1 false, 2 low rejected, 1 deferred
  (action-log durability on failed turns → `deferred-work.md`). Ticket hitl is false; the manual demo
  (gate-confirmed search, decline, `chrome://` refusal, tab overview) is recommended, not required.
  Next: story 3.2 (`click`/`type`/`scroll`).
- Phase 4 / story 3.4 (2026-12-10): built — per-category auto-approve for browser actions. `types.ts`
  gains `ActionCategory` (`navigation`, `search`, `page-actions`) and `gate.autoApprove`;
  `lib/settings.ts` persists `gate.autoApprove.*` (default off) plus a single-key `saveAutoApprove`.
  `lib/tools.ts` tags `navigate`/`open_tab` as navigation and `web_search` as search; dispatch skips
  the prompt only when the gate is ON and the category is approved, logging `auto-approved` in the
  transcript. The background's confirmation messages carry the category; the panel's confirm bar
  offers "Don't ask again for this category" and writes only that key (AD-6 keeps settings writes in
  the panel, avoiding lost updates). Settings exposes three auto-approve toggles, disabled while the
  gate is off. Verified green: typecheck, 144 Vitest tests (9 files, incl. an SSR settings-form test),
  lint, build. Quick-lens review: 7 findings → 6 patches (persistence ownership/lost update, category
  isolation tests, arch-spine keys, INV-4 trace, docs) and 1 false; no deferrals.
  Ticket hitl is false; the manual auto-approve demo is recommended.
- Public release (2026-12-10): extension display name changed to **MZ browser AI Assistant**
  (`wxt.config.ts`, side-panel title, header); README + MIT LICENSE added; secret audit clean
  (no key literals in tracked files/history; keys remain runtime-only in `chrome.storage.local`).
  Published public at `https://github.com/mariozelaya23/mz-browser-ai-assistant` with `origin` set.
  Next: story 3.2 (the new page-actions auto-approve category activates with it).
- Phase 4 / story 3.2 (2026-12-10): built via `bmad-build` — the page-interaction actor and the
  last epic-3 acting tools except the screenshot. New `lib/page-actor.ts` (pure DOM functions run
  from `entrypoints/content` over a new `page_action` message): text-first target resolution
  (visible text, aria-label, placeholder, associated label; exact > prefix > contains; deepest
  exact match wins so role wrappers never shadow inner controls; hidden elements and hidden
  subtrees skipped), synthetic click events, typing via the native value setter + `input`/`change`
  (React-compatible, label-following), window scroll (default 600px, clamped 100–5000) or
  `scrollIntoView` for a named element. `click`/`type`/`scroll` join the registry as `mutates: true`
  tools in the `page-actions` category — activating story 3.4's auto-approve category — behind the
  unchanged validate → gate → execute → log dispatch (a per-tool `needs` guard replaced the blanket
  tabs check). Background `runPageAction` refuses browser-internal/unavailable pages before any
  content-script message (INV-4) with a 10s timeout; not-found/blocked/unresponsive outcomes flow
  through the existing failure path (`failed:` log lines). System prompt teaches text targets.
  happy-dom 21.0.4 added as the dev-only DOM test double (pinned in arch spine §Stack). Verified
  green: typecheck, 189 Vitest tests (10 files), lint, build, INV-1 grep. Quick-lens review:
  7 findings → 4 patches applied (hidden-ancestor visibility, role-wrapper shadowing,
  clamp-mismatched scroll target, over-promising schema wording), 2 false, 0 deferred. Plan status
  `built` (`tickets/epic-browser-actions/tickets/story-click-type-and-scroll-on-the-page-plan.md`).
  Ticket hitl is false — unit tests carry acceptance; the manual demo (FOLLOWUP #24) is recommended.
  Next: story 3.3 (screenshot) — user deferred it on 2026-12-10 until after 3.2.
- Improvement fix #28 (2026-12-11): the system prompt in `lib/context.ts` said mutating actions need
  the user's confirmation, so the model asked "shall I proceed?" in chat instead of calling tools —
  even with auto-approve on. The prompt now states that confirmation is decided by the panel's
  settings (gate prompt / auto-approve), the model calls tools directly when the user asks for an
  action, and never asks for permission in chat; declined-no-retry preserved. Context tests pin the
  wording. Verified green: typecheck, 190 Vitest tests, lint, build. Plan status `built`
  (`_bmad-output/initiative-browser-ai-assistant/plan-28-act-instead-of-asking.md`); quick-lens
  review: 3 findings → 2 patched (gate-off wording, docs-before-commit), 0 deferred. Real-key
  behavior check is an optional hitl probe.
- Planning (2026-12-11): the improvement backlog (#26/#27/#29) is ticketed — epic-chat-core gained
  E01-REQ-05..07 and refined stories **1.3 queued messages**, **1.4 working indicator**,
  **1.5 sanitized Markdown** (one ordered lane, ahead of story 3.3; user approved all). Validated:
  spec_lint 0 findings, `tickets.py trace` clean, status clean. Next: build 1.3 via `bmad-build`.
- Phase 4 / story 1.3 (2026-12-11): built via `bmad-build` — the panel-side send queue (E01-REQ-05).
  Messages sent while a turn streams park in a transient React-state queue (never persisted) shown in
  a queue strip with per-item cancel; when the turn ends the oldest dispatches as its own `chat_send`
  with the completed history, and a `queuedTurnRef` flag keeps a failed queued turn from clobbering
  the composer draft. Switching conversation or New clears the queue; a dead-port dispatch rolls back
  its optimistic bubble. The background turn protocol (AD-2) and persistence path (AD-6) are unchanged
  — the queue is panel-side only. New `lib/message-queue.test.tsx` (happy-dom component tests against
  the real `App` with a fake chrome port, 7 cases); no new dependency. Verified green: typecheck, 197
  Vitest tests, lint, build, INV-1 grep. Quick-lens review: 4 findings → 2 patches applied (dead-port
  dispatch drops its undelivered bubble; `connectPort()` moved inside the effect's `try` so an
  invalidated-context throw cannot crash the panel), 2 false; 0 deferred. Plan status `built`
  (`tickets/epic-chat-core/tickets/story-messages-sent-during-a-turn-queue-and-send-in-order-plan.md`).
  Ticket hitl is false — unit tests carry acceptance; the manual queue demo is recommended, not
  required. Next: story 1.4 (working indicator).
- Live-test fix #30 (2026-12-11): a real-key side-panel test showed every tool-using turn failing on
  the second provider round (`HTTP 400: messages[4].tool_call_id: expected a non-empty string`) — the
  client sent loop-internal camelCase `toolCalls`/`toolCallId` verbatim, so no OpenAI `tool_calls`/
  `tool_call_id` reached the gateway. Fixed in `lib/client.ts` (serialize outgoing messages to
  snake_case + a generated `call_<uuid>` id when a streamed call omits one); 2 regression tests in
  `lib/client.test.ts`. Verified green (199 Vitest tests, typecheck, lint, build); committed. A live
  real-key tool round-trip re-test remains the hitl probe (FOLLOWUP #4b). Plan:
  `plan-30-tool-call-wire-format.md`.
- Live-test fix #31 (2026-12-11): a research-style turn burned all 10 tool calls on repeated
  `web_search`/`open_tab` and stopped on the partial cap without answering — the model wasn't told
  the opened tab is active and readable via `get_page`. Added one system-prompt sentence +
  clarified the `get_page`/`open_tab`/`web_search` descriptions (opened pages become the active tab →
  read with `get_page`; search once; answer when you have enough); 200 tests green; committed. A live
  re-test remains. Plan: `plan-31-read-opened-tabs.md`.
- Live-test fix #32 (2026-12-11): a research turn stalled at the 10-call cap with no answer — invisible
  `get_page` calls raced the just-opened tab's load, and the cap ended on the note. The background now
  waits for a loading active tab before extraction; the agent loop streams a final tools-disabled
  answer when the cap is hit (the partial note trails). 201 tests green; committed. A live re-test
  remains. Plan: `plan-32-read-after-open-and-answer-at-cap.md`.
- Live-test fix #33 (2026-12-11): the 10-call default cap cut off live research turns (reads + actions
  share the budget). Raised `budget.maxToolCalls` default to 100 (runaway failsafe), with a load-time
  migration for a stored 10; still editable in Settings. 202 tests green; committed. Plan:
  `plan-33-raise-tool-call-cap.md`.
- Post-3.2 fix (2026-12-11): mid-stream "Connection to the assistant was lost" banner. Root cause:
  Chrome recycles the MV3 worker after ~30s without events, and quiet turn gaps exceeded that — the
  rolling-summary provider pass forwards no panel traffic, and slow first tokens, tool rounds, and
  the 5-minute confirmation wait share the same gap. Fix: the background sends a `stream_ping` every
  20s while a turn is in flight; the panel answers `keepalive`, and the incoming port event resets
  the worker's idle timer (capped at 10 minutes per turn so a truly hung call still fails visibly).
  A mid-stream port loss now also restores the sent draft and drops the failed turn's bubbles,
  mirroring the provider-error path. Verified green: typecheck, 189 Vitest tests, lint, build.
- Phase 4 / story 1.4 (2026-12-11): built via `bmad-build` — the working indicator (E01-REQ-06)
  replaced the static "…" bubble. `lib/client.ts` forwards provider reasoning deltas
  (`reasoning_content` or `reasoning`) to an optional display hook; the agent loop emits activity
  lines around the summary pass, page read, each tool dispatch, each model round, and the cap answer;
  the background adds the confirmation wait and the post-approval tool-run line over additive
  `stream_activity`/`stream_reasoning` events. The panel renders a 1s elapsed ticker, the latest
  activity, and streamed reasoning (capped at 8,000 chars) while a turn is in flight, and clears it
  on `stream_end`, `stream_error`, or disconnect. Reasoning never enters the assistant text,
  `messages`, or persistence (AD-6 shape unchanged). New `lib/working-indicator.test.tsx` (fake port,
  fake timers, 6 cases) plus 3 client and 4 agent-loop tests. Verified green: typecheck, 215 Vitest
  tests (12 files), lint, build, INV-1 grep. Quick-lens review: 5 findings → 3 patches (post-approval
  activity, ARIA live-region scope, teardown tests), 2 false; 0 deferred. Plan status `built`
  (`tickets/epic-chat-core/tickets/story-the-working-indicator-shows-progress-while-a-turn-runs-plan.md`).
  Ticket hitl is false; the reasoning-model live demo is optional. Next: story 1.5 (sanitized
  Markdown), then 3.3 (screenshot).
- Phase 4 / story 1.5 (2026-12-11): built via `bmad-build` — sanitized Markdown rendering
  (E01-REQ-07, INV-3). `react-markdown` 10.1.0 + `remark-gfm` 4.0.1 render assistant bubbles as
  React elements (no `dangerouslySetInnerHTML`, no `rehype-raw`): headings, lists, emphasis, inline
  and fenced code, links, and GFM tables; raw HTML is escaped as visible inert text; images render
  as alt text. Only assistant bubbles render Markdown; user bubbles stay plain and stored content
  remains raw Markdown (AD-6). `lib/links.ts` provides the shared `isHttpUrl` guard and
  `openHttpLink`; only http(s) links render as anchors, clicks are `preventDefault()`ed and posted as
  an additive `open_link` panel→background message, and the background re-validates and opens the
  tab. `MarkdownContent` is memoized so the working-indicator ticker does not re-parse completed
  messages. New `lib/markdown.test.tsx` (8 cases) and `lib/links.test.ts` (6 cases). Verified green:
  typecheck, 229 Vitest tests (14 files), lint, build, INV-1 grep. Quick-lens review: 5 findings →
  2 patches (`openHttpLink` background test, memoization), 1 low rejected, 2 false; 0 deferred. Plan
  status `built`
  (`tickets/epic-chat-core/tickets/story-assistant-output-renders-as-sanitized-markdown-plan.md`).
  Ticket hitl is false; the formatted-reply/link/injection live demo is optional. Next (last story):
  story 3.3 (vision-gated screenshots), then Phase 5.
- Phase 4 / story 3.3 (2026-12-11): built via `bmad-build` — vision-gated screenshots
  (E03-REQ-10/11), completing the MVP tool set. `provider.vision` is a manual per-model setting
  (Settings checkbox "Model supports vision (enables screenshots)"). The registry declares a
  read-only `screenshot` tool with `requiresVision`; `toolSchemas({ vision })` omits it for
  non-vision models and dispatch refuses a hallucinated call. On a vision request, `lib/screenshot.ts`
  captures the visible active tab (`chrome.tabs.captureVisibleTab`, JPEG quality 70) after refusing
  blocked/non-http(s) pages, and the agent loop attaches the image after the tool batch as a
  user-role `imageUrl` message whose text is a labeled `<page_data status="screenshot">` data block
  (AD-3/INV-3); `lib/client.ts` serializes it to OpenAI `text` + `image_url` parts. The image is
  loop-internal and never persisted (AD-6). The system prompt now names attached screenshots as
  data. New `lib/screenshot.test.ts` plus registry/agent-loop/client/settings/form tests. Verified
  green: typecheck, 244 Vitest tests (15 files), lint, build, INV-1 grep. Quick-lens review: 5
  findings → 3 patches (delimited screenshot data, http(s) capture policy, read-only `needs` check),
  2 false; 0 deferred. Post-build `/review` fixes: only the latest screenshot retained in context,
  streaming Markdown deferred to `stream_end`, shared tool-visibility predicate and activity
  formatter, shared panel test harness (246 tests). Plan status `built`
  (`tickets/epic-browser-actions/tickets/story-vision-gated-screenshots-plan.md`). Ticket hitl is
  false; the vision-model live demo is optional. Next: Phase 5 (verify & document).
- Phase 5 (2026-12-11): verify & document in progress. Automated checks green: typecheck; Vitest
  15 files / 246 tests; ESLint; Chromium build `.output/chrome-mv3` (548.91 kB total); Firefox
  build `.output/firefox-mv2` (MV2 with the `sidebar_action` side-panel shim, 548.94 kB; two
  non-blocking WXT warnings — Firefox wants an extension ID and `data_collection_permissions`).
  `tickets.py status`: 11/11 tickets built, 0 open questions (the 3.x epic-gate link is formality).
  README refreshed (queued-messages feature, Firefox load steps, secondary-target wording). The
  manual demo checklist — OKR-1..3, blocked-URL/decline/auto-approve paths, optional 1.3/1.4/1.5/3.3
  demos, Firefox load — lives in `_local/PHASE5-VERIFICATION.md`; load unpacked and the real key are
  human. Phase 5 closes after that human pass; record Pass/Fail in the checklist and note any
  findings there. **2026-12-13: user confirmed OKR-1 (conversations survive restarts) and OKR-2
  (page-aware Q&A) passed.** OKR-3, the optional demos, and the Firefox load remain.

## Phase 6 — panel UX improvements (2026-12-13, built)

The user's next batch of live-use requests; all seven are implemented (plan:
`_bmad-output/initiative-browser-ai-assistant/plan-34-panel-ux-phase6.md`):

1. **Stop button** — while a turn streams, Stop sits next to Send; `chat_cancel` aborts the provider
   call. The background persists the user turn + partial reply (or a stopped note), the panel keeps
   the partial bubble, and the agent loop will not start another round or execute more tools after an
   abort.
2. **Copy response** — a per-turn Copy button copies the raw assistant content (action lines
   included) with a "Copied" state; `clipboardWrite` added to the manifest.
3. **Conversation history + delete** — the header select is replaced by a History page (title + local
   date, active marker) with open, New, Back, and inline-confirm delete. `conversation_delete` removes
   the conversation and its messages in one Dexie transaction; deleting the open conversation resets
   the panel. History/New are disabled mid-turn.
4. **Model chip** — the composer footer shows `Preset · model` and opens Settings.
5. **Image + document attachments** — max 4 images (PNG/JPEG/WebP/GIF, 4 MB each) and 5 text
   documents (200 KB each); images become `image_url` parts, documents labeled/sanitized
   `<document_data>` blocks. Stored turns keep a `[Attached …]` text summary; payloads are
   loop-internal.
6. **Voice input** — mic records up to 60 s, transcodes to mono 16-bit WAV for OpenAI `input_audio`,
   gated by the new `provider.audioInput` settings checkbox; the original container is used if
   decoding fails.
7. **Segmented turns** — `[Action]` lines render as their own cards, reply segments as Markdown
   bubbles, and the finished turn's reasoning as a collapsible card (display-only). Streaming stays a
   plain-text bubble until `stream_end`.

Follow-up from live use (2026-12-13, plan-35): the Copy button moved to a footer under the turn and
copies **only the final report block** (action lines and earlier progress narration excluded), with
completion time, duration, and `≈t/s`.
Research reports now cite sources: the content-script extraction includes a bounded, deduped http(s)
link list inside the page block (`lib/page-links.ts`; ≤60 links / 6k chars in `wrapPageData`), and the
system prompt requires a direct URL per reported item (Source column in tables) and forbids inventing
URLs. `turnMeta`/`reasoning` are display-only and stripped from port history.

Verification: `npm run typecheck`, `npm test` (21 files / 291 tests), `npm run lint`, `npm run build`
(Chromium, 573.68 kB total), `npm run build:firefox` (MV2, 573.71 kB; the usual two non-blocking
warnings). Remaining human probes: attachments and voice against a real provider key (provider/model
`input_audio` support varies), the new stop/copy/history/card demos, and a live research report that
shows direct per-item URLs.

## Backlog — user-requested improvements (2026-12-11)

Captured from live use (details in `FOLLOWUP.md` #26–29). The user chose these before story 3.3 on
2026-12-11; #28 is done and #26/#27/#29 are ticketed as refined stories 1.3/1.4/1.5 (epic-chat-core,
one ordered lane — build in this order via `bmad-build`):

1. **Queued messages** — send while a turn is streaming; dispatch queued messages in order.
   → **story 1.3** — **built 2026-12-11** (panel-side queue, per-item cancel, ordered dispatch).
2. **Richer working indicator** — reasoning/thinking visibility, elapsed time, and tool activity
   (Cline/Kilo-style) instead of the static "…" bubble. → **story 1.4** — **built 2026-12-11**
   (elapsed ticker, activity lines, streamed reasoning; display-only).
3. **Act instead of asking "proceed"** — **done 2026-12-11**: prompt fix in `lib/context.ts`
   (confirmation is decided by the panel's settings; the model calls tools directly and never asks
   in chat; declined-no-retry preserved); tests pin it. See Notes above and FOLLOWUP #28.
4. **Rich-text assistant output** — render Markdown (sanitized) instead of raw text.
   → **story 1.5** — **built 2026-12-11** (react-markdown + remark-gfm; raw HTML inert; http(s)-only
   links opened by the background).