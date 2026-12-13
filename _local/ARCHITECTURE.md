# ARCHITECTURE — MZ browser AI Assistant (working document)

Living operational summary. The **authoritative** architecture artifact was produced in Phase 2
(2026-12-09) by the BMad architect flow: `_bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md`
(arch-spine template, status final — AD-1..AD-8, contract index, capability map, deferred
decisions). This file remains the working summary and decision record that fed it; where they
disagree, the arch spine wins and this file gets corrected.

## Feasibility verdict

**Feasible with limitations** (assessed 2026-12-09). All MVP capabilities are achievable with
stable Manifest V3 APIs. Hard constraints accepted for MVP:

1. No scripting of browser-internal pages (`chrome://`, `edge://`), Chrome Web Store, or the
   built-in PDF viewer. `file://` needs a per-browser opt-in.
2. Screenshots only of the visible tab (`tabs.captureVisibleTab`).
3. Extension-driven clicks/typing are untrusted synthetic events; some sites resist them.
4. API keys stored in `chrome.storage.local` (plaintext on disk, like local dev tools); sent only
   to the user-chosen provider endpoint; never committed to git.
5. MV3 service worker sleeps when idle (Chrome recycles it after ~30s without events); state
   persisted per message, streaming keeps it alive, and since 2026-12-11 a 20s
   `stream_ping`/`keepalive` round-trip keeps it alive through quiet turn gaps (summary pass, slow
   first token, tool rounds, confirmation waits), capped at 10 minutes per turn.
6. Prompt injection via page content is the top real-world risk: mitigations (data/instruction
   separation, confirmation gates) reduce but do not eliminate it.
7. `<all_urls>` host permission triggers a broad install warning; MVP runs unpacked (no store
   review). Publishing later increases review scrutiny.

## Targets

- **Chromium first** (Chrome, Edge, Brave): native side-panel API, richest surface.
- **Firefox second**: MV3 + core APIs align; side panel via `sidebarAction` shim (verify in
  build phase; fallback chat-in-extension-tab). **Build verified 2026-12-11 (Phase 5):** WXT
  produces `.output/firefox-mv2` (MV2) with `sidebar_action.default_panel = sidepanel.html` — the
  shim is in place. Loading the temporary add-on in Firefox is the remaining human check; the
  build prints two non-blocking warnings (extension ID, `data_collection_permissions`).
- **Safari deferred** (different packaging; not MVP).

## Stack

| Piece | Choice | Why |
|---|---|---|
| Framework | WXT | manifest generation, entrypoints, HMR, per-browser builds, TS-first |
| Language | TypeScript | safety across component message payloads |
| UI | React (side panel) | small web app; streaming UIs |
| History store | Dexie (IndexedDB) | large message volume; survives restarts |
| Settings store | chrome.storage.local | small config: provider, key, model, toggles |
| LLM client | hand-rolled OpenAI-compatible client (fetch + SSE) | one protocol covers OpenCode + OpenRouter + custom |
| Tests/lint | Vitest + WXT template defaults | shipped with template |

Pinned at the story 1.1 scaffold (2026-12-09): WXT 0.21.5, React 19.3.1, TypeScript 5.9.3, Vitest 5.1.2.
Dexie 4.4.7 pinned at story 1.2 (2026-12-09), with fake-indexeddb 6.2.9 as the Vitest IndexedDB double.
happy-dom 21.0.4 added at story 3.2 (2026-12-10) as the dev-only DOM double for the page-actor tests.
react-markdown 10.1.0 + remark-gfm 4.0.1 added at story 1.5 (2026-12-11) for safe assistant Markdown
rendering (React elements, raw HTML escaped) with GFM tables.
Exact pins are recorded in the arch spine §Stack (authoritative). The scaffold landed: `entrypoints/`
(background, sidepanel, content), `lib/` (client, settings, platform, db), `types.ts`.

## Components and data flow

