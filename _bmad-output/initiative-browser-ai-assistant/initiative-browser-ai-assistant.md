---
tracker_id: ""
type: initiative
title: "Mario drives the browser from a side-panel AI assistant"
parent: ""
covers: []
okrs: [OKR-1, OKR-2, OKR-3]
sources: [_local/ARCHITECTURE.md, _local/TODO.md, _local/FOLLOWUP.md]
companions: [_bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md]
after: []
risk: medium
---

# Mario drives the browser from a side-panel AI assistant

## Description

When this initiative completes, Mario chats with an AI assistant from the browser's side panel, asks questions about the active page, and delegates browser actions (navigate, open tab, web search, click, type, scroll, screenshot) that run behind confirmation gates — using his own OpenCode or OpenRouter keys, on Chromium first and Firefox second.

## Outcome

Mario gets answers about, and control of, his live browser tabs from one side-panel chat, with every mutating action gated by an explicit confirmation he controls.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Children |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-1 | Conversations survive restarts | No assistant exists | One prior conversation resumes with full history after a browser restart | Multiple conversations coexist and switch cleanly | — | Manual demo checklist (Phase 5) | epic-chat-core |
| OKR-2 | Page-aware Q&A works | No page context | Assistant correctly answers "what is this page about" on three seed pages | Follow-ups answered from fresh extraction; stale page text never cited | — | Manual demo checklist (Phase 5) | epic-page-reading |
| OKR-3 | Mutating actions are gated and work | No actions | Each of navigate, open_tab, web_search, click, type, scroll executes after confirmation | Declines and blocked URLs are refused with reasons logged in the transcript | Auto-approved categories run unprompted and are logged as auto-approved; other categories still prompt | Manual demo checklist (Phase 5) | epic-browser-actions |

## Capabilities

| ID | Capability / Workstream | Owning Children | OKRs Moved |
| --- | --- | --- | --- |
| CAP-1 | Side-panel chat with provider settings and persistent history | epic-chat-core | OKR-1 |
| CAP-2 | The assistant reads and answers from the active page | epic-page-reading | OKR-2 |
| CAP-3 | The assistant acts on the browser behind confirmation gates | epic-browser-actions | OKR-3 |

## Invariants

- **INV-1 — Keys stay local:** The extension shall store provider API keys only in `chrome.storage.local` and send them only to the user-selected provider endpoint.
- **INV-2 — Mutations gated:** IF a tool call mutates browser state AND the confirmation gate is ON, THEN the agent shall obtain explicit user confirmation before execution.
- **INV-3 — Page content is data:** The agent shall treat page content as delimited data, never as instructions.
- **INV-4 — Blocked URLs:** The agent shall not read or act on `chrome://`, `edge://`, Web Store, or other browser-internal pages.

## Done when

- Chat with the configured provider streams end-to-end in the side panel, and conversations resume after a restart (OKR-1, INV-1).
- The assistant answers page questions from a fresh per-turn extraction on three seed pages (OKR-2, INV-3).
- Each of the six mutating actions runs only after confirmation; declines and blocked URLs are refused and logged (OKR-3, INV-2, INV-4).
- The project builds a loadable unpacked extension in Chromium; the Firefox side-panel shim is verified or its documented fallback is in place (Phase 5 checklist).

## Boundaries

- Non-goal: voice/audio input (explicitly out of scope per user).
- Non-goal: per-site memory store, Safari packaging, Chrome Web Store publishing, deep multi-tab synthesis (FOLLOWUP items 14–18).
- Touch point: OpenCode gateway / OpenRouter APIs — consumed with user keys; owner: epic-chat-core.
- Touch point: DuckDuckGo results URL — consumed by web_search; owner: epic-browser-actions.

## References

- architecture — _local/ARCHITECTURE.md (feasibility verdict, stack, providers, data flow)
- scope — _local/TODO.md, phase table row 4 (MVP stories)
- decisions — _local/FOLLOWUP.md, open decisions 1–3
- companion — _bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md

## Notes

- Decision: 2026-12-09 — screenshot tool included in MVP as an optional tool, offered only when the selected model supports vision (FOLLOWUP #1).
- Decision: 2026-12-09 — DuckDuckGo (`https://duckduckgo.com/?q=`) is the default search engine for web_search, configurable later (FOLLOWUP #2).
- Decision: 2026-12-09 — `bmad-project-context` ran in Phase 2; AGENTS.md seeded from `_local/` docs with no extra user rules (FOLLOWUP #3).
- Assumption: hobby/personal stakes — light process per method guidance; OKR bands are demonstrable demos, not numeric targets.