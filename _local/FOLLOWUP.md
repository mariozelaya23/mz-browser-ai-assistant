# FOLLOWUP — open questions, risks, deferred work

## Open decisions — ALL RESOLVED (Phase 2, 2026-12-09, user-confirmed)

1. **Screenshot tool** — **RESOLVED: included**, as an optional tool offered only when the selected
   model supports vision (story 3.3, E03-REQ-10/11). Decision recorded in the initiative Notes.
2. **Search engine default** for `web_search` — **RESOLVED: DuckDuckGo** (`https://duckduckgo.com/?q=`),
   configurable via `search.engine`; opens the results URL in a tab (story 3.1, E03-REQ-06).
   Decision recorded in the initiative Notes.
3. **`bmad-project-context` (AGENTS.md)** — **RESOLVED: done in Phase 2; commands refreshed Phase 3.**
   `AGENTS.md` created at repo root (managed block); user brought no extra rules. The Phase 3 scaffold
   landed real commands (dev/build/test/lint/typecheck), applied as a focused managed-block update
   (2026-12-09); a full SHA-stamped `bmad-project-context` refresh remains available.

## New follow-ups from Phase 2 planning

19. **Vision-support detection** — **RESOLVED 2026-12-11 (story 3.3):** provider model lists are not
    uniform about capability metadata, so vision stays a manual per-model setting — a
    `provider.vision` checkbox in Settings ("Model supports vision (enables screenshots)"). The
    registry filters `screenshot` out of non-vision schemas and dispatch refuses a hallucinated call;
    the background captures the visible active tab (JPEG q70) only for http(s) pages and attaches
    the image as labeled data. A runtime capability probe remains a future option if a provider's
    list exposes reliable modality data. Plan:
    `_bmad-output/initiative-browser-ai-assistant/tickets/epic-browser-actions/tickets/story-vision-gated-screenshots-plan.md`
    (built). The live vision-model demo stays optional.