```
┌──────────────────────────── Browser ────────────────────────────┐
│  Web page                    Extension                          │
│  ┌────────────┐              ┌─────────────────────────────┐    │
│  │ DOM/content│◄──read/act──►│ Content script              │    │
│  └────────────┘              │ (page reader + actor)       │    │
│                              └──────────────┬──────────────┘    │
│  ┌────────────┐              ┌──────────────▼──────────────┐    │
│  │ Side panel │◄──streaming─►│ Background service worker   │    │
│  │ chat + set │              │ (agent core: loop, tools,   │    │
│  │ tings      │              │  tabs, LLM client)          │    │
│  └────────────┘              └──────────────┬──────────────┘    │
│     History: IndexedDB ◄────────────────────┤                   │
│     Settings/key: chrome.storage.local      │ HTTPS             │
└─────────────────────────────────────────────┼───────────────────┘
                                              ▼
                        OpenCode gateway / OpenRouter / custom
                        (user key, user model choice)
```

Turn flow: user message → background assembles context (system prompt + history w/ rolling
summary + **fresh** page extraction, truncated to token budget) → streaming LLM call with tool
schemas → tool calls executed (read-only auto; mutating actions gated by user confirmation,
default ON) → results fed back → loop → final answer streamed to panel → persist to IndexedDB.

Story 2.1 (2026-12-09) implemented the read side of that flow: `entrypoints/content` answers
`page_extract` with `{ title, url, text }` (innerText, 20k char safety cap); `lib/context.ts`
assembles each turn as system prompt (never-instructions rule) + history + a trailing `<page_data>`
user-role block (INV-3) and owns the INV-4 blocklist (`isBlockedPageUrl`, checked in the background
before any content-script message); `lib/tools.ts` is the AD-7 registry (`get_page`, `mutates: false`,
schema + executor + flag declared once); `lib/agent-loop.ts` runs the turn loop (fresh extraction per
turn → streamed rounds → registry dispatch → results fed back; hardcoded 10-round cap, `'tools'`
error). Mutating tools and the gate remain epic 3.

Story 2.2 (2026-12-09) added the budget layer: `lib/tokens.ts` provides the shared ≈4 chars/token
estimator; `wrapPageData(page, pageTokens)` truncates page text (and `get_page` results, via
`ToolContext.pageTokens`) to `budget.pageTokens` inside the wrapper with a visible marker;
`lib/summary.ts` rolls older history into one labeled `<conversation_summary>` message (user role,
INV-3) when estimated history exceeds `budget.summaryThreshold`, keeping the 8 most recent messages
verbatim and falling back to drop-oldest truncation if the summary call fails (an aborted signal
rethrows — disconnect still ends the turn); `lib/agent-loop.ts` enforces `budget.maxToolCalls` in
the dispatch path — a cap hit completes the turn with a visible partial-results report streamed over
the existing channel instead of throwing. Budgets are settings (`budget.pageTokens` 8000,
`budget.summaryThreshold` 6000, `budget.maxToolCalls` 100 (raised from 10 on 2026-12-11 — a runaway
failsafe, not a working limit); clamp-on-load minimums in `types.ts`),
editable in the settings form; the content-script valve rose to 40k chars so the budget is the
effective control. Summaries are never persisted (context assembly only); persistence stays
user+assistant per turn.

Story 3.1 (2026-12-10) implemented the confirmation gate and the first acting tools (AD-4/AD-7):
`lib/tools.ts` now declares `navigate`, `open_tab`, and `web_search` as `mutates: true` and
`list_tabs`/`switch_tab` as read-only; dispatch runs validate → gate → execute → log. With
`gate.confirmEnabled` on, the background posts an `action_confirm` prompt over the panel port and
waits for `action_confirm_result` (per-port pending map, 5-minute timeout, disconnect/abort fails
closed as a decline); confirm executes, decline logs and is fed back to the model. Mutating tool
targets must be http(s) and pass `isBlockedPageUrl` (INV-4) before any prompt; `list_tabs` and
`switch_tab` apply the same policy to open tabs. Tab-derived output is wrapped in a sanitized
`<tabs_data>` block (AD-3), and `web_search` opens `search.engine` + the encoded query (blank =
DuckDuckGo). Action-log lines (`[Action] tool → target — outcome`) stream into the assistant text and
persist with the assistant message on successful turns; the background owns the chrome.tabs
operations (`navigate`, `open_tab`, `listTabs`, `activateTab`, `get`) and the panel renders the
Confirm/Decline bar. Durable action logging on failed turns is deferred (see `deferred-work.md`).

