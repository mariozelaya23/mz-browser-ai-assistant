# HANDOFF — MZ browser AI Assistant

Read this file first in any new conversation, then `_local/TODO.md`.

## Project

MZ browser AI Assistant ("VS Code for the browser"): side-panel chat + agent that reads the active
page and acts on the browser. User: Mario Zelaya. Local repo:
`C:\Users\Mario Zelaya\Documents\browser-ai-assistant` (git, identity configured globally:
Mario Zelaya / mariozelaya23@gmail.com). Public repo (2026-12-10):
`https://github.com/mariozelaya23/mz-browser-ai-assistant` (origin, public, MIT).

## Ground rules (user-mandated)

- **BMad Method V7 mandatory** for planning and development. Skills in `.agents/skills/`
  (26 skills: core-tools + method, v7.2.1), runtime in `_bmad/`, planning artifacts and the
  ticket tree in `_bmad-output/` (config: `_bmad/config.toml`, project_name
  `browser-ai-assistant`, output_folder `{project-root}/_bmad-output`, repo_topology
  `monorepo`; active initiative set in `_bmad/custom/config.user.toml` — gitignored local state).
- **Small phases**: implement → test → commit (only if clean) → update all four `_local/` docs →
  hand off instructions for the next fresh conversation. A phase may span conversations.
- **No application code before the Phase 2 planning artifacts are approved by the user.**
  (Artifacts produced and approved 2026-12-09; Phase 3 onward builds application code.)
- Report everything in `_local/` docs (TODO / ARCHITECTURE / FOLLOWUP / HANDOFF). Mandatory.
- **Never commit API keys or secrets**; provider keys exist only in `chrome.storage.local`.
- `AGENTS.md` at repo root carries the managed agent-instructions block
  (`bmad-project-context`); commands refreshed for the Phase 3 scaffold (2026-12-09).

## Environment (verified 2026-12-09)

Node v22.13.0 · npm 11.21.3 · git 2.47.1 · uv 0.7.19 · Windows (PowerShell 5.1) · Kilo CLI.

## State after Phase 4 (all 8 stories) + Phase 5 verification (2026-12-11)

Phase 1 (commit `b7f7e9d`): git init; BMad V7 installed; `bmad setup`; `_local/` docs.
Phase 2 (commit `70ab51d`): all planning artifacts produced, validated, and **approved by the user**.
Phase 3 (this phase): **story 1.1 "First streamed conversation from the side panel" built via
`bmad-build` and committed** — the WXT scaffold + first chat story.

- `AGENTS.md` — managed block created via `bmad-project-context` (greenfield; user brought no extra
  rules); commands refreshed for the Phase 3 scaffold (2026-12-09).
- `_bmad-output/initiative-browser-ai-assistant/initiative-browser-ai-assistant.md` — initiative
  spec: CAP-1..3, INV-1..4, OKR-1..3 (demo-measured), boundaries, dated decisions.
- `_bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md`
  — authoritative architecture (arch-spine, status final): AD-1..AD-8, consistency conventions,
  contract index, capability map, deferred decisions, assumptions.
- `tickets/` — 3 epics in build order (`epic-chat-core` → `epic-page-reading` →
  `epic-browser-actions`), **7 refined stories**. `tickets.py status`: all clean, 0 open
  questions, first ready entry **1.1** "First streamed conversation from the side panel"
  (hitl: user loads unpacked extension + supplies a real provider key). Story 1.1 folds in the
  WXT scaffold; there is no separate scaffold story.
- Open decisions resolved with the user (2026-12-09): screenshot **included, vision-gated**;
  **DuckDuckGo** default for web_search; AGENTS.md **done**. See `FOLLOWUP.md` (new items 19–21
  are build-time confirmations, not blockers).
- Validation: `tickets.py status`/`trace` clean on all epics; `spec_lint.py` zero findings on
  initiative + 3 epics + 7 stories.
- **Application code now exists** at the repo root: `entrypoints/` (`background`, `sidepanel`,
  `content`), `lib/` (`client`, `settings`, `platform`, `db`), `types.ts`. Stack pinned (arch spine §Stack):
  WXT 0.21.5, React 19.3.1, TypeScript 5.9.3, Vitest 5.1.2; Dexie 4.4.7 (story 1.2) + fake-indexeddb
  6.2.9 (dev).
- Story 1.1 delivers four provider presets (OpenCode Go / OpenCode Pay-as-you-go / OpenRouter /
  Custom), settings (preset/key/model/gate) in `chrome.storage.local`, an OpenAI-compatible fetch+SSE
  streaming client in the background, and a streaming side-panel chat with `{ step, message }` errors
  and draft preservation. Page reading (2.1) and browser actions (epic 3) were not built at that
  point.
