---
tracker_id: ""
id: 3
type: story
title: "Vision-gated screenshots"
parent: "epic-browser-actions"
covers: [E03-REQ-10, E03-REQ-11]
okrs: []
invariants: []
context: ["_bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md"]
after: ["epic-page-reading"]
refined: true
hitl: false
risk: low
---

# Vision-gated screenshots

## Description

Completes the tool set with the optional screenshot tool: the visible tab is captured for vision-capable models and attached to the model context, while non-vision models never see the tool in their schema list.

## Requirements

- **E03-REQ-10 — Vision gating:** WHERE the screenshot tool is registered, the agent shall offer it only when the selected model supports vision.
- **E03-REQ-11 — Screenshot capture:** WHEN the model requests screenshot on a vision-capable model, the background shall capture the visible tab and attach the image to the model context.

## Invariants & Boundaries

- Binding invariants: none beyond the epic (screenshot is read-only — `mutates` is false, no gate prompt; the blocked-URL rule of INV-4 still applies to which tabs can be captured meaningfully)
- Must not change: the tool registry contract (AD-7); capability routing stays settings-driven (model vision flag), never hardcoded.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E03-REQ-10 | Inspect tool schemas sent to a non-vision model | `screenshot` absent from the schema list | Unit test on registry filtering |
| E03-REQ-10 | Inspect tool schemas sent to a vision model | `screenshot` present | Unit test on registry filtering |
| E03-REQ-11 | "What do you see?" with a vision model | Visible tab captured and attached; answer describes actual screen content | Manual demo |

Verify: A vision model sees and can use the screenshot tool to describe the visible tab; a non-vision model's schema list never contains it.

## References

- parent — _bmad-output/initiative-browser-ai-assistant/tickets/epic-browser-actions/epic-browser-actions.md, section Requirements
- architecture — _bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md (AD-7, §AI and probabilistic boundaries — capability-tier routing)
- decision — _bmad-output/initiative-browser-ai-assistant/initiative-browser-ai-assistant.md (Notes, 2026-12-09)

## Notes

- Decision: 2026-12-09 — vision support is a per-model setting flag maintained in the provider preset data, not a runtime probe (no source defines a probe; flagged for build-time confirmation).