Story 3.4 (2026-12-10) added per-category auto-approve: `ActionCategory` = navigation (`navigate`,
`open_tab`), search (`web_search`), page actions (future `click`/`type`/`scroll`). With the gate ON
and a category auto-approved, dispatch executes without prompting and logs `auto-approved`; other
categories still prompt. The Settings form exposes three toggles (default off, disabled while the
gate is off), and the confirm bar offers "Don't ask again for this category". The panel persists only
that category key via `saveAutoApprove` (AD-6: settings writes stay in the panel; single-key writes
avoid clobbering a concurrent Settings save), while the agent loop updates the live turn settings so
later calls in the same turn skip the prompt. The `page-actions` category is inert until story 3.2.

Story 3.2 (2026-12-10) gave the assistant hands on the page: `lib/page-actor.ts` (pure DOM actor —
text-first target resolution against visible text, aria-labels, placeholders, and associated labels;
exact > prefix > contains; deepest exact match wins so a role-bearing wrapper never shadows its
inner control; hidden elements and hidden subtrees skipped; synthetic click events; native-setter
typing with `input`/`change`; window scroll with clamped amounts or `scrollIntoView` for a named
element) runs from the content script over a new `page_action` message. `click`/`type`/`scroll`
entered the registry as `mutates: true` tools in the `page-actions` category (activating story
3.4's auto-approve category), behind the unchanged validate → gate → execute → log dispatch; a
per-tool `needs` guard (`tabs` | `pageActions`) replaced the blanket tabs check. Background
`runPageAction` refuses browser-internal/unavailable pages before any content-script message
(INV-4) with a 10s timeout; not-found, blocked, and unresponsive outcomes flow through the existing
failure path (`failed:` action-log lines). The system prompt teaches the model that click/type
targets are matched against visible page text, labels, and placeholders. happy-dom 21.0.4 (dev-only)
backs the actor's unit tests.

Story 1.3 (2026-12-11) added the panel-side send queue (E01-REQ-05): a message sent while a turn
streams parks in a transient React-state queue (never persisted) rendered as a queue strip with
per-item cancel; when the turn ends, the oldest enqueued message dispatches as its own `chat_send`
carrying the completed history, and a `queuedTurnRef` flag keeps a failed queued turn from
clobbering the composer draft typed during the turn. Switching conversation or starting New clears
the queue; a dead-port dispatch rolls back its optimistic bubble. The background turn protocol
(AD-2 — one `chat_send` per turn) and the persistence path (AD-6) are unchanged: the queue lives
entirely in the side panel. Covered by `lib/message-queue.test.tsx` (happy-dom component tests
against the real `App` with a fake chrome port, 7 cases). No new dependency (happy-dom already
pinned at story 3.2).

Story 1.4 (2026-12-11) replaced the static "…" bubble with a working indicator (E01-REQ-06): the
panel renders a one-second elapsed ticker, the latest activity line, and streamed reasoning while a
turn is in flight. Activity and reasoning are additive Background→panel events (`stream_activity`,
`stream_reasoning`); the agent loop emits activity around the summary pass, page read, each tool
dispatch, each model round, and the cap answer, while the background adds the confirmation wait and
the post-approval tool-run line. `lib/client.ts` forwards `reasoning_content` (DeepSeek-style) or
`reasoning` (OpenRouter-style) deltas to an optional hook; they never enter `assistantText`,
`messages`, or persistence, and the panel caps the transient reasoning string at 8,000 chars. The
working area disappears on `stream_end`, `stream_error`, or port disconnect. Covered by
`lib/working-indicator.test.tsx` plus client and agent-loop tests; no new dependency.

Story 1.5 (2026-12-11) renders assistant output as sanitized Markdown (E01-REQ-07, INV-3):
`entrypoints/sidepanel/MarkdownContent.tsx` wraps `react-markdown` 10.1.0 with `remark-gfm` 4.0.1
and builds React elements — no `dangerouslySetInnerHTML` and no `rehype-raw`, so raw HTML is
escaped and shown as inert text (tables via GFM). Only assistant bubbles render Markdown; user
bubbles stay plain text, and the stored message remains the raw Markdown string (AD-6 unchanged).
Links are anchors only for http(s) targets (`lib/links.ts` `isHttpUrl`), every click is
`preventDefault()`ed and posted as an additive `open_link` panel→background message; the background
re-validates through `openHttpLink` and opens `chrome.tabs.create({ active: true })`, refusing
non-http(s) targets. Markdown images render as alt text only (no remote loads). `MarkdownContent` is
memoized so the working-indicator ticker does not re-parse completed messages; while the last
message is still streaming, the panel renders it as plain text and switches to Markdown at
`stream_end`, avoiding an O(n²) parse of the growing string.

Story 3.3 (2026-12-11) completed the tool set with vision-gated screenshots (E03-REQ-10/11):
`provider.vision` is a manual per-model setting (Settings checkbox "Model supports vision (enables
screenshots)"). The registry declares one read-only `screenshot` tool with `requiresVision: true`;
`toolSchemas({ vision })` omits it for non-vision models and dispatch refuses a hallucinated call as
defense in depth. For a vision model the background captures the visible active tab through
`lib/screenshot.ts` (`captureActiveTab`: blocked/non-http(s) pages refused before the capture call,
`chrome.tabs.captureVisibleTab` JPEG quality 70, data-URL validation), and the agent loop attaches
the image after the tool batch as a user-role `imageUrl` message whose text part is a labeled
`<page_data status="screenshot">` data block (AD-3/INV-3); `lib/client.ts` serializes it to OpenAI
`text` + `image_url` content parts. Only the latest screenshot is retained in the model context, so
repeated captures cannot grow the request body without bound. The image is loop-internal and never
persisted (AD-6). No new dependency.

Live-test fix #30 (2026-12-11): `lib/client.ts` now serializes the loop's messages to the provider
wire format (`toolCalls` → `tool_calls`, `toolCallId` → `tool_call_id`) and assigns a generated
`call_<uuid>` id when a streamed tool call omits one. Live testing showed the gateway rejected every
second round (`messages[4].tool_call_id: expected a non-empty string`) because the internal camelCase
fields were sent verbatim; the internal `ChatMessage` contract and the agent loop are unchanged. See
`plan-30-tool-call-wire-format.md`.

Live-test fix #31 (2026-12-11): the system prompt and the `get_page`/`open_tab`/`web_search` tool
descriptions now state the tab flow — opened/navigated pages become the active tab
(`chrome.tabs.create({ active: true })`) and `get_page` reads it, so the model searches once, reads
the results, and answers instead of re-searching to the tool cap. Prompt/description text only; see
`plan-31-read-opened-tabs.md`.

Live-test fix #32 (2026-12-11): extraction waits for a loading active tab (so `get_page` reads a tab
the model just opened instead of returning "unavailable"), and at the tool-call cap the agent loop
makes one final tools-disabled answer round with the partial-results note trailing — the turn now
answers instead of stopping on the note. See `plan-32-read-after-open-and-answer-at-cap.md`.

