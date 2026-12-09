---
tracker_id: ""
id: 2
type: story
title: "Long conversations stay within the context budget"
parent: "epic-page-reading"
covers: [E02-REQ-04, E02-REQ-05, E02-REQ-07]
okrs: [OKR-2]
invariants: [INV-3]
context: ["_bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md"]
after: [1]
refined: true
hitl: false
risk: low
---

# Long conversations stay within the context budget

## Description

Keeps turns affordable and bounded: page text truncates to the configured token budget, older messages roll into a summary at the configured history threshold, and the tool-call cap stops runaway loops with a visible partial report.

## Requirements

- **E02-REQ-04 — Budget truncation:** WHEN page text exceeds the configured token budget, the agent shall truncate it to the budget before sending.
- **E02-REQ-05 — Rolling summary:** WHEN history reaches the configured summary threshold, the agent shall summarize older messages and replace them with the summary.
- **E02-REQ-07 — Tool-call cap:** IF a turn exceeds the configured maximum tool calls, THEN the agent shall stop the loop and report partial results.

## Invariants & Boundaries

- Binding invariants: `INV-3` (summaries of page-derived content stay labeled as data)
- Must not change: the extraction path from S1; budgets and thresholds are settings-driven (`budget.pageTokens`, `budget.summaryThreshold`).

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E02-REQ-04 | Open a page whose text exceeds the budget | Sent context contains at most `budget.pageTokens` of page text | Unit test on truncation |
| E02-REQ-05 | Drive a synthetic conversation past the summary threshold | Older messages replaced by a summary; recent turns verbatim; answer quality holds on a follow-up | Unit test + manual demo |
| E02-REQ-07 | Force a tool loop past the cap | Loop stops at the cap; panel shows a partial-results report | Negative test |

Verify: An oversized page truncates to budget, a long conversation rolls into a summary at the threshold, and a forced tool loop stops at the cap with a partial report in the panel.

## References

- parent — _bmad-output/initiative-browser-ai-assistant/tickets/epic-page-reading/epic-page-reading.md, section Requirements
- architecture — _bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md (AD-5, §AI and probabilistic boundaries, Assumptions)
- context — _local/ARCHITECTURE.md, section Context, memory, token budget

## Notes

- Assumption: defaults — page budget 6–8k tokens, summary threshold 60–70% of model context, max 10 tool calls per turn (arch-spine Assumptions; all configurable via settings).
- Decision: 2026-12-09 — summary prompt and model are build-time choices (deferred in the spine), verified by the threshold behavior, not by a fixed prompt.