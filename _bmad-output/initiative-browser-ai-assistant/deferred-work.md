# Deferred work

- source_plan: `_bmad-output/initiative-browser-ai-assistant/tickets/epic-chat-core/tickets/story-first-streamed-conversation-plan.md`
  summary: OpenCode Go's custom User-Agent is set via a fetch header that Chromium strips (forbidden header name), so the Go requirement may not be met from the extension.
  evidence: UA-strip is certain per the Fetch spec; the Node test allows setting UA and gives false confidence. Whether Go actually rejects session-header-only clients is unsettled — settled by the FOLLOWUP #4 hitl real-key call from the loaded extension. The OpenCode Pay-as-you-go preset is the guaranteed fallback.
  resolved: 2026-12-09 (hitl) — the OpenCode Go gateway accepted a session-header-only request from the loaded extension (UA stripped); streaming worked end-to-end. See FOLLOWUP #4.

- source_plan: `_bmad-output/initiative-browser-ai-assistant/tickets/epic-page-reading/tickets/story-assistant-answers-from-the-live-page-plan.md`
  summary: Tool-call delta accumulation trusts spec-required fields — a provider/gateway emitting `delta.tool_calls` fragments without `index` (silently dropped) or without `id` (empty `tool_call_id` fed back) would degrade the tool loop unverified.
  evidence: `lib/client.ts` drops fragments lacking `index` and keeps entries whose `id` never arrives; no target provider was shown to emit those shapes (OpenAI spec requires both). Unverified medium if true — settled by the real-key hitl `get_page` round-trip, which also resolves FOLLOWUP #4(b) gateway tool-calling fidelity.

- source_plan: `_bmad-output/initiative-browser-ai-assistant/tickets/epic-page-reading/tickets/story-long-conversations-stay-within-budget-plan.md`
  summary: The malformed-tool-call retry limit (arch-spine Assumptions / FOLLOWUP #20, default 2 retries before the turn fails visibly) is not implemented — malformed calls are bounded only incidentally by `budget.maxToolCalls`.
  evidence: Pre-existing: story 2.1's frozen intent bounded malformed handling with the hard round cap, and no story traced a retry limit; the spine (§AI and probabilistic boundaries + Assumptions) describes validation errors fed back and a visible turn failure past a configured limit. Story 2.2 review finding 5 confirmed the limit is still absent; malformed dispatches remain bounded by the tool-call cap, so the runaway-spend risk is contained. Owner: a future story that owns tool-failure semantics (or epic 3).