Live-test fix #33 (2026-12-11): `budget.maxToolCalls` default raised 10 → 100 (a runaway-loop
failsafe, not a working limit; reads and actions share it), with a load-time migration that adopts the
new default for a stored 10. The field remains editable in Settings. See
`plan-33-raise-tool-call-cap.md`.

Tools (MVP): `get_page`, `list_tabs`, `switch_tab`, `open_tab`, `navigate`, `web_search`,
`click`, `type`, `scroll`, and `screenshot` (vision models only via `provider.vision`).
Registry status: `get_page` (2.1), `navigate`/`open_tab`/`web_search`/`list_tabs`/`switch_tab` (3.1),
per-category auto-approve (3.4), `click`/`type`/`scroll` (3.2), `screenshot` (3.3). The MVP tool set
is complete.

Improvement backlog (planned 2026-12-11; refined stories 1.3–1.5 in epic-chat-core, built in lane
order 1.3 → 1.4 → 1.5 before story 3.3): a panel-side send queue for messages typed during a turn
(1.3, E01-REQ-05 — **built 2026-12-11**); a working indicator with elapsed time, activity lines, and
optional reasoning deltas — display-only, never persisted (1.4, E01-REQ-06 — **built 2026-12-11**);
sanitized Markdown rendering for assistant bubbles with http(s)-only link opening via the background
(1.5, E01-REQ-07, INV-3 — **built 2026-12-11**; `react-markdown` 10.1.0 + `remark-gfm` 4.0.1 pinned
in §Stack). The improvement lane is complete and story 3.3 (screenshots) is built; all 8 stories are
done — Phase 5 (verify & document) is next.

