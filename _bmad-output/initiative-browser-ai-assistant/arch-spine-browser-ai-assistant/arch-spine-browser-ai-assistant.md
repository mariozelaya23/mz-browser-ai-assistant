---
title: "Browser AI Assistant — Architecture Spine"
template: arch-spine
label: "Architecture Spine"
version: 1.0.0
category: delivery
status: final
created: 2026-12-09
updated: 2026-12-09
sources:
  - _bmad-output/initiative-browser-ai-assistant/initiative-browser-ai-assistant.md
  - _local/ARCHITECTURE.md
  - _local/TODO.md
  - _local/FOLLOWUP.md
---

# Browser AI Assistant — Architecture Spine

## Table of Contents

- [Context and inherited invariants](#context-and-inherited-invariants)
- [Design paradigm and boundaries](#design-paradigm-and-boundaries)
- [AI and probabilistic boundaries](#ai-and-probabilistic-boundaries)
- [Invariants and decisions](#invariants-and-decisions)
- [Consistency conventions](#consistency-conventions)
- [Stack](#stack)
- [Structural seed and operations](#structural-seed-and-operations)
- [Contract index](#contract-index)
- [Capability map](#capability-map)
- [Explicitly deferred decisions](#explicitly-deferred-decisions)
- [Open questions](#open-questions)
- [Assumptions](#assumptions)

## Context and inherited invariants

Driving ticket: [initiative-browser-ai-assistant](../initiative-browser-ai-assistant.md) — capabilities CAP-1 (chat core), CAP-2 (page reading), CAP-3 (gated actions); demo-measured OKR-1..3; invariants INV-1 (keys stay local), INV-2 (mutations gated), INV-3 (page content is data), INV-4 (blocked URLs). Shared nouns: conversation, turn, tool call, page extraction, provider preset, confirmation gate. No parent `arch-enterprise` exists; the repo is greenfield, so there are no live conventions to ratify.

## Design paradigm and boundaries

Manifest V3 extension with three runtimes. The background service worker is the only component that holds state or talks to a provider. The side panel is a thin streaming UI; the content script only reads and acts on the page DOM.

```mermaid
flowchart LR
  UI["Side panel (React chat + settings)"] -->|"user messages, setting changes"| BW["Background service worker (agent core)"]
  BW -->|"streamed tokens, gate prompts"| UI
  BW -->|"extraction and action requests"| CS["Content script (reader + actor)"]
  CS -->|"page text, action results"| BW
  BW -->|"OpenAI-compatible HTTPS + SSE"| P["Provider: OpenCode / OpenRouter / custom"]
  BW --> D[("Dexie IndexedDB — conversations")]
  BW --> S[("chrome.storage.local — settings + key")]
```

Dependency direction is strict: side panel → background → content script; the content script never contacts providers or the panel directly. Telemetry hooks for MVP: the persisted transcript (messages, tool calls, results, action-log entries) is the only record; OKR measurement is the Phase 5 manual demo checklist run against it.

## AI and probabilistic boundaries

Deterministic background code owns every safety-critical path: confirmation-gate enforcement (AD-4), the URL blocklist (INV-4), token-budget truncation and summary thresholds, tool-schema validation, and the tool-call loop cap. The model is probabilistic only in choosing assistant text and tool calls; no model output executes directly.

- Malformed tool call → a validation error is fed back to the model; past the configured retry limit (see Assumptions) the turn fails visibly in the panel.
- Provider outage or auth failure → the error surfaces in the panel; the conversation persists; there is no silent retry loop.
- Capability-tier routing: model id and vision support live in settings, never hardcoded; the screenshot tool appears only for vision-capable models (initiative decision, 2026-12-09).
- Prompt-injection guardrails are structural, not prompt text: page content crosses every boundary as delimited data (AD-3, mirrors INV-3); tool scopes are least-privilege (the registry admits no raw HTTP or shell tool); mutating tools require the human gate (AD-4, mirrors INV-2).
- Circuit breakers: a configurable max tool calls per turn (see Assumptions) and summary rollover at the configured history threshold (60–70% of model context per `_local/ARCHITECTURE.md`). No in-extension spend cap for MVP — the user's provider account (OpenCode Go allowance or OpenRouter key) meters spend; revisit on user request (deferred, below).
- Eval gates: MVP ships the manual demo checklist (Phase 5); automated eval regressions are deferred to post-MVP.

## Invariants and decisions

### AD-1 — One provider client [ADOPTED]

- **Binds:** all epics.
- **Prevents:** per-provider code forks drifting apart.
- **Rule:** A single OpenAI-compatible fetch + SSE client in the background serves every preset; a preset differs only by base URL, auth header, models endpoint, and extra headers (OpenCode Go: `x-opencode-session` per conversation plus a custom User-Agent).
- **Why:** `_local/ARCHITECTURE.md` §Providers verified both gateways speak OpenAI Chat Completions; INV-1 keeps key flow to one code path.

### AD-2 — Background owns the agent loop

- **Binds:** all epics.
- **Prevents:** split-brain state and keys reaching page context.
- **Rule:** Context assembly, LLM calls, tool dispatch, and persistence run only in the background service worker; the side panel sends user messages and renders streams; the content script only reads or acts on the DOM.

### AD-3 — Page content crosses as data [ADOPTED]

- **Binds:** epic-page-reading, epic-browser-actions.
- **Prevents:** prompt-injection escalation via page text or page-derived tool results.
- **Rule:** Page text and page-derived tool results enter model context inside a delimiter block labeled as data; the system prompt states page content is never instructions. Mirrors INV-3.

### AD-4 — Gate enforced in dispatch [ADOPTED]

- **Binds:** epic-browser-actions.
- **Prevents:** a UI-bypassable safety check.
- **Rule:** The background checks the gate setting before executing any tool whose registry entry sets `mutates`; the panel renders the confirmation prompt; a decline is recorded in the transcript and fed back to the model. Mirrors INV-2; satisfies the OKR-3 Good band (declines logged).

### AD-5 — Fresh extraction per turn

- **Binds:** epic-page-reading.
- **Prevents:** stale page answers and history bloat.
- **Rule:** Every turn starts with a fresh page extraction; persisted history keeps only short excerpts.

### AD-6 — Store split

- **Binds:** epic-chat-core.
- **Prevents:** dual writers to conversation or settings data.
- **Rule:** Conversations and messages live in Dexie (IndexedDB) written only by the background; settings live in `chrome.storage.local`; no component writes both stores. Satisfies OKR-1 (resume after restart reads Dexie).

### AD-7 — One tool registry

- **Binds:** epic-page-reading, epic-browser-actions.
- **Prevents:** schema/dispatch drift between what the model sees and what runs.
- **Rule:** Each tool is declared once — model-facing JSON schema, background executor, and a `mutates` flag; the model sees registry output only; dispatch resolves through the registry; `mutates` drives the AD-4 gate.

### AD-8 — Platform shim isolated

- **Binds:** epic-chat-core.
- **Prevents:** browser-conditional logic spreading across the codebase.
- **Rule:** Chromium `sidePanel` vs Firefox `sidebarAction` differences live in one adapter module; all other code calls the adapter. Firefox shim verification is a build-phase check (`_local/FOLLOWUP.md` #6).

## Consistency conventions

| Concern | Convention |
| --- | --- |
| Message payloads | Shared TypeScript types module; every panel↔background↔content message is typed there |
| Tool names | snake_case verbs matching the MVP tool list (`get_page`, `open_tab`, …) |
| Tool-call ids | uuid per call; results reference the call id |
| Error envelope | `{ step, message }` surfaced in the panel; raw provider bodies are never logged |
| Timestamps | ISO 8601 UTC |
| Setting keys | `provider.preset`, `provider.apiKey`, `provider.model`, `provider.baseUrl`, `provider.vision`, `gate.confirmEnabled`, `gate.autoApprove.navigation`, `gate.autoApprove.search`, `gate.autoApprove.pageActions`, `budget.pageTokens`, `budget.summaryThreshold`, `budget.maxToolCalls`, `search.engine` |

## Stack

| Name | Version |
| --- | --- |
| Node.js | 22.13.0 (verified locally 2026-12-09) |
| npm | 11.21.3 (verified locally 2026-12-09) |
| WXT | 0.21.5 (pinned 2026-12-09, story 1.1 scaffold) |
| React | 19.3.1 (pinned 2026-12-09, story 1.1 scaffold) |
| TypeScript | 5.9.3 (pinned 2026-12-09, story 1.1 scaffold) |
| Dexie | 4.4.7 (pinned 2026-12-09, story 1.2 persistence) |
| Vitest | 5.1.2 (pinned 2026-12-09, shipped with the WXT scaffold) |
| fake-indexeddb | 6.2.9 (dev, pinned 2026-12-09, story 1.2 — IndexedDB double for Vitest) |
| happy-dom | 21.0.4 (dev, pinned 2026-12-10, story 3.2 — DOM double for the page-actor Vitest tests) |
| react-markdown | 10.1.0 (pinned 2026-12-11, story 1.5 — React-element Markdown rendering; raw HTML escaped, no innerHTML) |
| remark-gfm | 4.0.1 (pinned 2026-12-11, story 1.5 — GFM tables in assistant Markdown) |

The stack is user-settled in `_local/ARCHITECTURE.md` §Stack (WXT + React + TypeScript + Dexie + Vitest; hand-rolled OpenAI-compatible client); no bake-off is needed at hobby stakes.

## Structural seed and operations

Deployment: none — an unpacked local extension loaded in Chromium (Firefox second per the target order). No servers, no infrastructure, no environments beyond the user's browser.

Cost envelope: metered spend is the user's provider account (OpenCode Go allowance or OpenRouter key); the model choice in settings controls spend; no in-extension spend cap for MVP (deferred).

Pre-ship verification gate: the Phase 5 checklist — typecheck, tests, lint, and the manual demo checklist covering OKR-1..3 plus the blocked-URL and decline paths.

Operational constraint: the MV3 worker sleeps when idle — persist state per message and keep streaming alive during tool loops (`_local/ARCHITECTURE.md` constraint 5).

Minimal directory scaffold (WXT conventions govern at scaffold time):

```text
entrypoints/background/   # agent core: loop, tool dispatch, LLM client, persistence
entrypoints/sidepanel/    # React chat UI + settings
entrypoints/content/      # page reader + actor (content script)
lib/                      # client.ts, tools.ts, db.ts, settings.ts, platform.ts, context.ts
types.ts                  # shared message/tool payload types (AD-2, conventions)
```

Core entities (names and relationships only):

```mermaid
erDiagram
  CONVERSATION ||--o{ MESSAGE : contains
  MESSAGE ||--o| TOOL_CALL : "may carry"
  TOOL_CALL ||--|| TOOL_RESULT : "yields"
```

Settings and the API key live outside the database in `chrome.storage.local` (AD-6).

## Contract index

| Contract | Status | Owning epic | Canonical path |
| --- | --- | --- | --- |
| Internal message protocol (panel↔background↔content) | Defined here (§Design paradigm); payloads in code | epic-chat-core | `types.ts` at build |
| Provider client interface + presets | Defined here (AD-1) | epic-chat-core | `lib/client.ts` at build |
| Conversation store schema | Defined here (AD-6); tables at build | epic-chat-core | Dexie schema in `lib/db.ts` |
| Tool registry + schemas + `mutates` flags | Defined here (AD-7) | epic-page-reading (born), extended by epic-browser-actions | `lib/tools.ts` at build |
| Confirmation-gate protocol | Defined here (AD-4) | epic-browser-actions | dispatch path in background |

No `contract.yaml` files: at hobby stakes the code and the story Verification tables are the contracts; no child `arch-epic` runs are planned.

## Capability map

| Capability / Epic | Module location | Governing ADs / conventions |
| --- | --- | --- |
| CAP-1 → epic-chat-core | `entrypoints/sidepanel`, `entrypoints/background`, `lib/client.ts`, `lib/db.ts`, `lib/settings.ts`, `lib/platform.ts`, `types.ts` | AD-1, AD-2, AD-6, AD-8 |
| CAP-2 → epic-page-reading | `entrypoints/content` (reader), `lib/context.ts`, `lib/tools.ts` (registry + `get_page`) | AD-3, AD-5, AD-7 |
| CAP-3 → epic-browser-actions | `entrypoints/content` (actor), `lib/tools.ts` (action tools), background gate path | AD-3, AD-4, AD-7 |

## Explicitly deferred decisions

| Deferred | Owner | Revisit trigger |
| --- | --- | --- |
| Exact WXT/React/TS/Dexie version pins — **RESOLVED 2026-12-09** (story 1.1 + 1.2): WXT 0.21.5, React 19.3.1, TypeScript 5.9.3, Vitest 5.1.2, Dexie 4.4.7 recorded in §Stack | done | pins recorded |
| Dexie table shapes and message payload fields — **RESOLVED 2026-12-09** (story 1.2): `conversations: 'id, updatedAt'`, `messages: '++id, conversationId'`; payloads `ConversationSummary`/`StoredMessage` in `types.ts` | done | shapes recorded in `lib/db.ts` |
| Summary prompt, model, and budget defaults | epic-page-reading build | context-budget story implementation |
| OpenCode `User-Agent` / `x-opencode-session` behavior from extension fetch | build phase | first real provider call (`_local/FOLLOWUP.md` #4) |
| Firefox `sidebarAction` shim behavior | build phase | first Firefox load (`_local/FOLLOWUP.md` #6) |
| Synthetic-event workarounds for resistant sites | post-MVP | user reports a resistant site (`_local/FOLLOWUP.md` #7) |
| In-extension spend caps | user request | if the user asks for hard limits |
| Automated eval regressions | post-MVP | after the MVP checklist passes |

## Open questions

None blocking. Build-phase verifications are tracked in `_local/FOLLOWUP.md` items 4–7; no spine question awaits the user.

## Assumptions

- Malformed-tool-call retry limit: default 2 retries before the turn fails visibly (affects §AI and probabilistic boundaries; no source states a number — configurable).
- Max tool calls per turn: default 100 (a runaway failsafe, raised from 10 on 2026-12-11 — affects §AI and probabilistic boundaries and E02-REQ-07; configurable).