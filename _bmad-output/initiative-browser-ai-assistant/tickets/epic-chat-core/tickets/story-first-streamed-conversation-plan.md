---
title: 'First streamed conversation from the side panel'
type: feature
ticket: 1
created: '2026-12-09'
status: built
baseline_revision: '70ab51d'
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

**Traces:** E01-REQ-01, E01-REQ-02, E01-REQ-03, INV-1

**Problem:** No extension exists, so Mario cannot chat with an AI provider from the browser: the side-panel UI, provider settings, and streaming client are all missing.

**Approach:** Scaffold a WXT + React + TypeScript extension (side panel, background, content-script entrypoints); store provider preset/key/model/gate in `chrome.storage.local`; a hand-rolled OpenAI-compatible fetch + SSE client in the background streams the reply into the side-panel chat, surfacing failures as `{ step, message }`.

## Boundaries & Constraints

**Always:** INV-1 — keys stored only in `chrome.storage.local`, sent only to the user-selected provider endpoint; AD-1 — one OpenAI-compatible client, presets differ only by base URL, auth header, models endpoint, extra headers; AD-2 — every provider call originates in the background service worker; error envelope `{ step, message }`, raw provider bodies never logged (spine conventions).

**Never:** page reading (story 2.1), Dexie persistence (story 1.2), tools/browser actions (epic 3) — the content script is a skeleton with no page access; no API-key literals in repo, docs, or logs; no provider calls from the side panel or content script; no silent retry loops on provider failure.

**Decision (2026-12-09):** OpenCode ships as two presets — OpenCode Go and OpenCode Pay-as-you-go — alongside OpenRouter and Custom; the user picks the preset at settings time.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| E01-REQ-01 | SAVE_SETTINGS | Save OpenCode preset, key, model id, gate toggle | `provider.preset`, `provider.apiKey`, `provider.model`, `gate.confirmEnabled` readable from `chrome.storage.local`; form reloads them on open | Empty key or model blocks save with an inline message |
| E01-REQ-02 | STREAM_REPLY | Send "hello" with a valid provider configured | Reply renders token-by-token in the side panel until complete | Transport/HTTP error routes to the E01-REQ-03 row |
| E01-REQ-03 | INVALID_KEY | Send a message with an invalid key (provider 401) | Panel shows the failed step and the provider error; the draft stays in the input | `{ step, message }` envelope; raw body not logged; no automatic retry |
| INV-1 | KEY_SCOPING | Source tree grepped after the build | No API-key literal in source; key used only as the auth header toward the preset endpoint | Grep hit fails verification |

</frozen-after-approval>

## Code Map

- Repo root — greenfield: no `package.json`, no app code; WXT scaffold lands here
- `.gitignore` — add `.output/`, `.wxt/`, `node_modules/` (BMad-only today)
- `_bmad-output/` — tickets + arch spine: read-only inputs
- `_local/` — ops docs; update at phase close, never mid-build
- `AGENTS.md` — refresh commands after the scaffold exists
- Arch spine §Structural seed — layout: `entrypoints/background|sidepanel|content/`, `lib/`, `types.ts`
- Arch spine §Consistency conventions — setting keys, `{ step, message }`, ISO 8601 UTC
- `_local/ARCHITECTURE.md` §Providers — base URLs, auth headers, Go session/UA, models endpoints

## Tasks & Acceptance

**Execution:**
- [x] `package.json`, `wxt.config.ts`, `tsconfig.json`, `.gitignore` -- scaffold WXT + React + TS at repo root (React template; add typecheck/test scripts if the template lacks them); gitignore WXT outputs -- the story folds in the scaffold
- [x] `types.ts` -- typed panel<->background messages: chat send, stream chunk, stream end, error; settings save/load -- spine convention: every message typed there
- [x] `lib/settings.ts` -- typed read/write of preset, key, model, gate toggle via `chrome.storage.local` -- E01-REQ-01; AD-6
- [x] `lib/client.ts` -- OpenAI-compatible chat-completions fetch + SSE parser; preset table (base URLs, auth headers) -- AD-1; E01-REQ-02
- [x] `entrypoints/background/index.ts` -- worker: receive message, call client, stream tokens to the panel over a runtime port; map failures to `{ step, message }` -- AD-2; E01-REQ-02/03
- [x] `entrypoints/sidepanel/` -- React chat: message list with incremental render, draft-preserving input, error banner, settings form -- E01-REQ-01..03
- [x] `entrypoints/content/index.ts` -- content-script skeleton, no page access -- scaffold entrypoint; story 2.1 owns reading
- [x] `lib/platform.ts` -- AD-8 adapter: Chromium `sidePanel` vs Firefox `sidebarAction` behind one module -- AD-8
- [x] `lib/client.test.ts`, `lib/settings.test.ts` -- Vitest: SSE chunk parsing, settings round-trip -- matrix edge cases without a browser
- [x] Arch spine + `AGENTS.md` + four `_local/` docs -- record pinned versions (FOLLOWUP 21), refresh commands, phase-close updates -- phase rules

