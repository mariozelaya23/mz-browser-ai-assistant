---
tracker_id: ""
type: epic
title: "Chat with the assistant from the side panel"
parent: "initiative-browser-ai-assistant"
covers: [CAP-1]
okrs: [OKR-1]
invariants: [INV-1]
sources: [_bmad-output/initiative-browser-ai-assistant/initiative-browser-ai-assistant.md]
companions: [_bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md]
after: []
refined: true
risk: medium
---

# Chat with the assistant from the side panel

## Description

When this epic ships, Mario opens the side panel, configures a provider (OpenCode, OpenRouter, or custom), and holds a streamed conversation with the assistant; conversations persist across browser restarts. The WXT scaffold and dependencies land inside this epic's first story.

## Outcome

Mario talks to his AI assistant from any page, with the provider and model of his choice and no loss of history between sessions.

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-1 | Conversations survive restarts | No assistant exists | One prior conversation resumes with full history after a browser restart | Multiple conversations coexist and switch cleanly | — | Manual demo checklist (Phase 5) | S1, S2 |

## Invariants

- **INV-1 — Keys stay local:** The extension shall store provider API keys only in `chrome.storage.local` and send them only to the user-selected provider endpoint.

## Requirements

- **E01-REQ-01 — Settings persist:** WHEN the user saves settings, the extension shall store provider preset, API key, model id, and the gate toggle in `chrome.storage.local`.
- **E01-REQ-02 — Streamed reply:** WHEN the user sends a chat message, the background shall stream the provider's reply into the side panel incrementally.
- **E01-REQ-03 — Failure surfaced:** IF a provider request fails, THEN the side panel shall show the failed step and an error message and preserve the user's draft.
- **E01-REQ-04 — Resume after restart (OKR-1):** WHEN the browser restarts, the side panel shall list prior conversations and resume the selected one from IndexedDB.

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **S1** | First streamed conversation: scaffold, settings, provider client, chat UI | E01-REQ-01, E01-REQ-02, E01-REQ-03 | INV-1 | — |
| **S2** | Persistent conversations with resume after restart | E01-REQ-04 | INV-1 | OKR-1 |

## Done when

- A message sent from the side panel streams a complete reply from the configured provider (E01-REQ-02).
- An invalid key or provider outage shows an error without losing the draft (E01-REQ-03).
- After a browser restart, prior conversations are listed and resume with full history (OKR-1 Passable).
- The API key exists only in `chrome.storage.local` and is sent only to the preset endpoint (INV-1).

## Boundaries

- Non-goal: page context and tools — chat runs without page reading until epic-page-reading.
- Non-goal: confirmation-gate enforcement — the toggle persists here; enforcement lands in epic-browser-actions.
- Touch point: OpenCode / OpenRouter / custom provider APIs — consumed via the shared client; owner: this epic.

## References

- parent — _bmad-output/initiative-browser-ai-assistant/initiative-browser-ai-assistant.md, sections Capabilities / Invariants / OKRs
- architecture — _bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md (AD-1, AD-2, AD-6, AD-8)
- providers — _local/ARCHITECTURE.md, section Providers

## Notes

- Decision: 2026-12-09 — WXT scaffold and dependencies fold into S1 (no standalone setup story, per slicing rules).
- Decision: 2026-12-09 — build order is chat core → page reading → browser actions; each epic is independently demoable.