Phase 5 verification (2026-12-11, HEAD `bf6ab9c`): automated checks green — `npm run typecheck`,
Vitest 15 files / 246 tests, `npm run lint`, `npm run build` (`.output/chrome-mv3`, 548.91 kB total),
and `npm run build:firefox` (`.output/firefox-mv2`, MV2 with the `sidebar_action` shim, 548.94 kB).
The Firefox build warns about an extension ID and `data_collection_permissions` (new AMO
requirement) — neither blocks a temporary load. The manual demo checklist (OKR-1..3,
blocked/decline/auto-approve, optional 1.3–1.5/3.3 demos, Firefox load) lives in
`_local/PHASE5-VERIFICATION.md`; load unpacked and the real key are human, so Phase 5 stays open
until that pass is signed off. Ticket tree: 11/11 built, 0 open questions. User confirmed OKR-1 and
OKR-2 passed on 2026-12-13 (automated part unchanged); OKR-3/Firefox remain.

Phase 6 — panel UX (2026-12-13; plan `plan-34-panel-ux-phase6.md`). Seven Kilo-Code-parity
improvements, all panel-lane plus additive background messages:

- **Stop** — `chat_cancel` aborts the turn's `AbortController`. The background accumulates streamed
  text and, on an explicit stop, persists the user turn + partial reply (or a stopped note) instead
  of dropping it; the agent loop checks the signal before each round and each tool dispatch, so no
  further acting tools run after Stop. A disconnect or provider error still persists nothing.
- **Copy** — `AssistantTurn` renders a footer under each finished turn: a Copy button
  (`lib/clipboard.ts`: async Clipboard API with an `execCommand` fallback) that copies the final
  report block only (action-log lines and earlier progress narration are excluded), plus completion
  time, duration, and an approximate `≈t/s` rate. Display-only `TurnMeta`/`reasoning` are stripped from port history
  (`toHistory`) and never persisted; the manifest gained `clipboardWrite`. (Plan-35 follow-up.)
- **History** — the header select became a `HistoryView` page (title + local date via `lib/time.ts`,
  active marker, open/New/Back, inline-confirm delete). `conversation_delete` →
  `deleteConversation` removes the conversation and its messages in one Dexie transaction (AD-6);
  deleting the open conversation resets the panel. History/New are locked while a turn streams.
- **Model chip** — the composer footer shows `PROVIDER_PRESET_LABELS[preset] · model` and opens
  Settings.
- **Attachments** — `lib/attachments.ts` validates images (max 4; PNG/JPEG/WebP/GIF; 4 MB) and
  text documents (max 5; 200 KB; text-like extensions). The panel sends them with `chat_send`
  (`TurnAttachments`); the background builds the model user message: images as `image_url` parts,
  documents as labeled, sanitized `<document_data>` blocks (60k chars each / 120k total), and the
  transcript stores only `composeUserText` (typed text + `[Attached …]` lines). Attachments are
  loop-internal (AD-6 unchanged).
- **Voice** — mic records up to 60 s with MediaRecorder; `lib/audio.ts` decodes via Web Audio,
  downmixes to mono, and encodes 16-bit PCM WAV because OpenAI `input_audio` documents WAV/MP3.
  One `input_audio` part rides the user message. Gated by the new manual `provider.audioInput`
  checkbox (mirrors `provider.vision`); if decoding fails, the original container is sent when its
  MIME maps to a supported format.
