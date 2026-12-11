---
id: 3
type: story
title: "Messages sent during a turn queue and send in order"
parent: epic-chat-core
covers: [E01-REQ-05]
okrs: []
invariants: [INV-1]
context: [_bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md]
after: [1, 2]
refined: true
hitl: false
risk: medium
---

# Messages sent during a turn queue and send in order

## Description

Mario can type and send follow-ups while the assistant streams: they wait in a visible queue and
dispatch in order when the transcript goes idle, each as a normal turn.

## Requirements

- **E01-REQ-05 — Queue send:** WHEN the user sends a non-empty message while a turn is in flight, the panel shall enqueue it as a pending message.
- **E01-REQ-05 — Composer stays live:** WHILE a turn is in flight, the panel shall keep the composer and Send button enabled.
- **E01-REQ-05 — Ordered dispatch:** WHEN an in-flight turn ends, the panel shall dispatch the oldest enqueued message as a new turn.
- **E01-REQ-05 — Cancel:** IF the user cancels an enqueued message before dispatch, THEN the panel shall remove it without sending.
- **E01-REQ-05 — Failed queued turn:** IF a dispatched queued turn fails, THEN the panel shall surface the error and keep dispatching the remaining queue.
- **E01-REQ-05 — Switch clears:** IF the user switches conversation or starts New while messages are queued, THEN the panel shall clear the queue.
- **E01-REQ-05 — Ephemeral queue:** IF the panel closes while messages are queued, THEN the panel shall discard the queue without persisting any enqueued message.

## Invariants & Boundaries

- Binding invariants: `INV-1` (keys stay local)
- Must not change: the background turn protocol (one `chat_send` triggers one turn, AD-2), the turn persistence path (AD-6), and the confirmation gate flow (AD-4).

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-05 queue send | User sends while a reply streams | Message appears in the pending queue, not yet in the transcript | Automated component test |
| E01-REQ-05 ordered dispatch | Two messages queued; the turn ends | Oldest dispatches first, then the next, each as its own turn | Automated component test |
| E01-REQ-05 cancel | User cancels the middle queued item | It is removed; remaining items dispatch in order | Automated component test |
| E01-REQ-05 failed queued turn | A queued turn errors | Error banner shows; the remaining queue keeps dispatching | Automated test |
| E01-REQ-05 switch clears | Conversation switch or New with a non-empty queue | Queue is emptied | Automated test |

Verify: loaded unpacked, send a message, then send two more while it streams; both queued messages send in order after the reply, and cancelling one before its turn stops it from sending.

## References

- parent — _bmad-output/initiative-browser-ai-assistant/tickets/epic-chat-core/epic-chat-core.md, section Requirements
- architecture — _bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md (AD-2, AD-6)

## Notes

- Assumption: a failed queued turn surfaces its error and the queue continues with the remaining items; the failed item is not re-queued.
- Assumption: switching conversation or starting New clears the queue; queued messages are transient until dispatched and are not persisted with the panel closed.