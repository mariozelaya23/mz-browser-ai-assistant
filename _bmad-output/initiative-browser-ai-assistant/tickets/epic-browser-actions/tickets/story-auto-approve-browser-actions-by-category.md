---
id: 4
type: story
title: "Auto-approve browser actions by category"
parent: epic-browser-actions
covers: [E03-REQ-12, E03-REQ-13, E03-REQ-14, E03-REQ-15]
okrs: [OKR-3]
invariants: [INV-2, INV-4]
context: [_bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md, _local/ARCHITECTURE.md]
after: [1]
refined: true
hitl: false
risk: medium
---

# Auto-approve browser actions by category

## Description

Mario can pre-authorize whole categories of browser actions — navigation and tabs, web search, page actions — from Settings or straight from a confirmation prompt, so routine delegation stops prompting for every step while other categories keep their per-action gate. Auto-approved executions stay visible in the transcript.

## Requirements

- **E03-REQ-12 — Auto-approved category executes:** WHEN the gate is ON AND a mutating tool's category is auto-approved, the background shall execute the tool without a confirmation prompt.
- **E03-REQ-13 — Remember from prompt:** WHEN the user selects "Don't ask again for this category" and confirms a prompt, the agent shall persist that category as auto-approved.
- **E03-REQ-14 — Auto-approve settings:** The settings form shall expose independent auto-approve toggles for navigation and tabs, web search, and page actions.
- **E03-REQ-15 — Auto-approved log:** WHEN an auto-approved mutating tool executes, the agent shall record the action in the transcript as auto-approved.

## Invariants & Boundaries

- Binding invariants: `INV-2` (mutations gated), `INV-4` (blocked URLs)
- Must not change: with the gate OFF every mutating tool still runs without prompts; blocked-URL and non-http(s) refusals still happen before any prompt or execution; `list_tabs` and `switch_tab` remain non-mutating.
- Auto-approve is the user's standing confirmation for a category, so the gate stays ON and INV-2 holds.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E03-REQ-12 | Gate ON, navigation auto-approved, `navigate` requested | Tab navigates; no confirmation message posted | Unit test |
| E03-REQ-12 negative | Gate ON, web search not auto-approved, `web_search` requested | Confirmation prompt appears before execution | Unit test |
| E03-REQ-13 | Confirm a prompt with "Don't ask again" checked | Category is saved; the next same-category action skips the prompt | Unit test and manual demo |
| E03-REQ-14 | Settings form with gate ON | Three independent toggles render and save round-trip | Unit test and manual demo |
| E03-REQ-15 | Auto-approved `navigate` executes | Transcript line names the tool, target, and auto-approved result | Unit test |
| INV-2 | Gate ON, category not auto-approved | Existing per-action confirmation still appears | Unit test |
| INV-4 | Navigation auto-approved, target `chrome://settings` | Refused before execution with no prompt | Unit test |

Verify: In the loaded extension with the gate ON, enable "navigation and tabs" auto-approve, then ask "open a new tab and search for flights"; the tab opens without a prompt while the web search still prompts. Check "Don't ask again for web search" on that prompt and repeat the search: it runs unprompted, and both actions appear in the transcript.

## References

- parent — _bmad-output/initiative-browser-ai-assistant/tickets/epic-browser-actions/epic-browser-actions.md, section Requirements
- architecture — _bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md (AD-4)
- safety — _local/ARCHITECTURE.md, section Action safety

## Notes

- Page actions applies to click/type/scroll when story 3.2 lands; the category toggle ships now.
- Decision: 2026-12-10 — Per-category toggles in Settings plus a "Don't ask again for this category" option on confirmation prompts (user-confirmed).