- Verification green: `npm run typecheck`, `npm test` (20 Vitest tests), `npm run lint`, `npm run build`
  (`.output/chrome-mv3`), INV-1 grep clean. Plan status `built`
  (`tickets/epic-chat-core/tickets/story-first-streamed-conversation-plan.md`). Quick-lens review:
  3 patches applied (mid-stream failure cleanup, port-disconnect abort + UI reset, trim-on-save),
  1 deferred (OpenCode Go `User-Agent` — Chromium strips it; `deferred-work.md` + FOLLOWUP #4).
- **Hitl PASSED (2026-12-09):** loaded unpacked in Chrome; a real OpenCode Go key streamed a reply
  end-to-end after selecting the model slug from the settings model picker. Story 1.1 acceptance
  verified; Phase 3 exit met. Two post-build fixes landed: MV3 port reconnect (`6897d92`) and the
  settings model picker (`5de6700`).
- **Story 1.2 "Conversations persist and resume across restarts" built (2026-12-09):** Dexie
  (IndexedDB) conversation + message persistence, written only by the background (AD-6). New
  `lib/db.ts` (schema `conversations: 'id, updatedAt'`, `messages: '++id, conversationId'`;
  `deriveTitle`/`persistTurn`/`listConversations`/`loadMessages`) + `lib/db.test.ts`; successful turns
  persist user+assistant in one transaction, failed turns persist nothing; the side panel lists prior
  conversations, auto-resumes the most recent on open, and switches via a header select + New button
  (E01-REQ-04 / OKR-1). `types.ts` gained `ConversationSummary`/`StoredMessage`, conversation port
  messages, `conversationId` on `chat_send`, and a `'store'` error step. Dexie 4.4.7 +
  fake-indexeddb 6.2.9 pinned (arch spine §Stack). Verification green: typecheck, 32 Vitest tests,
  lint, build, INV-1 grep. Quick-lens review: 4 patches applied (auto-resume/New race, send-during-load
  guard, shared row types, receipt logs), 0 deferred. Plan status `built`
  (`tickets/epic-chat-core/tickets/story-conversations-persist-and-resume-plan.md`).
- **Hitl PASSED (2026-12-09) for story 1.2:** closed and reopened the browser; both conversations were
  listed in the switcher and each resumed with its own history (OKR-1 Good band: multiple
  conversations coexist and switch cleanly). This also confirms IndexedDB works inside the MV3
  service worker — FOLLOWUP #5 resolved, no `chrome.storage.local` fallback needed.
- **Story 2.1 "Assistant answers from the live page" built (2026-12-09):** the content-script page
  reader + `get_page` tool + tool-execution loop are born (AD-3, AD-5, AD-7). New `lib/context.ts`
  (system prompt with the never-instructions rule, `<page_data>` data wrapper as a trailing user-role
  block, `buildTurnContext`, `isBlockedPageUrl` INV-4 gate), `lib/tools.ts` (AD-7 registry, `get_page`,
  `mutates: false`, error-string dispatch), `lib/agent-loop.ts` (`runAgentTurn`: fresh extraction per
  turn → streamed rounds → registry dispatch → results fed back; hardcoded 10-round cap, new `'tools'`
  error step). `lib/client.ts` gained `tools` in the body + `delta.tool_calls` accumulation (returns
  `{ toolCalls }`); `entrypoints/content` answers `page_extract` (innerText, 20k cap); the background
  resolves the active tab (`lastFocusedWindow`), gates it through the blocklist, and messages the
  content script with a timeout — any failure yields the unavailable note and the turn continues
  (E02-REQ-03). `types.ts` extended; persistence unchanged (user+assistant only; tool results stay
  loop-internal). Verification green: typecheck, 78 Vitest tests, lint, build. Quick-lens review:
  2 patches applied (blocklist `brave:`/`chrome-untrusted:`; trailing-dot Web Store host), 1 deferred
  (tool-call delta field robustness — `deferred-work.md`, settled by the hitl `get_page` probe),
  1 false. Plan status `built`
  (`tickets/epic-page-reading/tickets/story-assistant-answers-from-the-live-page-plan.md`).
  **Story 2.1 hitl PASSED (2026-12-09):** live page Q&A summarized an arbeitnow.nl job listing
  correctly from the fresh extraction (E02-REQ-06 / OKR-2); a same-conversation follow-up after
  navigating away from the New Tab reflected the new page with no stale text (AD-5 / E02-REQ-02); the
  `chrome://newtab` turn reported content unavailable and completed (E02-REQ-03 / INV-4); the model
  correctly reported having no web-search tool (epic 3 boundary). The optional forced `get_page`
  probe was skipped at the user's discretion — FOLLOWUP #4(b) and the deferred delta-shape item in
  `deferred-work.md` stay open. Budget truncation / rolling summary / configurable cap are story 2.2;
  browser actions (epic 3) were not built at that point.
- **Hitl observations (2026-12-09):** on the Chrome New Tab (`chrome://newtab`) the assistant
  reported page content unavailable and completed the turn — E02-REQ-03 / INV-4 verified live — and
  the model correctly stated it has no web-search tool (epic 3 boundary; the registry holds only
  `get_page`). Operational note: removing and re-loading the unpacked extension clears
  `chrome.storage.local` + IndexedDB (Chrome wipes extension data on removal), so settings and
  conversations reset on every reload — expected, not a bug; reconfigure after reload. Seed-page Q&A
  then verified live (2026-12-09): on an arbeitnow.nl job listing the assistant summarized the live
  page correctly (role, location, requirements, pay) — E02-REQ-06 / OKR-2 — and the same-conversation
  follow-up after navigating away from the New Tab reflected the new page with no stale text
  (AD-5 / E02-REQ-02 live). The optional forced `get_page` round-trip probe was skipped at the
  user's discretion; FOLLOWUP #4(b) and the deferred delta-shape item in `deferred-work.md` stay open.
- **Story 2.2 "Long conversations stay within the context budget" built (2026-12-09):** the
  settings-driven budgets completed the context layer. New `lib/tokens.ts` (≈4 chars/token estimator)
  and `lib/summary.ts` (rolling summary); `wrapPageData(page, pageTokens)` truncates page text and
  `get_page` results to `budget.pageTokens` (default 8000) inside the wrapper with a visible marker
  (E02-REQ-04); when estimated history exceeds `budget.summaryThreshold` (default 6000 — an absolute
  estimated-token count per the 2026-12-09 user decision; "60–70% of model context" is the tuning
  guideline) older messages roll into one labeled `<conversation_summary>` message (user role, INV-3)
  keeping the 8 most recent verbatim, with a drop-oldest fallback on summary-call failure and an
  abort rethrow so a panel disconnect still ends the turn (E02-REQ-05); `budget.maxToolCalls`
  (default 10) replaced the hardcoded cap — a cap hit completes the turn with a visible
  partial-results report instead of an error, enforced in the dispatch path so an exactly-at-cap turn
  still gets its answer round and a truncated batch never leaves a dangling tool call (E02-REQ-07).
  Content-script valve raised 20k → 40k chars so the budget is the effective control; three budget
  number inputs in the settings form; budgets clamp on load (`BUDGET_MINIMUMS`). Verified green:
  typecheck, 102 Vitest tests, lint, build (`.output/chrome-mv3`), INV-1 grep. Quick-lens review:
  8 findings → 2 patches applied (summary catch rethrows on abort; cap enforcement moved to the
  dispatch path), 4 false, 2 low rejected, 1 deferred (malformed-tool-call retry limit —
  `deferred-work.md`, bounded today by `maxToolCalls`; FOLLOWUP #20 resolved). Plan status `built`
  (`tickets/epic-page-reading/tickets/story-long-conversations-stay-within-budget-plan.md`). Ticket
  hitl is false — unit tests carry acceptance; the E02-REQ-05 manual demo (a long conversation rolls
  into a summary and follow-ups still answer well) is recommended, not required. Epic-page-reading
  is complete; browser actions (epic 3) are NOT built.
- **Story 3.1 "Navigation, tabs, and search behind the confirmation gate" built (2026-12-10):** epic 3's
  safety machinery and first acting tools. `lib/tools.ts` now holds six tools: `navigate`, `open_tab`,
  `web_search` (`mutates: true`) and `list_tabs`, `switch_tab` (read-only, auto-execute), beside
  `get_page`. Dispatch runs validate → gate → execute → log (AD-4/AD-7); with `gate.confirmEnabled`
  on, the background posts `action_confirm` over the panel port and waits for `action_confirm_result`
  (per-port pending map keyed by confirmId; 5-minute timeout; disconnect/abort fails closed as a
  decline). Confirm executes and logs; decline logs and is fed back to the model; read-only tools skip
  the gate. Blocked/non-http(s) targets are refused before any prompt and reported to the model
  (INV-4), including `switch_tab` against an internal/non-http tab; tab-derived rows are wrapped in a
  sanitized `<tabs_data>` block (AD-3). `web_search` opens `search.engine` + the encoded query (blank
  = DuckDuckGo; new settings text field). Action-log lines (`[Action] tool → target — outcome`) stream
  into the assistant text and persist with the assistant message on successful turns. Background owns
  the `chrome.tabs` operations; the panel renders a Confirm/Decline bar. Verified green: typecheck,
  132 Vitest tests, lint, build (`.output/chrome-mv3`), INV-1 grep. Quick-lens review: 7 findings →
  3 patches applied (blocked `switch_tab` refusal logging, AD-3 `<tabs_data>` wrapping, full http(s)
  policy for tab tools), 1 false, 2 low rejected, 1 deferred (action-log durability on failed turns —
  `deferred-work.md`). Plan status `built`
  (`tickets/epic-browser-actions/tickets/story-navigation-tabs-and-search-behind-the-gate-plan.md`).
  Ticket hitl is false — unit tests carry acceptance; the story 3.1 manual demo (gate-confirmed search,
  decline, `chrome://` refusal, tab overview) is recommended, not required. Stories 3.2/3.3 are NOT
  built.
- **Story 3.4 "Auto-approve browser actions by category" built (2026-12-10):** per-category
  auto-approve for navigation & tabs (`navigate`, `open_tab`), web search (`web_search`), and page
  actions (inert until 3.2). Settings has three toggles (default off; disabled while the gate is off),
  and each confirmation prompt offers "Don't ask again for this category". Auto-approved categories
  execute without a prompt only while the gate is ON and log `auto-approved`; other categories still
  prompt; blocked/non-http(s) targets are still refused before the gate. The panel persists only the
  remembered key via `saveAutoApprove` (AD-6; no lost updates), while the agent loop updates the live
  turn settings so later same-turn calls skip the prompt. Verified green: typecheck, 144 Vitest tests
  (9 files, incl. SSR settings-form test), lint, build. Quick-lens review: 7 findings → 6 patches
  (persistence ownership/lost update, category-isolation tests, arch-spine setting keys, INV-4 trace,
  docs) and 1 false; no deferrals. Plan status `built`
  (`tickets/epic-browser-actions/tickets/story-auto-approve-browser-actions-by-category-plan.md`).
  Ticket hitl is false; the manual auto-approve demo is recommended.
- **Public release (2026-12-10):** extension display name is **MZ browser AI Assistant** (manifest,
  side-panel title, header); README + MIT LICENSE added; `.gitignore` covers `.env*`; tracked
  files and git history were audited for secret literals and private keys (clean). Published as a
  public GitHub repo with `origin` set; see Project above. Remaining 3.2/3.3 are still unbuilt.
- **Story 3.2 "Click, type, and scroll on the page" built (2026-12-10):** the page-interaction
  actor and three acting tools. New `lib/page-actor.ts` — pure DOM functions run from
  `entrypoints/content` over a new `page_action` message: text-first target resolution (visible
  text, aria-label, placeholder, associated label; exact > prefix > contains; deepest exact match
  wins so role wrappers never shadow inner controls; hidden elements and hidden subtrees skipped),
  synthetic click events, typing via the native value setter + `input`/`change` (React-compatible,
  label-following), window scroll (default 600px, clamped 100–5000) or `scrollIntoView` for a named
  element. `click`/`type`/`scroll` joined the registry as `mutates: true` tools in the `page-actions`
  category — activating story 3.4's auto-approve category — behind the unchanged validate → gate →
  execute → log dispatch (a per-tool `needs` guard replaced the blanket tabs check). Background
  `runPageAction` refuses browser-internal/unavailable pages before any content-script message
  (INV-4) with a 10s timeout; not-found/blocked/unresponsive outcomes flow through the existing
  failure path (`failed:` log lines). The system prompt teaches text targets. happy-dom 21.0.4 added
  as the dev-only DOM test double (pinned in arch spine §Stack). Verified green: typecheck, 189
  Vitest tests (10 files), lint, build, INV-1 grep. Quick-lens review: 7 findings → 4 patches
  applied (hidden-ancestor visibility, role-wrapper shadowing, clamp-mismatched scroll target,
  over-promising schema wording), 2 false, 0 deferred. Plan status `built`
  (`tickets/epic-browser-actions/tickets/story-click-type-and-scroll-on-the-page-plan.md`). Ticket
  hitl is false — unit tests carry acceptance; the manual demos (FOLLOWUP #22/#24) are recommended.
- **Post-3.2 fix (2026-12-11): mid-stream connection loss.** The panel's "Connection to the
  assistant was lost" banner fired during long turns: Chrome recycles the MV3 worker after ~30s
  without events, and quiet gaps exceeded it (the rolling-summary provider pass forwards no panel
  traffic; slow first tokens, tool rounds, and the 5-minute confirmation wait share the gap). The
  background now sends a `stream_ping` every 20s while a turn is in flight; the panel answers
  `keepalive`, and the incoming port event resets the worker's idle timer (capped at 10 minutes per
  turn so a truly hung call still fails visibly). A mid-stream port loss now also restores the sent
  draft and drops the failed turn's bubbles, mirroring the provider-error path. Verified green:
  typecheck, 189 Vitest tests, lint, build.
- **Improvement requests captured (2026-12-11, user):** queued messages while a turn streams; a
  richer working indicator with reasoning visibility (Cline/Kilo-style) instead of the static "…"
  bubble; the model should act instead of asking "shall I proceed?" even with all auto-approve
  categories checked (prompt fix in `lib/context.ts`); and Markdown-rich rendering of assistant
  output. Details in `FOLLOWUP.md` #26–29 and `TODO.md` "Backlog"; schedule after story 3.3 /
  Phase 5 per the user.
- **Improvement fix #28 "Act instead of asking 'proceed'" built (2026-12-11):** the system prompt
  told the model that mutating actions need the user's confirmation, so it asked "shall I proceed?"
  in chat instead of calling tools — even with auto-approve on. `lib/context.ts` now states that
  whether an action needs confirmation is decided by the panel's settings, not by the model: call
  the tool directly when the user asks for an action, never ask for permission in chat; the
  declined-no-retry rule is preserved. `lib/context.test.ts` pins the wording. Verified green:
  typecheck, 190 Vitest tests, lint, build. Quick-lens review: 3 findings → 2 patched (gate-off
  wording rephrased config-independently; docs-before-commit), 0 deferred. Plan status `built`
  (`_bmad-output/initiative-browser-ai-assistant/plan-28-act-instead-of-asking.md`). Real-key
  behavior check is an optional hitl probe (fold into the next live demo).
- **Improvement backlog planned (2026-12-11):** FOLLOWUP #26/#27/#29 are ticketed as refined
  stories in **epic-chat-core** — **1.3 "Messages sent during a turn queue and send in order"**
  (E01-REQ-05), **1.4 "The working indicator shows progress while a turn runs"** (E01-REQ-06),
  **1.5 "Assistant output renders as sanitized Markdown"** (E01-REQ-07, binds INV-3). One ordered
  lane (1.3 → 1.4 → 1.5: shared App.tsx send/streaming/render state machine), ahead of story 3.3;
  the user approved all three (assumptions live in the story Notes: failed queued turn continues
  the queue; switch/New clears the queue; queue and reasoning are ephemeral; assistant-only
  Markdown with http(s)-only links; Markdown library chosen at build and pinned in arch spine
  §Stack). Validated: spec_lint 0 findings, `tickets.py trace` clean, status clean. No `ux-*` run
  (hobby stakes; Decision recorded in the epic Notes).
- **Story 1.3 "Messages sent during a turn queue and send in order" built (2026-12-11):** the
  panel-side send queue (E01-REQ-05). Messages sent while a turn streams park in a transient
  React-state queue (never persisted) rendered as a queue strip with per-item cancel; when the turn
  ends the oldest dispatches as its own `chat_send` carrying the completed history, and a
  `queuedTurnRef` flag keeps a failed queued turn from clobbering the composer draft typed during the
  turn. Switching conversation or New clears the queue; a dead-port dispatch rolls back its
  optimistic bubble. The background turn protocol (AD-2 — one `chat_send` per turn) and the
  persistence path (AD-6) are unchanged: the queue lives entirely in the side panel. New
  `lib/message-queue.test.tsx` (happy-dom component tests against the real `App` with a fake chrome
  port, 7 cases); no new dependency. Verified green: typecheck, 197 Vitest tests, lint, build, INV-1
  grep. Quick-lens review: 4 findings → 2 patches applied (dead-port dispatch drops its undelivered
  bubble; `connectPort()` moved inside the effect's `try` so an invalidated-context throw cannot
  crash the panel), 2 false; 0 deferred. Plan status `built`
  (`tickets/epic-chat-core/tickets/story-messages-sent-during-a-turn-queue-and-send-in-order-plan.md`).
  Ticket hitl is false; the manual queue demo is recommended.
- **Live-test fix #30: tool calls failed the second provider round (2026-12-11):** live testing (side
  panel against a real key) showed every turn that used a tool ending in
  `HTTP 400: messages[4].tool_call_id: expected a non-empty string` after the first tool executed —
  the client sent loop-internal camelCase `toolCalls`/`toolCallId` verbatim, so no OpenAI
  `tool_calls`/`tool_call_id` ever reached the gateway (latent since story 2.1; unit tests mock the
  client). `lib/client.ts` now serializes outgoing messages to the wire format and assigns a generated
  `call_<uuid>` id when a streamed call omits one; two regression tests in `lib/client.test.ts` pin
  the body shape and the fallback id. Verified green (199 Vitest tests, typecheck, lint, build);
  committed. A live real-key tool round-trip re-test is the remaining hitl probe (FOLLOWUP #4b).
  Plan: `_bmad-output/initiative-browser-ai-assistant/plan-30-tool-call-wire-format.md`.
- **Live-test fix #31: assistant stalled after opening tabs (2026-12-11):** a research-style turn spent
  all 10 tool calls on repeated `web_search`/`open_tab` and ended on the partial cap without answering.
  The opened tab is already active (`chrome.tabs.create({ active: true })`) and `get_page` reads the
  active tab, but the prompt/descriptions never told the model. Added one `SYSTEM_PROMPT` sentence and
  clarified the `get_page`/`open_tab`/`web_search` descriptions (opened pages become the active tab →
  read with `get_page`; search once; answer when you have enough). `lib/context.test.ts` pins it; 200
  tests green. A live re-test remains. Plan:
  `_bmad-output/initiative-browser-ai-assistant/plan-31-read-opened-tabs.md`.
- **Live-test fix #32: stalled at the tool cap with no answer (2026-12-11):** a live research turn
  showed 4 mutating actions but hit the 10-call cap — the invisible calls were `get_page` racing a
  just-opened tab's load (extraction "unavailable" → retries) and the cap stopped on the note with no
  answer. The background now waits for a loading active tab (settle + 15s cap) before extraction; the
  agent loop pairs over-cap calls with "skipped" results and streams one final tools-disabled answer,
  with the partial note trailing. 201 tests green. A live re-test remains. Plan:
  `_bmad-output/initiative-browser-ai-assistant/plan-32-read-after-open-and-answer-at-cap.md`.
- **Live-test fix #33: 10-call cap cut off research turns (2026-12-11):** the user hit the
  `budget.maxToolCalls` = 10 default on multiple research turns (reads and actions share the budget).
  Raised the default to 100 (runaway failsafe) and added a load-time migration so a stored 10 adopts
  the new default; the field stays editable in Settings and the loop answers at the cap. 202 tests
  green. Plan: `_bmad-output/initiative-browser-ai-assistant/plan-33-raise-tool-call-cap.md`.
- **Story 1.4 "The working indicator shows progress while a turn runs" built (2026-12-11):** the
  static "…" bubble is gone. `lib/client.ts` forwards provider reasoning deltas
  (`reasoning_content` DeepSeek-style or `reasoning` OpenRouter-style) to an optional display hook;
  the agent loop emits activity lines around the summary pass, page read, each tool dispatch, each
  model round, and the cap answer; the background adds the confirmation wait and a post-approval
  tool-run line. The panel renders a 1s elapsed ticker, the latest activity, and streamed reasoning
  (capped at 8,000 chars) while a turn is in flight, and clears it on `stream_end`, `stream_error`,
  or disconnect. Reasoning never enters the assistant text, `messages`, or persistence — the AD-6
  stored shape is unchanged. New `lib/working-indicator.test.tsx` (fake chrome port + fake timers,
  6 cases) plus 3 client and 4 agent-loop tests. Verified green: typecheck, 215 Vitest tests
  (12 files), lint, build, INV-1 grep. Quick-lens review: 5 findings → 3 patches (post-approval
  activity, ARIA live-region scope, teardown tests), 2 false, 0 deferred. Plan status `built`
  (`tickets/epic-chat-core/tickets/story-the-working-indicator-shows-progress-while-a-turn-runs-plan.md`).
  Ticket hitl is false; the reasoning-model live demo is optional.
- **Story 1.5 "Assistant output renders as sanitized Markdown" built (2026-12-11):** assistant
  bubbles now render Markdown via `react-markdown` 10.1.0 + `remark-gfm` 4.0.1 (headings, lists,
  emphasis, inline/fenced code, links, GFM tables). The renderer builds React elements — no
  `dangerouslySetInnerHTML`, no `rehype-raw` — so raw HTML is escaped and shown as inert text and
  images render only as alt text. Only assistant bubbles render Markdown; user bubbles stay plain and
  the stored content remains raw Markdown (AD-6). `lib/links.ts` provides `isHttpUrl` +
  `openHttpLink`: only http(s) links render as anchors, clicks are `preventDefault()`ed and posted as
  an additive `open_link` panel→background message, and the background re-validates and opens the
  tab (non-http(s) refused). `MarkdownContent` is memoized so the working-indicator ticker no longer
  re-parses completed messages. New `lib/markdown.test.tsx` (8 cases) + `lib/links.test.ts`
  (6 cases). Verified green: typecheck, 229 Vitest tests (14 files), lint, build, INV-1 grep;
  sidepanel chunk ~402 kB with the markdown pipeline. Quick-lens review: 5 findings → 2 patches
  (`openHttpLink` background test, memoization), 1 low rejected, 2 false, 0 deferred. Plan status
  `built`
  (`tickets/epic-chat-core/tickets/story-assistant-output-renders-as-sanitized-markdown-plan.md`).
  Ticket hitl is false; the formatted-reply/link/injection live demo is optional.
- **Story 3.3 "Vision-gated screenshots" built (2026-12-11):** the last MVP story. `provider.vision`
  is a manual per-model setting (Settings checkbox "Model supports vision (enables screenshots)").
  The registry declares a read-only `screenshot` tool with `requiresVision`; `toolSchemas({ vision })`
  omits it for non-vision models and dispatch refuses a hallucinated call. `lib/screenshot.ts`
  captures the visible active tab (`chrome.tabs.captureVisibleTab`, JPEG quality 70) after refusing
  blocked/non-http(s) pages (INV-4), and the agent loop attaches the image after the tool batch as a
  user-role `imageUrl` message whose text part is a labeled `<page_data status="screenshot">` data
  block (AD-3/INV-3); `lib/client.ts` serializes it to OpenAI `text` + `image_url` parts. The image is
  loop-internal and never persisted (AD-6); the system prompt names attached screenshots as data. New
  `lib/screenshot.test.ts` plus registry/agent-loop/client/settings/form tests. Verified green:
  typecheck, 244 Vitest tests (15 files), lint, build, INV-1 grep. Quick-lens review: 5 findings → 3
  patches (delimited screenshot data, http(s) capture policy, read-only `needs` check), 2 false, 0
  deferred. Post-build `/review` fixes: only the latest screenshot is retained in the model context,
  the in-flight assistant bubble renders plain text until `stream_end` (Markdown parsing deferred),
  the tool-visibility predicate and running-activity formatter are shared, and the panel test harness
  is shared across suites (246 tests). Plan status `built`
  (`tickets/epic-browser-actions/tickets/story-vision-gated-screenshots-plan.md`). Ticket hitl is
  false; the vision-model live demo is optional. All 8 stories are built.
- **Phase 5 verification (2026-12-11, HEAD `bf6ab9c`):** automated checks green — `npm run
  typecheck`, Vitest 15 files / 246 tests, `npm run lint`, `npm run build`
  (`.output/chrome-mv3`, 548.91 kB total) and `npm run build:firefox` (`.output/firefox-mv2`, MV2
  with the `sidebar_action` side-panel shim, 548.94 kB; two non-blocking WXT warnings: Firefox wants
  an extension ID and `data_collection_permissions`). `tickets.py status`: 11/11 tickets built,
  0 open questions (the 3.x epic-gate link is formality only). README refreshed for usage drift
  (queued-messages feature, Firefox load steps, secondary-target wording). The manual demo checklist
  — OKR-1..3, blocked-URL/decline/auto-approve paths, optional 1.3 queue / 1.4 working indicator /
  1.5 Markdown-link-injection / 3.3 vision demos, and the Firefox temporary load — is in
  `_local/PHASE5-VERIFICATION.md`; load unpacked and real-key steps are human. Phase 5 stays open
  until that pass is signed off. **2026-12-13: the user confirmed OKR-1 (conversations survive
  restarts) and OKR-2 (page-aware Q&A) passed**; OKR-3, the optional demos, and the Firefox
  temporary load remain.
- **Phase 6 — panel UX improvements built (2026-12-13, uncommitted):** seven live-use requests from
  the user, all implemented (plan `plan-34-panel-ux-phase6.md`). (1) Stop button — `chat_cancel`
  aborts the turn; the background persists the user turn + partial reply (or a stopped note), and
  the agent loop refuses further model rounds/tool dispatches after an abort. (2) A footer under each
  finished turn with Copy (final report block only — action lines and progress narration excluded;
  plan-35 follow-up), completion
  time, duration, and `≈t/s`, with `clipboardWrite` in the manifest. (3) The conversation select
  became a History page with title/date rows and
  inline-confirm delete (`conversation_delete` → one Dexie transaction removing the conversation and
  its messages); History/New are locked mid-turn. (4) The composer footer shows a clickable
  `Preset · model` chip. (5) Image (max 4, 4 MB) and text-document (max 5, 200 KB) attachments;
  images ride as `image_url` parts, documents as labeled/sanitized `<document_data>` blocks, and
  history stores a `[Attached …]` summary only. (6) Voice notes: ≤60 s MediaRecorder → mono 16-bit
  WAV (`lib/audio.ts`) → one OpenAI `input_audio` part, gated by the new `provider.audioInput`
  setting. (7) Segmented turns: `[Action]` lines render as their own cards, replies as Markdown
  bubbles, and finished-turn reasoning as a collapsible display-only card. New libs: `attachments`,
  `audio`, `transcript`, `time`, `clipboard`, `page-links`; types gained `TurnAttachments`/
  `AudioAttachment`/`PageLink`/`TurnMeta`, `ChatMessage.imageUrls`/`audio`/`reasoning`/`turnMeta`,
  `STOPPED_REPLY_NOTE`, the new port messages, and the `'input'` error step. Plan-35 follow-up: page extraction now carries a bounded/deduped http(s) link
  list (`lib/page-links.ts`) that `wrapPageData` appends as "Links on this page" (≤60 links / 6k
  chars), and the system prompt requires a direct source URL per reported item (Source column in
  tables) and forbids inventing URLs; copy writes the final report only, with time/duration/`≈t/s`
  in a bottom footer.
  No new dependencies. Verified green: typecheck, 21 files / 291 Vitest tests, lint, Chromium build
  (573.68 kB total), Firefox MV2 build (573.71 kB; the usual two warnings). Not committed — the user
  has not asked for a commit yet.

## Next conversation: Phase 6 live demos + remaining Phase 5 sign-off (hitl)

Automated work is green for both the Phase 5 checks and the Phase 6 panel UX. What remains is human:
load the unpacked extension with a real provider key and (a) work through the remaining
`_local/PHASE5-VERIFICATION.md` rows (OKR-3, optional demos, Firefox temporary load), and (b) run the
Phase 6 demo rows 6.1–6.8: stop mid-stream (then reload — the partial reply survives), Copy a
response (final report only, with footer time/duration/≈t/s), open History and delete a conversation,
check the model chip, attach an image + document, record a voice note on an audio-input model,
confirm action/reasoning/reply cards, and ask for a researched list to verify per-item source URLs.
Record
Pass/Fail; if a demo fails, capture it in FOLLOWUP and fix it as a small follow-up phase. The Phase 6
changes are currently uncommitted: commit only when the user asks. A fresh invocation:

> Read `_local/HANDOFF.md` and `_local/TODO.md` first. All 8 stories and the Phase 6 panel UX
> improvements are built; typecheck, 291 tests, lint, and both builds are green. Continue the human
> verification: Phase 5 OKR-3 + optional demos + Firefox load, and the Phase 6 stop/copy/history/
> model-chip/attachment/voice/segmented-card/citation demos. Record Pass/Fail in
> `_local/PHASE5-VERIFICATION.md` rows 6.1–6.8. If clean, mark Phase 5 done
> and Phase 6 verified in `TODO.md` and commit when the user asks; if not, log findings in FOLLOWUP
> and fix them. Follow phase rules: verify → test → update all four `_local/` docs → handoff.

## Pointers

- BMad config: `_bmad/config.toml` · shared scripts: `_bmad/scripts/` · module scripts: `_bmad/method/scripts/`
- Skills: `.agents/skills/bmad*/SKILL.md` (read the SKILL.md of the skill you invoke; follow it)
- Planning output: `_bmad-output/initiative-browser-ai-assistant/` (initiative spec, arch spine,
  `tickets/` with 3 epic folders and 7 stories)
- BMad deferrals from story reviews: `_bmad-output/initiative-browser-ai-assistant/deferred-work.md`
- Phase 6 plans: `_bmad-output/initiative-browser-ai-assistant/plan-34-panel-ux-phase6.md`,
  `plan-35-copy-and-source-citations.md`
- Ops docs: `_local/TODO.md`, `_local/ARCHITECTURE.md`, `_local/FOLLOWUP.md`, this file
- Phase 5 report + manual demo checklist: `_local/PHASE5-VERIFICATION.md`
- Agent instructions: `AGENTS.md` (managed block — refresh via `bmad-project-context`)
- Feasibility verdict and provider details: `_local/ARCHITECTURE.md` + arch spine