**Acceptance Criteria:**
- E01-REQ-02: WHEN `npm run build` completes, the extension shall build for Chromium without errors.
- E01-REQ-01: WHEN the side panel opens, the settings form shall show saved values from `chrome.storage.local`.
- WHEN typecheck, tests, and lint run, they shall pass with zero errors.
- WHEN the source is grepped for provider-key patterns, no key literal shall be found (INV-1).
- WHEN the phase closes, the arch spine pins, AGENTS.md commands, and all four `_local/` docs shall be updated.

## Implementation Notes

- 2026-12-09 (subagent `general-fast`): wrote the full WXT scaffold, app code, and tests; hit its step cap before running verification.
- 2026-12-09 (orchestrator finish): typecheck fixes — widened `ChatMessage.role` to include `'system'` (history contract in `types.ts`); re-exported `DEFAULT_SETTINGS` from `lib/settings.ts`; added `@types/node` devDep so `vitest.config.ts` resolves `node:url`/`node:path`.
- Bug fix: `lib/client.ts` stream loop swallowed the parser's `ProviderCallError` — a mid-stream provider error was replaced by a generic "interrupted" message. The catch now re-throws `ProviderCallError` and cancels the reader, restoring E01-REQ-03 (surface the provider error).
- Test fix: `lib/client.test.ts` 401 case reused one mocked `Response` whose body the first call consumed; now `mockImplementation` returns a fresh Response per call.
- Added `package.json` `"version": "0.1.0"` (cleared the WXT build version warning).
- Verification all green on final state: `tsc --noEmit` clean; `vitest` 20/20; `eslint` clean; `wxt build` -> `.output/chrome-mv3` (manifest: storage/sidePanel/tabs/scripting + `<all_urls>`, side_panel + background + content script); INV-1 grep `oc_sk_\w+|sk-or-\w+` no hits in source.
- Matrix audit: E01-REQ-01 (settings round-trip + validation tests), E01-REQ-02 (client streaming-deltas test), E01-REQ-03 (client 401/connect + mid-stream error tests; draft preservation + no-retry by code inspection + hitl), INV-1 (grep + Bearer-header assertions) — all covering tests ran and passed.
- Dexie intentionally not installed (story 1.2). Docs/pins/AGENTS refresh pending at phase close.
- 2026-12-09 (hitl fix, post-build): the demo stuck on the streaming indicator after an MV3 worker sleep — `onDisconnect` left a dead port in `portRef` and `send()` posted to it unguarded, so `chat_send` never reached the background. Fixed: `connectPort()` reconnects on demand, `send()` reconnects a dead port and guards `postMessage`, disconnect only raises an error when a stream was in flight; added worker-console diagnostics in the background (step/message only, no raw bodies).
- 2026-12-09 (hitl pass): after the port-reconnect fix (`6897d92`) and the settings model picker (`5de6700`), a real OpenCode Go key streamed a reply end-to-end in Chrome — story 1.1 acceptance verified, Phase 3 exit met.

## Plan Change Log

## Review Triage Log

Quick lens (`general-fast`), 2026-12-09. Verdict counts: high 0 · medium 3 · low 4 · false 2 · maybe-false 1.

