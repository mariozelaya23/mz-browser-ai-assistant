---
tracker_id: ""
type: epic
title: "The assistant acts on the browser behind confirmation gates"
parent: "initiative-browser-ai-assistant"
covers: [CAP-3]
okrs: [OKR-3]
invariants: [INV-2, INV-4]
sources: [_bmad-output/initiative-browser-ai-assistant/initiative-browser-ai-assistant.md]
companions: [_bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md]
after: [epic-page-reading]
refined: true
risk: high
---

# The assistant acts on the browser behind confirmation gates

## Description

When this epic ships, the assistant can drive the browser: navigate, open tabs, search the web (DuckDuckGo default), click, type, scroll, list and switch tabs, and capture the visible tab for vision models — every mutating action gated by an explicit confirmation Mario controls, with declines and blocked URLs logged in the transcript.

## Outcome

Mario delegates browser work in plain language ("open a new tab and search for X", "click the accept button") and stays in control: nothing mutating happens without his confirm.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-3 | Mutating actions are gated and work | No actions | Each of navigate, open_tab, web_search, click, type, scroll executes after confirmation | Declines and blocked URLs are refused with reasons logged in the transcript | Auto-approved categories run unprompted and are logged as auto-approved; other categories still prompt | Manual demo checklist (Phase 5) | S1, S2, S4 |

## Invariants

- **INV-2 — Mutations gated:** IF a tool call mutates browser state AND the confirmation gate is ON, THEN the agent shall obtain explicit user confirmation before execution.
- **INV-4 — Blocked URLs:** The agent shall not read or act on `chrome://`, `edge://`, Web Store, or other browser-internal pages.

## Requirements

- **E03-REQ-01 — Gate prompt (OKR-3):** IF a mutating tool is requested AND the gate is ON, THEN the background shall prompt the user in the panel before execution.
- **E03-REQ-02 — Decline recorded:** IF the user declines a confirmation, THEN the agent shall record the decline and continue the turn without executing the action.
- **E03-REQ-03 — Action log:** WHEN a mutating tool executes, the agent shall append a transcript entry naming the tool, target, and result.
- **E03-REQ-04 — Blocked URLs refused:** IF a tool targets a blocked URL scheme, THEN the background shall refuse the action and report the refusal to the model.
- **E03-REQ-05 — Navigation tools:** WHEN the model requests navigate, open_tab, or web_search, the background shall perform the tab operation via the tabs API.
- **E03-REQ-06 — Search default:** WHEN web_search runs with no engine configured, the agent shall open the DuckDuckGo results URL.
- **E03-REQ-07 — Interaction tools:** WHEN the model requests click or type, the content script shall dispatch the matching synthetic event on the resolved element.
- **E03-REQ-08 — Scroll tool:** WHEN the model requests scroll, the content script shall scroll the page or the resolved element by the requested amount.
- **E03-REQ-09 — Tab overview tools:** WHEN the model requests list_tabs or switch_tab, the background shall enumerate or activate tabs without a confirmation prompt.
- **E03-REQ-10 — Vision gating:** WHERE the screenshot tool is registered, the agent shall offer it only when the selected model supports vision.
- **E03-REQ-11 — Screenshot capture:** WHEN the model requests screenshot on a vision-capable model, the background shall capture the visible tab and attach the image to the model context.
- **E03-REQ-12 — Auto-approved categories:** WHEN the gate is ON AND a mutating tool's category is auto-approved, the background shall execute the tool without a confirmation prompt.
- **E03-REQ-13 — Prompt memory:** WHEN the user chooses "Don't ask again for this category" and confirms a prompt, the agent shall persist that category as auto-approved.
- **E03-REQ-14 — Auto-approve settings:** The settings form shall expose independent auto-approve toggles for navigation and tabs, web search, and page actions.
- **E03-REQ-15 — Auto-approved log:** WHEN an auto-approved mutating tool executes, the agent shall record the action in the transcript as auto-approved.

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **S1** | Gate machinery + navigate, open_tab, web_search, list_tabs, switch_tab | E03-REQ-01, E03-REQ-02, E03-REQ-03, E03-REQ-04, E03-REQ-05, E03-REQ-06, E03-REQ-09 | INV-2, INV-4 | OKR-3 |
| **S2** | Page-interaction actor: click, type, scroll | E03-REQ-07, E03-REQ-08 | INV-2, INV-4 | OKR-3 |
| **S3** | Vision-gated screenshot tool | E03-REQ-10, E03-REQ-11 | — | — |
| **S4** | Auto-approve by category (settings + prompt memory) | E03-REQ-12, E03-REQ-13, E03-REQ-14, E03-REQ-15 | INV-2, INV-4 | OKR-3 |

## Done when

- Each of navigate, open_tab, web_search, click, type, scroll executes only after confirmation, with the gate toggle honored (OKR-3 Passable, INV-2).
- A declined action is recorded in the transcript and the turn continues without it (OKR-3 Good, E03-REQ-02).
- Actions targeting blocked URL schemes are refused with the refusal reported to the model (INV-4, E03-REQ-04).
- web_search with no engine configured opens the DuckDuckGo results URL (E03-REQ-06).
- An auto-approved category runs without a prompt, is logged as auto-approved, and other categories still prompt (E03-REQ-12, E03-REQ-13, E03-REQ-15).
- The screenshot tool is absent for non-vision models and captures the visible tab for vision models (E03-REQ-10, E03-REQ-11).

## Boundaries

- Non-goal: form autofill, browsing-history access, cookie or download management, extension-chrome manipulation.
- Non-goal: per-site synthetic-event workarounds — known resistance is accepted for MVP (FOLLOWUP item 7).
- Touch point: DuckDuckGo results URL — consumed by web_search; owner: this epic.
- Touch point: `chrome.tabs.captureVisibleTab` — owner: this epic (S3).

## References

- parent — _bmad-output/initiative-browser-ai-assistant/initiative-browser-ai-assistant.md, sections Capabilities / Invariants / OKRs
- architecture — _bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md (AD-4, AD-7)
- safety — _local/ARCHITECTURE.md, section Action safety

## Notes

- Decision: 2026-12-09 — DuckDuckGo (`https://duckduckgo.com/?q=`) is the default web_search engine, configurable via `search.engine` (FOLLOWUP #2, user-confirmed).
- Decision: 2026-12-09 — screenshot included as an optional tool, offered only for vision-capable models (FOLLOWUP #1, user-confirmed).
- Decision: 2026-12-09 — list_tabs and switch_tab are non-mutating (auto-execute); the gated set is exactly navigate, open_tab, web_search, click, type, scroll, per the MVP scope in _local/TODO.md.
- Decision: 2026-12-10 — Auto-approve is the user's standing confirmation for a chosen category. The gate stays ON; auto-approved categories skip the per-action prompt, other categories still prompt, and the user can enable a category from Settings or from the confirmation prompt. INV-2 is satisfied because the user pre-authorized the category.
- Decision: 2026-12-10 — Categories are navigation and tabs (navigate, open_tab), web search (web_search), and page actions (click, type, scroll). Screenshots are not auto-approved.