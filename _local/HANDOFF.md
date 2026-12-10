# HANDOFF — Browser AI Assistant

Read this file first in any new conversation, then `_local/TODO.md`.

## Project

Browser AI assistant extension ("VS Code for the browser"): side-panel chat + agent that reads the
active page and acts on the browser. User: Mario Zelaya. Repo:
`C:\Users\Mario Zelaya\Documents\browser-ai-assistant` (git, identity configured globally:
Mario Zelaya / mariozelaya23@gmail.com).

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

## State after Phase 3 + stories 1.1–2.1 (2026-12-09)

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
  and draft preservation. Page reading (2.1) and browser actions (epic 3) are NOT built.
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
  **Story 2.1 is awaiting hitl** (human: load unpacked + real key — seed-page Q&A, navigate
  follow-up, `chrome://` unavailable; optional: force a `get_page` call to probe gateway tool
  fidelity, FOLLOWUP #4(b)). Budget truncation / rolling summary / configurable cap are story 2.2;
  browser actions (epic 3) are NOT built.

## Next conversation: story 2.1 hitl, then story 2.2 (context budget)

Story 2.1 is built, verified green, quick-lens reviewed, and committed — but **not yet hitl-confirmed**
(hitl is human: load unpacked + real key). Next conversation: (1) run the story 2.1 hitl demo — on
three seed pages (article, docs site, web app) ask "what is this page about?" and check the answer
cites live content; navigate to a different page and ask a follow-up (answer reflects the new page,
previous page text never appears); open a `chrome://` tab and ask (assistant states content is
unavailable, turn completes); optional but recommended: ask the assistant to re-read/use the page tool
to force a real `get_page` round-trip through the provider gateway (probes FOLLOWUP #4(b) tool-calling
fidelity + the deferred delta-shape robustness item). Then (2) record the hitl result in the four
`_local/` docs (commit if clean), and (3) build story 2.2 "Long conversations stay within the context
budget"
(`_bmad-output/initiative-browser-ai-assistant/tickets/epic-page-reading/tickets/story-long-conversations-stay-within-budget.md`)
with `bmad-build` — budget truncation (E02-REQ-04), rolling summary (E02-REQ-05), configurable
tool-call cap + partial results (E02-REQ-07; make `MAX_TOOL_ROUNDS` configurable, sanity-check the
FOLLOWUP #20 defaults). Do NOT build browser actions (epic 3) yet. Follow phase rules each phase:
implement → test → commit only if clean → update all four `_local/` docs → handoff instructions. A
fresh invocation:

> Read `_local/HANDOFF.md` and `_local/TODO.md` first. Story 2.1 (page reading + get_page tool loop)
> is built and committed but awaiting hitl. Run the story 2.1 hitl demo (seed-page Q&A, navigate
> follow-up, `chrome://` unavailable; optionally force a `get_page` round-trip), record the result in
> the `_local/` docs, then build story 2.2 "Long conversations stay within the context budget"
> (`_bmad-output/initiative-browser-ai-assistant/tickets/epic-page-reading/tickets/story-long-conversations-stay-within-budget.md`)
> using `bmad-build`. Do NOT build browser actions (epic 3) yet. Load-unpacked and real-key steps are
> human (hitl). Follow phase rules: implement → test → commit only if clean → update all four `_local/`
> docs → handoff instructions.

## Pointers

- BMad config: `_bmad/config.toml` · shared scripts: `_bmad/scripts/` · module scripts: `_bmad/method/scripts/`
- Skills: `.agents/skills/bmad*/SKILL.md` (read the SKILL.md of the skill you invoke; follow it)
- Planning output: `_bmad-output/initiative-browser-ai-assistant/` (initiative spec, arch spine,
  `tickets/` with 3 epic folders and 7 stories)
- BMad deferrals from story reviews: `_bmad-output/initiative-browser-ai-assistant/deferred-work.md`
- Ops docs: `_local/TODO.md`, `_local/ARCHITECTURE.md`, `_local/FOLLOWUP.md`, this file
- Agent instructions: `AGENTS.md` (managed block — refresh via `bmad-project-context`)
- Feasibility verdict and provider details: `_local/ARCHITECTURE.md` + arch spine