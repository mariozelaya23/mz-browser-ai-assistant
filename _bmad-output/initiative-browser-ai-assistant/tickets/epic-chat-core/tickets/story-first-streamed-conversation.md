---
tracker_id: ""
id: 1
type: story
title: "First streamed conversation from the side panel"
parent: "epic-chat-core"
covers: [E01-REQ-01, E01-REQ-02, E01-REQ-03]
okrs: []
invariants: [INV-1]
context: ["_bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md", "_local/ARCHITECTURE.md"]
after: []
refined: true
hitl: true
risk: medium
---

# First streamed conversation from the side panel

## Description

Stands up the WXT extension skeleton (side panel, background, content-script entrypoints), the provider settings, and the OpenAI-compatible client, so Mario's first streamed conversation works end-to-end. Scaffold and dependencies are folded into this story.

## Requirements

- **E01-REQ-01 — Settings persist:** WHEN the user saves settings, the extension shall store provider preset, API key, model id, and the gate toggle in `chrome.storage.local`.
- **E01-REQ-02 — Streamed reply:** WHEN the user sends a chat message, the background shall stream the provider's reply into the side panel incrementally.
- **E01-REQ-03 — Failure surfaced:** IF a provider request fails, THEN the side panel shall show the failed step and an error message and preserve the user's draft.

## Invariants & Boundaries

- Binding invariants: `INV-1` (keys stay local)
- Must not change: the provider client sends the key only to the preset's endpoint (AD-1); no provider call originates outside the background (AD-2).

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-01 | Save OpenCode preset, key, and model in settings | Values readable from `chrome.storage.local`; no key literal anywhere in the repo | Manual check + `grep` for key patterns in source |
| E01-REQ-02 | Send "hello" with a configured provider | Reply streams token-by-token into the side panel | Manual demo (hitl: real key, unpacked load) |
| E01-REQ-03 | Send a message with an invalid key | Panel shows the provider error and the failed step; the draft text remains in the input | Manual demo (hitl) |

Verify: With a real provider key entered, a message sent from the side panel streams a complete reply; with an invalid key, an error appears and the draft survives.

## References

- parent — _bmad-output/initiative-browser-ai-assistant/tickets/epic-chat-core/epic-chat-core.md, section Requirements
- architecture — _bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md (AD-1, AD-2, AD-6, AD-8)
- providers — _local/ARCHITECTURE.md, section Providers

## Notes

- Decision: 2026-12-09 — WXT scaffold, dependencies, and the platform adapter (AD-8) land in this story; no standalone setup story.
- Assumption: the Phase 3 scaffold pins stack versions and records them in the arch spine (deferred-decisions table).