20. **Budget defaults to confirm** — **RESOLVED 2026-12-09 (story 2.2):** all defaults sanity-checked
    and made settings-driven. Max tool calls/turn: default 10 (`budget.maxToolCalls`; cap hit completes
    the turn with a visible partial-results report). Page budget: default 8000 tokens
    (`budget.pageTokens`, top of the 6–8k range; ≈4 chars/token estimate). Summary threshold:
    implemented as an **absolute estimated-token count**, default 6000 (`budget.summaryThreshold`) —
    user decision 2026-12-09; "60–70% of model context" is the guideline users apply when tuning it
    per model (the app never learns a model's window size). The **malformed-tool-call retry limit
    (2) was NOT implemented** — pre-existing gap, malformed dispatches remain bounded by
    `budget.maxToolCalls`; recorded in `deferred-work.md`, owner: a future story owning tool-failure
    semantics (or epic 3). Owner: done.
21. **Stack version pins** — **RESOLVED 2026-12-09** (story 1.1 + 1.2): WXT 0.21.5, React 19.3.1,
    TypeScript 5.9.3, Vitest 5.1.2 recorded in the arch spine §Stack + deferred-decisions table;
    Dexie 4.4.7 + fake-indexeddb 6.2.9 pinned at story 1.2. Owner: done.

## Verify during build phases

4. **OpenCode gateway from extension context:** (a) custom `User-Agent` / `x-opencode-session` from
   the MV3 service worker — **RESOLVED 2026-12-09 (hitl):** Chromium strips the `User-Agent` fetch
   header (forbidden header), but the OpenCode Go gateway **accepted a session-header-only request** —
   a real-key Go call streamed a reply from the loaded extension. The custom-UA requirement is not
   enforceable from the extension and is not needed; PAYG remains the no-header fallback.
    (b) tool-calling fidelity through the gateway's API-translation layer (epic 3). Story 2.1 ships the
    tool loop and story 3.1 ships the first acting tools (`navigate`, `open_tab`, `web_search`,
    `list_tabs`, `switch_tab`) behind the AD-4 gate. **Live test 2026-12-11 found the tool loop
    broken:** the client sent loop-internal camelCase `toolCalls`/`toolCallId` verbatim, so the
    gateway rejected every second round with `HTTP 400: messages[4].tool_call_id: expected a
    non-empty string`. **Fixed** (#30,
    `_bmad-output/initiative-browser-ai-assistant/plan-30-tool-call-wire-format.md`): `lib/client.ts`
    now serializes messages to OpenAI snake_case (`tool_calls`/`tool_call_id`) and assigns a stable
    `call_<uuid>` id when a streamed call omits one; `lib/client.test.ts` pins both. A live real-key
    tool round-trip re-test remains the hitl probe (the original error path). (c) CORS is bypassed by
    `<all_urls>` host permission.
5. **IndexedDB availability inside the MV3 service worker** — **RESOLVED 2026-12-09 (hitl):** story
   1.2 ships Dexie over IndexedDB in the background; after closing and reopening the browser both
   conversations were listed and resumed with their own history, so IndexedDB works in the MV3 worker.
   The `chrome.storage.local` fallback is not needed.
6. **Firefox side panel:** `sidebarAction.setPanel` shim pointing at the same side-panel HTML;
   fallback chat-in-extension-tab. **Build verified 2026-12-11 (Phase 5):** WXT builds
   `.output/firefox-mv2` (MV2) with `sidebar_action.default_panel = sidepanel.html`, i.e. the shim
   is generated. Two non-blocking warnings: Firefox wants an extension ID and
   `data_collection_permissions` for new extensions. Loading the temporary add-on and opening the
   sidebar remain the human Firefox check (Phase 5 checklist).
7. **Synthetic-event resistance** on common sites; per-site workarounds are post-MVP. Story 3.2's
   text-first resolution (2026-12-10) improves targeting (visible text/labels/placeholders, deepest
   exact match, hidden-subtree skipping); site-side resistance is unchanged.
22. **Story 3.1 + 3.4 manual demo (recommended; ticket hitl is false)** — with a real key loaded
    unpacked and the gate ON: "open a new tab and search for X" prompts and, on confirm, opens
    DuckDuckGo results; declining leaves no tab open and the decline appears in the transcript;
    "navigate to chrome://settings" is refused without a prompt; "what tabs are open?" / "switch to
    the second tab" run unprompted. Then enable navigation auto-approve and repeat: the tab opens
    without a prompt while web search still prompts; check "Don't ask again for web search" and
    repeat: the search runs unprompted; both auto-approved actions show as such. This also probes
    real-key tool-calling fidelity for a mutating tool (item 4b).
24. **Story 3.2 manual demo (recommended; ticket hitl is false)** — 3.2 landed 2026-12-10: with a
     real key loaded unpacked and the gate ON, on a test page "click the sign-in link" / "type hello
     into the search box" / "scroll down" each prompt, execute after Confirm, and appear in the
     transcript log; a decline logs without acting; a missing target returns a not-found result;
     `chrome://` pages report unavailable; enabling Page-actions auto-approve runs the three tools
     unprompted, logged as `auto-approved`, while navigation/search still prompt. This also probes
     real-key tool-calling fidelity for page actions (item 4b) and real-site synthetic-event
     behavior (item 7).

## Risks (accepted / mitigated)

8. **Prompt injection via page content** — mitigations: data/instruction separation in system
   prompt, confirmation gates for mutating actions, action log. Not eliminable; inherent.
9. **API key handling** — keys only in `chrome.storage.local`; never in repo, docs, or logs.
   User shared a Console screenshot containing (truncated) personal API keys on 2026-12-09;
   recommend rotating those keys in Console if the full values were ever exposed elsewhere.
   Before the 2026-12-10 public release, tracked files and git history were grep-audited for key
   literals and private keys: clean. Re-audit before any future public push. The public repo keeps
   `_local/` internal notes that mention key names but no values.
10. **BMad security posture** — Skills CLI scanners rate several BMad skills Med/High/Critical
   because they intentionally run Python scripts via `uv`, read third-party text, and can install
   skills. User mandated BMad V7; treat as trusted open-source tooling (56k★, MIT). Review
   `_bmad/custom/` additions before trusting.
11. **`<all_urls>` install warning** — expected for this class of tool; unpacked local install.
12. **Cost/limits** — OpenCode Go usage bills against the subscription allowance (5h/weekly/
   monthly meters); OpenRouter bills the user's key. Model choice in settings controls spend.
13. **MV3 worker lifecycle** — persist state per message; keep streaming alive during loops.
    Story 3.1 adds a 5-minute confirmation wait on the panel port. The 2026-12-11 fix replaced the
    assumption that an open port alone keeps the worker alive: Chrome recycles the worker after
    ~30s without events, so the background now pings `stream_ping` every 20s while a turn is in
    flight and the panel answers `keepalive` (the incoming port event resets the idle timer), capped
    at 10 minutes per turn. A mid-stream port loss restores the draft and drops the failed turn.
23. **Action-log durability on failed turns** — a mutating action's log/decline is lost if a later
    provider round fails or the panel disconnects (failed turns persist nothing, story 1.1).
    Recorded in `deferred-work.md`; fix needs per-action persistence or a separate store.
25. **Public repository** — renamed the extension to **MZ browser AI Assistant** and published
    `https://github.com/mariozelaya23/mz-browser-ai-assistant` (public, MIT). The repo includes
    BMad/agent tooling under `_bmad/`, `.agents/`, and `.claude/`; no secrets, but if the public
    surface should be app-only, move those directories to a private branch or split the repo.

## Requested improvements (2026-12-11, user — from live use)

26. **Queued messages** — **RESOLVED 2026-12-11 (story 1.3):** messages sent while a turn streams
    now park in a transient panel-side queue (never persisted) shown in a queue strip with per-item
    cancel, and dispatch in order as their own turns when the turn ends; switching conversation or
    New clears the queue, and a failed queued turn surfaces its error without clobbering the draft.
    Implemented in `entrypoints/sidepanel/App.tsx`, covered by `lib/message-queue.test.tsx` (happy-dom
    component tests). Plan:
    `_bmad-output/initiative-browser-ai-assistant/tickets/epic-chat-core/tickets/story-messages-sent-during-a-turn-queue-and-send-in-order-plan.md`
    (built).
27. **Richer working indicator (reasoning visibility)** — **RESOLVED 2026-12-11 (story 1.4):** the
    static "…" bubble is replaced by a working area with a 1s elapsed ticker, the latest activity
    line, and streamed reasoning text. Both delta fields are supported — `reasoning_content`
    (DeepSeek-style) takes precedence, `reasoning` (OpenRouter-style) is the fallback; absence shows
    elapsed + activity only. Activity lines are additive `stream_activity` events emitted around the
    summary pass, page read, tool dispatch, model rounds, the cap answer, and the confirmation wait
    (plus a post-approval tool-run line); reasoning arrives as `stream_reasoning` and is display-only
    — never in the assistant text, `messages`, or persistence (AD-6 unchanged), capped at 8,000
    chars in panel state. Covered by `lib/working-indicator.test.tsx` plus client/agent-loop tests.
    Plan:
    `_bmad-output/initiative-browser-ai-assistant/tickets/epic-chat-core/tickets/story-the-working-indicator-shows-progress-while-a-turn-runs-plan.md`
    (built). The reasoning-model live demo stays optional.
28. **Assistant asks "proceed?" instead of acting** — **RESOLVED 2026-12-11 (prompt fix):** the
    model ended turns with "What I'd do next … shall I proceed?" because the system prompt said
    mutating actions need the user's confirmation, so it asked in chat instead of calling the tool —
    the background gate (or auto-approve) is the real confirmation point. Fix landed in
    `lib/context.ts`: the prompt now states that whether an action needs confirmation is decided by
    the panel's settings, not by the model; the model calls tools directly when the user asks for an
    action and never asks for permission in chat; the declined-no-retry rule is preserved.
    `lib/context.test.ts` pins the wording. The real-key behavior check stays an optional hitl probe
    (fold into the next live demo). Plan:
    `_bmad-output/initiative-browser-ai-assistant/plan-28-act-instead-of-asking.md` (built).
29. **Render assistant output as rich text** — **RESOLVED 2026-12-11 (story 1.5):** assistant bubbles
    now render sanitized Markdown via `react-markdown` 10.1.0 + `remark-gfm` 4.0.1 — headings,
    lists, emphasis, inline/fenced code, links, and GFM tables. The renderer builds React elements
    with no `dangerouslySetInnerHTML`/`innerHTML` and no `rehype-raw`, so raw HTML is escaped and
    shown as inert text; images render as alt text only. Only assistant bubbles render Markdown;
    user bubbles stay plain and the stored content stays the raw Markdown string (AD-6). Links are
    anchors only for http(s) targets (`lib/links.ts`): clicks are `preventDefault()`ed and posted as
    an additive `open_link` panel→background message; the background re-validates through
    `openHttpLink` and opens the tab, refusing non-http(s) targets. `MarkdownContent` is memoized so
    the working-indicator ticker does not re-parse completed messages. Covered by
    `lib/markdown.test.tsx` and `lib/links.test.ts`. Plan:
    `_bmad-output/initiative-browser-ai-assistant/tickets/epic-chat-core/tickets/story-assistant-output-renders-as-sanitized-markdown-plan.md`
    (built). The formatted-reply/link/injection live demo stays optional.
31. **Assistant stopped after opening tabs** — **RESOLVED 2026-12-11:** a live research-style request
    burned all 10 tool calls on repeated `web_search`/`open_tab` and ended on the partial cap without
    an answer. The opened tab is already active (`chrome.tabs.create({ active: true })`) and
    `get_page` reads the active tab, but the prompt/descriptions never said so. Added one
    system-prompt sentence and clarified the `get_page`/`open_tab`/`web_search` descriptions (opened
    pages become the active tab → read with `get_page`; search once; answer when you have enough).
    `lib/context.test.ts` pins it; 200 tests green. A live re-test remains. Plan:
    `_bmad-output/initiative-browser-ai-assistant/plan-31-read-opened-tabs.md`.
32. **Assistant stalled/cut off at the tool cap** — **RESOLVED 2026-12-11:** a live research turn
    showed only 4 mutating actions yet hit the 10-call cap, because invisible `get_page` calls were
    racing the just-opened tab's load (extraction returned "unavailable") and the cap stopped the turn
    on the note without an answer. Fixed: the background waits for a loading active tab to finish
    (settle + 15s cap) before extraction; the agent loop pairs over-cap calls with "skipped" results
    and streams one final tools-disabled answer round, with the partial-results note trailing the
    answer. 201 tests green. A live re-test remains. Plan:
    `_bmad-output/initiative-browser-ai-assistant/plan-32-read-after-open-and-answer-at-cap.md`.
33. **Tool-call cap too low** — **RESOLVED 2026-12-11:** the user hit the 10-call default on several
    live research turns (reads and actions share the budget). Raised `budget.maxToolCalls` default to
    100 — a runaway failsafe, not a working limit — and added a load-time migration that adopts the
    new default when the stored value is the old 10; the field stays editable in Settings. The loop
    still answers at the cap. 202 tests green. Plan:
    `_bmad-output/initiative-browser-ai-assistant/plan-33-raise-tool-call-cap.md`.

## Follow-ups from Phase 5 verification (2026-12-11)

34. **Manifest permission hygiene / Firefox warnings** — the current manifest declares `scripting`,
    which no code uses (content scripts are static; the background never calls
    `chrome.scripting`). The Firefox MV2 build also carries the Chromium-only `sidePanel` and
    `scripting` names as ignored unknown permissions. Cleanup candidates, not blockers: drop
    `scripting`, filter permissions per browser, and (if Firefox becomes a supported target) add
    `browser_specific_settings.gecko.id` plus the `data_collection_permissions` declaration.
35. **Phase 5 manual checklist is partly human** — OKR-1 and OKR-2 were **user-confirmed passed on
    2026-12-13**; OKR-3 (gated actions), the optional 1.3–1.5/3.3 demos, and the Firefox temporary
    load remain in `_local/PHASE5-VERIFICATION.md`. Automated checks and both builds are green
    (2026-12-11; refreshed 2026-12-13 for Phase 6); Phase 5 closes after the remaining human pass
    records Pass/Fail and any findings.

## Phase 6 follow-ups (2026-12-13, panel UX)

36. **Voice/audio input is now in scope** — the old MVP exclusion (#14 below) is superseded: Phase 6
    adds a mic button, a manual `provider.audioInput` setting, and an OpenAI `input_audio` part
    carrying a mono 16-bit WAV transcode of a ≤60 s recording. **Open:** `input_audio` support varies
    by provider/model and cannot be probed from the model list; unsupported models return a provider
    error. Live demo with an audio-capable model is the remaining hitl. If a gateway rejects WAV, a
    transcription endpoint (Whisper-style) is the fallback design, not implemented.
37. **Attachment live demo** — images (max 4) and text documents (max 5) reach the model as
    `image_url` parts / `<document_data>` blocks; the transcript stores only a `[Attached …]` summary.
    Live checks: an image question on a vision model, a document summarization, and an oversized or
    unsupported file rejection. The vision flag is NOT required for user-attached images (only for
    the screenshot tool); the provider decides.
38. **Segmented actions are parsed from stored text** — action cards come from `[Action]` lines in
    the assistant content, so old conversations render as cards with no migration. If a tool result
    ever embeds a newline that starts with `[Action] `, it would appear as a card; a structured
    action event is the future fix. Stop also extends persistence semantics: an explicit stop stores
    the user turn + partial reply (or a stopped note), while disconnects/provider errors still store
    nothing.
39. **Source citations depend on the page's link list** — 2026-12-13 (plan-35): the content script now
    extracts http(s) anchors (visible text, deduped, ≤80; page-link text capped at 120 chars) and
    `wrapPageData` appends "Links on this page" (≤60 links / 6k chars, outside `pageTokens`). The
    prompt requires a direct URL per reported item and a Source column in tables. **Open:** live
    research re-test on a listing/search page (the user's rental case) to confirm per-item URLs;
    anchor lists on heavy nav pages may need a visibility/relevance filter, and some sites render
    links client-side after extraction. Never invent URLs is pinned in the prompt.
40. **Copy now copies the final report only, with time/duration/≈t/s** — 2026-12-13 (plan-35): footer under the
    turn; `turnMeta`/`reasoning` are display-only and stripped from port history. t/s uses the
    ≈4 chars/token estimator (not provider usage). A live copy/paste check is part of demo 6.2.

## Deferred / out of scope for MVP

14. ~~Voice/audio input (explicitly out of scope per user).~~ **In scope since Phase 6 (2026-12-13);
    see follow-up 36 above.**
15. Per-site memory store ("remember I prefer…") — follow-up epic.
16. Safari packaging.
17. Chrome Web Store publishing.
18. Multi-tab simultaneous reading beyond active-tab focus (list/switch included; deep multi-tab
    synthesis is a later epic).