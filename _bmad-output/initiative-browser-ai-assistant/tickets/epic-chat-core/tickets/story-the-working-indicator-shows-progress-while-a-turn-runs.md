---
id: 4
type: story
title: "The working indicator shows progress while a turn runs"
parent: epic-chat-core
covers: [E01-REQ-06]
okrs: []
invariants: [INV-1]
context: [_bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md]
after: [3]
refined: true
hitl: false
risk: low
---

# The working indicator shows progress while a turn runs

## Description

Instead of a static "…" bubble, the panel shows elapsed time, the current activity (tool call, page
read, waiting for confirmation), and streamed reasoning text when the provider exposes it.

## Requirements

- **E01-REQ-06 — Elapsed time:** WHEN a turn starts, the panel shall show an elapsed-time count that runs until the turn ends.
- **E01-REQ-06 — Activity lines:** WHILE a turn is in flight, the panel shall show the current activity: tool call, page read, or confirmation wait.
- **E01-REQ-06 — Reasoning stream:** IF the provider streams reasoning deltas, THEN the panel shall show the streamed reasoning text in the working area.
- **E01-REQ-06 — Fallback:** IF the provider streams no reasoning, THEN the panel shall show elapsed time and activity lines instead of a static bubble.
- **E01-REQ-06 — Ephemeral reasoning:** The panel shall show reasoning text only during the turn and never persist it to conversation history.

## Invariants & Boundaries

- Binding invariants: `INV-1` (keys stay local)
- Must not change: the stored-message shape (user+assistant content only, AD-6), the gate protocol (activity events are additive), the keepalive ping behavior, and the action-log lines.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-06 elapsed time | A turn starts | The working area shows elapsed time counting up | Automated component test (fake timers) |
| E01-REQ-06 activity lines | Tool dispatch or confirmation pending | The working area names the current activity | Automated test (port event → render) |
| E01-REQ-06 reasoning stream | SSE chunks carry reasoning deltas | Reasoning text streams into the working area | Automated client + panel test |
| E01-REQ-06 fallback | Provider streams no reasoning | Elapsed time and activity lines show; no empty reasoning area | Automated test |
| E01-REQ-06 ephemeral reasoning | A turn finishes after reasoning streamed | The stored assistant message excludes reasoning text | Automated test |

Verify: with a real key on a reasoning-capable model, the working area streams thinking text with elapsed time; on a model without reasoning it shows elapsed time and activity lines.

## References

- parent — _bmad-output/initiative-browser-ai-assistant/tickets/epic-chat-core/epic-chat-core.md, section Requirements
- architecture — _bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md (AD-1, AD-2, AD-6)

## Notes

- Open question: which delta field the configured providers stream for reasoning (`reasoning`, `reasoning_content`, or none) — confirm at build (FOLLOWUP #27); the fallback covers absence.
- Assumption: reasoning text is display-only and never persisted, keeping the stored-message shape and AD-6 untouched.
- Assumption: activity events are a new additive Background→panel message type emitted from the agent loop and dispatch path.