- **Segmented turns** — `lib/transcript.ts` splits persisted assistant text into `[Action]` cards and
  reply text; `AssistantTurn` renders action cards, Markdown reply bubbles, and (after `stream_end`)
  a collapsible reasoning card from an ephemeral `ChatMessage.reasoning` field. Reasoning is never
  persisted or sent to the provider. Streaming still renders plain text until the turn ends.

Phase 6 follow-up — copy + source citations (2026-12-13, plan-35): the content-script extraction now
carries `links` (`lib/page-links.ts`: http(s) anchors with visible text, deduped, ≤80, text ≤120
chars). `wrapPageData` appends a sanitized "Links on this page" list (≤60 links / 6k chars, outside
the `pageTokens` text budget), so the initial page block and `get_page` results expose direct item
URLs. The system prompt requires each reported fact/list item to cite its source URL (a Source column
in tables), tells the model to use the link list, and forbids inventing URLs. The finished-turn
footer shows completion time/duration/`≈t/s`; `turnMeta` and `reasoning` are display-only.

Type additions: `TurnAttachments`, `DocumentAttachment`, `AudioAttachment`, `TurnMeta`, `PageLink`,
`ChatMessage.imageUrls` / `audio` / `reasoning` / `turnMeta`, `STOPPED_REPLY_NOTE`, `chat_cancel` /
`conversation_delete` panel messages, `stream_cancelled` / `conversation_deleted` background messages,
`provider.audioInput`, and the `'input'` error step. No new dependencies.

## Context, memory, token budget

- Multiple persistent conversations in IndexedDB; resumable across restarts.
- Page content re-extracted per turn; only short excerpts persisted in history.
- Per-turn context = system prompt + rolling summary + last N turns + page extraction + optional
  user attachments (Phase 6: images, labeled documents, one WAV voice note; one-shot, summarized as
  text in later history).
  Implemented (story 2.2, 2026-12-09): page text truncates to `budget.pageTokens` (default 8000,
  ≈4 chars/token); older messages roll into a labeled summary when estimated history exceeds
  `budget.summaryThreshold` (default 6000 — an absolute estimated-token count per the 2026-12-09
  user decision; the "60–70% of model context" guideline is what users apply when tuning it);
  the tool loop caps at `budget.maxToolCalls` (default 100 since 2026-12-11; a runaway guard, and the
  loop answers at the cap) with a partial-results note. All three
  are settings, editable in the settings form.
- Cross-session per-site memory: deferred epic (architecture leaves room).

## Action safety

- Confirmation gate for mutating actions (default ON, toggle in settings) — implemented 2026-12-10:
  enforced in `lib/tools.ts` dispatch (AD-4), prompted/answered over the panel port; the panel never
  decides. Decline is recorded and fed back to the model.
- Per-category auto-approve (2026-12-10): navigation & tabs, web search, page actions; default off;
  a standing user confirmation that skips prompts only for approved categories (INV-2 still holds).
- Act-don't-ask prompt rule (2026-12-11, FOLLOWUP #28): the system prompt tells the model that
  whether an action needs confirmation is decided by the panel's settings, not by the model — it
  calls tools directly when the user asks for an action and never asks "shall I proceed?" in chat;
  a declined action is not retried.