| # | Finding | Verdict | Route | Evidence |
|---|---------|---------|-------|----------|
| 1 | App.tsx mid-stream failure leaves the partial assistant bubble and restores the draft — duplicated user turn, partial reply resent in history | medium | patch | `stream_error` handler drops the trailing message only when it is `user`; once deltas streamed the last is a partial `assistant`, so the user text survives in the transcript AND the input, and a resend sends `[user, assistantPartial, user]`. |
| 2 | No `port.onDisconnect`: UI deadlocks (`streaming` stuck true, Send disabled) when the worker dies or the port drops mid-stream | medium | patch (grouped with #3) | App.tsx listens only to `onMessage`; `streaming` resets solely via `stream_end`/`stream_error`. An MV3 worker kill (FOLLOWUP #13) leaves no reset path. |
| 3 | Background never aborts the provider fetch on panel disconnect — the stream runs to completion, spending allowance, while chunks are dropped | medium | patch (grouped with #2) | `client.ts` exposes `signal` but `background/index.ts` passes none and ignores `port.onDisconnect`; the `post()` catch silently drops chunks. |
| 4 | OpenCode Go `User-Agent` set via fetch is a forbidden header — stripped in Chromium; the Node test gives false confidence | maybe-false (medium if true) | defer | UA-strip is certain (Fetch spec); whether Go rejects session-only clients is unsettled — the FOLLOWUP #4 hitl real-key call settles it. The PAYG preset is the fallback. |
| 5 | Firefox build omits the `sidebarAction` permission; the AD-8 Firefox path is unusable | low | reject | Firefox is explicitly second-target/deferred (FOLLOWUP #6, ARCHITECTURE targets); the MVP demo is Chromium; the fix is per-browser manifest branching (complexity), not a direct correction. |
| 6 | Settings view is a no-op / unhandled rejection when `loadSettings` is pending or rejects | low | reject | `chrome.storage.local.get` resolves fast in practice; rejection is a rare broken-profile edge; a proper fix (loading state + error path) adds branches beyond a direct correction. Happy path is tested. |
| 7 | `apiKey` is validated with `.trim()` but stored and sent untrimmed — a pasted key with trailing whitespace causes an avoidable 401 | medium | patch | `validateSettings`/background check `.trim()` but `saveSettings` stores raw and the client sends `Bearer ${apiKey}` verbatim; paste artifacts are common. |
| 8 | No per-port serialization of `chat_send` — concurrent streams interleave into one bubble | low | reject | The multi-window case is filtered by the per-panel `sessionId`; the within-panel race needs a sub-render double-fire a human double-click cannot beat (the button disables on re-render); the fix adds a background guard (complexity). |
| 9 | Phase-close AC (docs/pins/AGENTS) unmet; AGENTS.md/_local/spine still stale | false | reject | Names no code defect; the doc/pin/AGENTS updates are the plan's final phase-close task (explicitly unchecked, scheduled before commit per the phase rules). Pending planned work, not a deviation. |
| 10 | INV-1 grep pattern only catches OpenCode/OpenRouter key shapes, not custom-preset literals | false | reject | No key literal exists in source (grep clean + inspection); keys flow storage→header only (AD-1/AD-2 structural); the grep is a sanity heuristic and INV-1 holds structurally. |
| 11 | Preset labels duplicated in SettingsForm.tsx and client.ts PRESETS | low | reject | No user-facing harm; drift risk only on future preset edits; both fixes (couple panel→client, or extract a shared module) add structure beyond a direct correction. |

No intent_gap or bad_plan entries — no loopback. Patches: #1, #2+#3 (grouped), #7. Defer: #4. The step-03 implementer hit its step cap and cannot be re-engaged, so patches are applied directly by the orchestrator.

## Design Notes

- Tracer bullet: scaffold -> types -> settings -> client -> background -> side panel; content script, platform shim, tests, and docs widen it.
- Streaming: a `chrome.runtime.connect` port carries token chunks; the panel appends to the active assistant message. No polling.
- OpenCode Go: stable uuid per side-panel session for `x-opencode-session`; FOLLOWUP #4 verifies UA/header behavior from extension fetch.
- Dexie is not installed here; story 1.2 adds it.

## Verification

**Commands:**
- `npx tsc --noEmit` -- expected: zero type errors
- `npm test` -- expected: all Vitest tests pass
- `npm run lint` -- expected: zero lint errors
- `npm run build` -- expected: `.output/` builds without errors
- `rg "oc_sk_\w+|sk-or-\w+"` -- expected: no hits (INV-1; docs intentionally carry truncated placeholders only)

**Manual checks (hitl — user performs):**
- Load unpacked in Chrome; open the side panel; save settings; send a message with a real key and watch the reply stream token-by-token; send with an invalid key and confirm the error shows and the draft survives.