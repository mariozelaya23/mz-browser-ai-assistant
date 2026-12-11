---
id: 5
type: story
title: "Assistant output renders as sanitized Markdown"
parent: epic-chat-core
covers: [E01-REQ-07]
okrs: []
invariants: [INV-1, INV-3]
context: [_bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md]
after: [4]
refined: true
hitl: false
risk: medium
---

# Assistant output renders as sanitized Markdown

## Description

Assistant messages render headings, lists, emphasis, code, links, and tables from sanitized Markdown;
raw HTML never injects, and clicking a link opens it in a new tab.

## Requirements

- **E01-REQ-07 — Render:** WHEN an assistant message is displayed, the panel shall render headings, lists, emphasis, inline code, fenced code, links, and tables.
- **E01-REQ-07 — No raw HTML:** IF assistant content contains HTML or script markup, THEN the panel shall render it as inert text and inject nothing.
- **E01-REQ-07 — Unsafe links:** IF a rendered link targets a non-http(s) URL, THEN clicking it shall open nothing.
- **E01-REQ-07 — Open link:** WHEN the user clicks an http(s) link in a rendered message, the background shall open it in a new tab.
- **E01-REQ-07 — User bubbles plain:** User messages shall render as plain text exactly as typed.

## Invariants & Boundaries

- Binding invariants: `INV-3` (page content is data — model output can be page-influenced, so sanitize strictly), `INV-1` (keys stay local)
- Must not change: stored content (rendering is view-side only; persistence keeps the raw Markdown text), user bubble rendering, and the port protocol apart from one additive open-link message.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-07 render | Assistant content with a heading, list, code fence, table | Rendered structure (heading/list/code/table), not raw markup | Automated component test |
| E01-REQ-07 no raw HTML | Content containing `<script>` or `<img onerror=…>` | Rendered as inert text; no script runs, no element injects | Automated negative test |
| E01-REQ-07 unsafe links | A link whose target is `javascript:…` | Clicking opens nothing | Automated test |
| E01-REQ-07 open link | Clicking an http(s) link | The background opens a new tab; non-http(s) targets are refused | Automated test |
| E01-REQ-07 user plain | A user message containing Markdown syntax | It renders as typed text | Automated test |

Verify: ask the assistant for a formatted list with a link; the reply renders formatted, the link opens in a new tab, and an injection attempt displays as inert text.

## References

- parent — _bmad-output/initiative-browser-ai-assistant/tickets/epic-chat-core/epic-chat-core.md, section Requirements
- architecture — _bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md (AD-3)

## Notes

- Assumption: only assistant bubbles render Markdown; user bubbles stay plain text, and action-log lines (`[Action] …`) render as ordinary Markdown paragraphs inside the assistant text.
- Assumption: the Markdown library and sanitization approach are chosen in the build plan under one constraint — no raw-HTML injection path; the choice is pinned in the arch spine §Stack at build.
- Assumption: link opening applies the http(s)-only target policy used by the browser-action tools; non-http(s) targets are refused.