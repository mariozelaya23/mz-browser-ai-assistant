# Deferred work

- source_plan: `_bmad-output/initiative-browser-ai-assistant/tickets/epic-chat-core/tickets/story-first-streamed-conversation-plan.md`
  summary: OpenCode Go's custom User-Agent is set via a fetch header that Chromium strips (forbidden header name), so the Go requirement may not be met from the extension.
  evidence: UA-strip is certain per the Fetch spec; the Node test allows setting UA and gives false confidence. Whether Go actually rejects session-header-only clients is unsettled — settled by the FOLLOWUP #4 hitl real-key call from the loaded extension. The OpenCode Pay-as-you-go preset is the guaranteed fallback.
  resolved: 2026-12-09 (hitl) — the OpenCode Go gateway accepted a session-header-only request from the loaded extension (UA stripped); streaming worked end-to-end. See FOLLOWUP #4.