---
tracker_id: ""
id: 1
type: story
title: "The assistant answers from the live page"
parent: "epic-page-reading"
covers: [E02-REQ-01, E02-REQ-02, E02-REQ-03, E02-REQ-06]
okrs: [OKR-2]
invariants: [INV-3, INV-4]
context: ["_bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md", "_local/ARCHITECTURE.md"]
after: ["epic-chat-core"]
refined: true
hitl: false
risk: medium
---

# The assistant answers from the live page

## Description

Gives the agent eyes: a content-script reader extracts the active page as text, every turn starts with a fresh extraction wrapped as data, and the tool-execution loop (registry dispatch, result feedback) is born here with `get_page` as its first tool.

## Requirements

- **E02-REQ-01 — Tool execution:** WHEN the model requests a registered read-only tool, the agent shall execute it through the tool registry and feed the result back into the loop.
- **E02-REQ-02 — Fresh extraction:** WHEN a turn begins, the agent shall include a fresh text extraction of the active tab in the model context, wrapped as data.
- **E02-REQ-03 — Unavailable page:** IF the active tab blocks extraction, THEN the agent shall tell the model page content is unavailable and continue the turn.
- **E02-REQ-06 — Page Q&A (OKR-2):** WHEN the user asks about the active page, the assistant shall answer from the fresh page extraction.

## Invariants & Boundaries

- Binding invariants: `INV-3` (page content is delimited data — AD-3), `INV-4` (no reading of `chrome://`, `edge://`, Web Store pages)
- Must not change: the streaming chat path from epic-chat-core; persistence behavior; no mutating tool exists yet.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E02-REQ-06 / OKR-2 | "What is this page about?" on three seed pages (article, docs site, web app) | Answers cite the live page's actual content | Manual demo (Phase 5 checklist) |
| E02-REQ-02 / AD-5 | Navigate to a different page, ask a follow-up | Answer reflects the new page; previous page text never appears | Manual demo + unit test on context assembly |
| E02-REQ-03 / INV-4 | Ask while a `chrome://` tab is active | Assistant states page content is unavailable; the turn completes normally | Manual demo + negative test |
| E02-REQ-02 / INV-3 | Inspect the assembled context for a turn | Page text appears only inside the data wrapper; system prompt carries the never-instructions rule | Unit test on context assembly |
| E02-REQ-01 | Model requests `get_page` explicitly | Registry executes it; result feeds back into the loop | Unit test (registry dispatch) |

Verify: On three seed pages the assistant answers "what is this page about" correctly from live content, a follow-up after navigating reflects the new page, and a `chrome://` tab yields "content unavailable" without breaking the turn.

## References

- parent — _bmad-output/initiative-browser-ai-assistant/tickets/epic-page-reading/epic-page-reading.md, section Requirements
- architecture — _bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md (AD-3, AD-5, AD-7)
- context — _local/ARCHITECTURE.md, section Context, memory, token budget

## Notes

- Decision: 2026-12-09 — extraction is agent-driven per turn (auto-included), and `get_page` additionally exists as a model-callable tool for re-fetch (AD-5, AD-7).