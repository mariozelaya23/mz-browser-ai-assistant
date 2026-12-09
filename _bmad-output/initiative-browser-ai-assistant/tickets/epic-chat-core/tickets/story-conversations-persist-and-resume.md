---
tracker_id: ""
id: 2
type: story
title: "Conversations persist and resume across restarts"
parent: "epic-chat-core"
covers: [E01-REQ-04]
okrs: [OKR-1]
invariants: [INV-1]
context: ["_bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md"]
after: [1]
refined: true
hitl: false
risk: low
---

# Conversations persist and resume across restarts

## Description

Chat history moves into Dexie (IndexedDB) owned by the background, so Mario's conversations survive browser restarts and he can switch between them from the panel.

## Requirements

- **E01-REQ-04 — Resume after restart (OKR-1):** WHEN the browser restarts, the side panel shall list prior conversations and resume the selected one from IndexedDB.

## Invariants & Boundaries

- Binding invariants: `INV-1` (keys stay local — settings remain in `chrome.storage.local`, untouched by this story)
- Must not change: the streaming chat path from S1; only persistence and resume are added (AD-6: the background is the sole Dexie writer).

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-04 | Have a conversation, restart the browser, reopen the panel | Prior conversations listed; selecting one shows its full history | Manual demo (restart + checklist) |
| E01-REQ-04 | Start a second conversation, switch between the two | Each conversation shows its own history | Manual demo |

Verify: After restarting the browser, the panel lists the prior conversation and reopening it shows the full history; a second conversation coexists and switches cleanly (OKR-1 Good band).

## References

- parent — _bmad-output/initiative-browser-ai-assistant/tickets/epic-chat-core/epic-chat-core.md, section Requirements
- architecture — _bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md (AD-6, core-entity ERD)

## Notes

- Assumption: Dexie table shapes are settled at build time (deferred decision in the spine); the story verifies behavior, not schema.