- Page actions (click/type/scroll, story 3.2, 2026-12-10): the content-script actor resolves
  text-described targets (visible text, labels, placeholders) and dispatches synthetic events; gated
  under the `page-actions` category; blocked pages are refused before any content-script message;
  synthetic-event resistance remains an accepted limitation (FOLLOWUP #7).
- Screenshots (story 3.3, 2026-12-11): read-only and vision-gated (`provider.vision`), no gate prompt;
  captures only the visible active tab, refusing blocked/non-http(s) pages before the capture call;
  the image is attached as labeled `<page_data status="screenshot">` data in the model context and is
  never persisted.
- Action log in transcript: `[Action] tool → target — done|declined|refused|failed|auto-approved`
  lines stream with the assistant text and persist with successful turns and with explicitly stopped
  turns (the partial reply is stored; Phase 6); failed/disconnected turns still persist nothing.
  Since Phase 6 the panel renders those lines as separate action cards.
- URL blocklist: never act on `chrome://`, `edge://`, Web Store, etc.; mutating tab targets must also
  be http(s). Blocked targets are refused before prompting and reported to the model.
- Page content always wrapped as data (`<page_data>`); tab overview data is wrapped in `<tabs_data>`;
  attached documents are wrapped in `<document_data>` (Phase 6); the system prompt forbids treating
  page/document text as instructions. User-attached images are explicit context, not page data.
- Stored transcripts keep only text: attachments and voice notes are loop-internal and summarized as
  `[Attached …]` lines; the finished-turn reasoning card is display-only and disappears on reload.

## Providers (verified 2026-12-09 against opencode.ai docs)

One OpenAI-compatible client; presets: **OpenCode**, **OpenRouter**, **Custom**.

### OpenCode (primary candidate — user has Go subscription + personal API keys)

- Console personal API keys (`oc_sk_...`) authenticate the gateway. Shown once at creation.
- Base URLs: pay-as-you-go `https://opencode.ai/inference`; Go `https://opencode.ai/inference/go`.
- Paths (every API serves every paid/Go text model; gateway translates):
  - OpenAI Chat Completions: `{base}/openai/v1/chat/completions`
  - OpenAI Responses: `{base}/openai/v1/responses`
  - Anthropic Messages: `{base}/anthropic/v1/messages`
  - Gemini: `{base}/google/v1beta/models/<model>:generateContent`
- Models list: `GET https://opencode.ai/inference/v1/models` (Console) or
  `GET https://opencode.ai/inference/go/v1/models` (Go).
- Usage/limits: `GET https://opencode.ai/inference/go/v1/usage` (Bearer key).
- **Go requirements:** stable `x-opencode-session` header per conversation (required) and a custom
  User-Agent like `browser-ai-assistant/1.0` (not a generic SDK name). Pay-as-you-go works from
  any client with a key. Free-tier chat models are OpenCode-only (403 elsewhere).
- Go allowance: shared 5-hour/weekly/monthly limits per subscriber; Extra Usage falls back to
  credit balance.
- To verify during build (FOLLOWUP): whether extension `fetch` can set/override User-Agent;
  tool-calling fidelity through the gateway's translation layer.

### OpenRouter (equal alternative)

- Base `https://openrouter.ai/api/v1`; OpenAI Chat Completions + tool calling + SSE streaming.
- Models: `GET /models`; auth `Authorization: Bearer sk-or-...`.

### Custom

- Any OpenAI-compatible base URL + key + model id (covers other gateways later).

Keys live only in `chrome.storage.local` at runtime; never in repo/docs.

## Permissions (manifest, MVP)

`tabs`, `storage`, `sidePanel` (Chromium; the Firefox MV2 build maps the panel to
`sidebar_action`), `clipboardWrite` (Phase 6 copy button), host_permissions `<all_urls>` (page
read/act + provider fetch without CORS issues). The manifest also declares `scripting`, which no
current code uses (content scripts are static) — a candidate for removal in a permission-hygiene
pass; the Firefox MV2 build carries the Chromium-only `sidePanel`/`scripting` names as ignored
unknown permissions.

## Phase 2 decisions recorded (2026-12-09)

- Screenshot tool: **included**, offered only when the selected model supports vision. Implemented
  2026-12-11 (story 3.3) as the manual `provider.vision` settings flag (model lists are not uniform
  about capability metadata; no runtime probe), with blocked/non-http(s) capture refusal and the
  image attached as labeled data; never persisted.
- web_search default engine: **DuckDuckGo** (`https://duckduckgo.com/?q=`), configurable via
  `search.engine`; it opens the results URL in a tab (cross-browser, no parsing).
- Gated action set: exactly navigate, open_tab, web_search, click, type, scroll;
  list_tabs/switch_tab auto-execute (non-mutating).
- Architecture knobs defaulting at build (assumptions in the spine): max 100 tool calls/turn (raised
  from 10 on 2026-12-11 — a runaway failsafe), 2 malformed-tool-call retries, page budget 6–8k tokens,
  summary threshold 60–70% of context.
- Epic/story tree: 3 epics (chat core → page reading → browser actions), 7 stories; story 1.1
  folds in the WXT scaffold. Full contracts live in `_bmad-output/`, not here.