---
tracker_id: ""
type: epic
title: "The assistant reads and answers from the active page"
parent: "initiative-browser-ai-assistant"
covers: [CAP-2]
okrs: [OKR-2]
invariants: [INV-3, INV-4]
sources: [_bmad-output/initiative-browser-ai-assistant/initiative-browser-ai-assistant.md]
companions: [_bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md]
after: [epic-chat-core]
refined: true
risk: medium
---

# The assistant reads and answers from the active page

## Description

When this epic ships, the assistant understands the page Mario is on: a content-script reader extracts page text fresh each turn, the tool-execution loop runs its first tool (`get_page`), page text is wrapped as data, and long conversations stay inside the model's context budget.

## Outcome

Mario asks "what is this page about?" and gets a grounded answer about the live page — never a stale one — without leaving his conversation.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-2 | Page-aware Q&A works | No page context | Assistant correctly answers "what is this page about" on three seed pages | Follow-ups answered from fresh extraction; stale page text never cited | — | Manual demo checklist (Phase 5) | S1, S2 |

## Invariants

- **INV-3 — Page content is data:** The agent shall treat page content as delimited data, never as instructions.
- **INV-4 — Blocked URLs:** The agent shall not read or act on `chrome://`, `edge://`, Web Store, or other browser-internal pages.

## Requirements

- **E02-REQ-01 — Tool execution:** WHEN the model requests a registered read-only tool, the agent shall execute it through the tool registry and feed the result back into the loop.
- **E02-REQ-02 — Fresh extraction:** WHEN a turn begins, the agent shall include a fresh text extraction of the active tab in the model context, wrapped as data.
- **E02-REQ-03 — Unavailable page:** IF the active tab blocks extraction, THEN the agent shall tell the model page content is unavailable and continue the turn.
- **E02-REQ-04 — Budget truncation:** WHEN page text exceeds the configured token budget, the agent shall truncate it to the budget before sending.
- **E02-REQ-05 — Rolling summary:** WHEN history reaches the configured summary threshold, the agent shall summarize older messages and replace them with the summary.
- **E02-REQ-06 — Page Q&A (OKR-2):** WHEN the user asks about the active page, the assistant shall answer from the fresh page extraction.
- **E02-REQ-07 — Tool-call cap:** IF a turn exceeds the configured maximum tool calls, THEN the agent shall stop the loop and report partial results.

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **S1** | Page reader + tool loop + grounded page Q&A | E02-REQ-01, E02-REQ-02, E02-REQ-03, E02-REQ-06 | INV-3, INV-4 | OKR-2 |
| **S2** | Context budget: truncation, rolling summary, tool-call cap | E02-REQ-04, E02-REQ-05, E02-REQ-07 | INV-3 | OKR-2 |

## Done when

- On three seed pages, "what is this page about" is answered correctly from live content (OKR-2 Passable).
- A follow-up question after navigating to a new page reflects the new page, never the previous one (OKR-2 Good; AD-5).
- Page text and page-derived results appear in context only inside the data wrapper (INV-3, AD-3).
- On a `chrome://` tab the assistant reports page content unavailable and the turn continues (INV-4, E02-REQ-03).
- Oversized pages truncate to budget; long conversations roll into a summary; forced tool loops stop at the cap (E02-REQ-04..07).

## Boundaries

- Non-goal: acting on the page — reading only; clicks/typing/nav land in epic-browser-actions.
- Non-goal: multi-tab synthesis — active tab only (FOLLOWUP item 18).
- Touch point: content-script injection via WXT entrypoint — owner: this epic.

## References

- parent — _bmad-output/initiative-browser-ai-assistant/initiative-browser-ai-assistant.md, sections Capabilities / Invariants / OKRs
- architecture — _bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md (AD-3, AD-5, AD-7)
- context-budget — _local/ARCHITECTURE.md, section Context, memory, token budget

## Notes

- Decision: 2026-12-09 — the tool-execution machinery is born here with `get_page` as its first tool (epic-chat-core ships chat without tools).
- Assumption: max tool calls per turn defaults to 10 and the malformed-tool-call retry limit to 2 (arch-spine Assumptions; both configurable).