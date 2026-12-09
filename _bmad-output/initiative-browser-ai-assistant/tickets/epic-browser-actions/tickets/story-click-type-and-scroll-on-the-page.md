---
tracker_id: ""
id: 2
type: story
title: "Click, type, and scroll on the page"
parent: "epic-browser-actions"
covers: [E03-REQ-07, E03-REQ-08]
okrs: [OKR-3]
invariants: [INV-2, INV-4]
context: ["_bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md"]
after: [1]
refined: true
hitl: false
risk: medium
---

# Click, type, and scroll on the page

## Description

Gives the assistant hands on the page: the content-script actor resolves the model's target element and dispatches synthetic click, type, and scroll events — through the same gated dispatch and transcript logging as S1.

## Requirements

- **E03-REQ-07 — Interaction tools:** WHEN the model requests click or type, the content script shall dispatch the matching synthetic event on the resolved element.
- **E03-REQ-08 — Scroll tool:** WHEN the model requests scroll, the content script shall scroll the page or the resolved element by the requested amount.

## Invariants & Boundaries

- Binding invariants: `INV-2` (click/type/scroll are `mutates` — gated when ON), `INV-4` (no acting on blocked pages)
- Must not change: the gate and logging machinery from S1; the page reader from epic-page-reading.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E03-REQ-07 | Gated "click the sign-in link" on a test page | Confirm → link activates; action logged with target | Manual demo |
| E03-REQ-07 | Gated "type 'hello' into the search box" | Confirm → input contains "hello"; action logged | Manual demo |
| E03-REQ-08 | Gated "scroll down" | Confirm → viewport moves down; action logged | Manual demo |
| E03-REQ-07 | Target element does not exist | Model receives a not-found result; no event dispatched | Negative test |

Verify: On a test page, gated click, type, and scroll each execute after confirmation, land on the intended element or viewport, and appear in the transcript log; a missing target returns a not-found result.

## References

- parent — _bmad-output/initiative-browser-ai-assistant/tickets/epic-browser-actions/epic-browser-actions.md, section Requirements
- architecture — _bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md (AD-4, AD-7)
- limits — _local/ARCHITECTURE.md (feasibility constraint 3: untrusted synthetic events)

## Notes

- Assumption: synthetic-event resistance on some sites is an accepted MVP limitation; per-site workarounds are post-MVP (FOLLOWUP item 7).