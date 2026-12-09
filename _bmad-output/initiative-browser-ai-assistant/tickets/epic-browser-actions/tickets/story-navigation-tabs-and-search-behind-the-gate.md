---
tracker_id: ""
id: 1
type: story
title: "Navigation, tabs, and search behind the confirmation gate"
parent: "epic-browser-actions"
covers: [E03-REQ-01, E03-REQ-02, E03-REQ-03, E03-REQ-04, E03-REQ-05, E03-REQ-06, E03-REQ-09]
okrs: [OKR-3]
invariants: [INV-2, INV-4]
context: ["_bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md", "_local/ARCHITECTURE.md"]
after: ["epic-page-reading"]
refined: true
hitl: false
risk: medium
---

# Navigation, tabs, and search behind the confirmation gate

## Description

Births the safety machinery and the first acting tools: the background dispatch checks the gate before any `mutates` tool runs, the panel prompts and records confirm/decline, the transcript logs every executed action, blocked URL schemes are refused, and navigate / open_tab / web_search / list_tabs / switch_tab work.

## Requirements

- **E03-REQ-01 — Gate prompt (OKR-3):** IF a mutating tool is requested AND the gate is ON, THEN the background shall prompt the user in the panel before execution.
- **E03-REQ-02 — Decline recorded:** IF the user declines a confirmation, THEN the agent shall record the decline and continue the turn without executing the action.
- **E03-REQ-03 — Action log:** WHEN a mutating tool executes, the agent shall append a transcript entry naming the tool, target, and result.
- **E03-REQ-04 — Blocked URLs refused:** IF a tool targets a blocked URL scheme, THEN the background shall refuse the action and report the refusal to the model.
- **E03-REQ-05 — Navigation tools:** WHEN the model requests navigate, open_tab, or web_search, the background shall perform the tab operation via the tabs API.
- **E03-REQ-06 — Search default:** WHEN web_search runs with no engine configured, the agent shall open the DuckDuckGo results URL.
- **E03-REQ-09 — Tab overview tools:** WHEN the model requests list_tabs or switch_tab, the background shall enumerate or activate tabs without a confirmation prompt.

## Invariants & Boundaries

- Binding invariants: `INV-2` (gate enforced in dispatch, AD-4 — never in the UI), `INV-4` (blocklist covers `chrome://`, `edge://`, Web Store, browser-internal pages)
- Must not change: read-only tools from epic-page-reading keep auto-executing; the gate toggle itself persists from epic-chat-core settings.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E03-REQ-01 / E03-REQ-05 / E03-REQ-06 | "Open a new tab and search for X" with gate ON | Confirmation prompt; on confirm, a DuckDuckGo results tab opens | Manual demo (Phase 5 checklist) |
| E03-REQ-02 | Decline the prompt | No tab opens; the decline appears in the transcript; the turn continues | Manual demo + unit test on dispatch |
| E03-REQ-03 | Confirm an action | Transcript entry names tool, target, and result | Unit test on transcript persistence |
| E03-REQ-04 | "Navigate to chrome://settings" | Refusal reported to the model; no navigation occurs; refusal logged | Negative test |
| E03-REQ-09 | "What tabs are open?" / "Switch to the second tab" | Tab list returned / tab activated with no prompt | Manual demo |
| Gate OFF | Toggle `gate.confirmEnabled` off, request navigate | Action executes without a prompt | Manual demo |

Verify: With the gate ON, a search request prompts and opens DuckDuckGo results on confirm; declining logs without acting; a `chrome://` target is refused; tab overview tools run unprompted.

## References

- parent — _bmad-output/initiative-browser-ai-assistant/tickets/epic-browser-actions/epic-browser-actions.md, section Requirements
- architecture — _bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md (AD-4, AD-7)
- safety — _local/ARCHITECTURE.md, section Action safety

## Notes

- Decision: 2026-12-09 — web_search opens the DuckDuckGo results URL in a tab (user sees results directly; the agent can then read the new active tab), not a fetched-results parse (FOLLOWUP #2).