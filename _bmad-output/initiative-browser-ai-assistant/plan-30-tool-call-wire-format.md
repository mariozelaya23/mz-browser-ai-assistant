---
title: 'Serialize tool calls to the provider wire format'
type: bugfix
ticket: ''
created: '2026-12-11'
status: built
baseline_revision: '170d8bad83adb686614fd629a30bc48f467a141e'
route: oneshot
route_source: auto
risk: medium
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context: ['lib/client.ts', 'lib/client.test.ts', 'lib/agent-loop.ts']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Live testing (2026-12-11) failed every turn that used a tool: after the first tool
executes, the second provider round returns `HTTP 400: messages[4].tool_call_id: expected a
non-empty string`. `streamChatCompletion` sends the loop-internal `ChatMessage[]` verbatim
(camelCase `toolCalls`/`toolCallId`), so the request never carries OpenAI's `tool_calls`/
`tool_call_id` and the gateway rejects the tool message. Tool use has never worked live — the
deferral in `deferred-work.md` (story 2.1) flagged exactly this, and FOLLOWUP #4b left the real-key
round-trip unprobed because the unit tests mock the client.

**Approach:** Serialize outgoing messages to the OpenAI wire format inside `lib/client.ts`
(`toolCalls` → `tool_calls`, `toolCallId` → `tool_call_id`, camelCase keys never sent), and give any
streamed tool call without an `id` a stable generated non-empty id so the assistant `tool_calls`
entry and the tool result's `tool_call_id` always match. The internal `ChatMessage` contract and the
agent loop are unchanged.

**Success signal:** A unit test asserts the request body carries snake_case `tool_calls`/
`tool_call_id` and no camelCase keys; another asserts a missing streamed id becomes a non-empty
`call_*` id; the full check suite is green. The remaining hitl is a live real-key tool round-trip.

</frozen-after-approval>

## Implementation Notes

- 2026-12-11: added `toWireMessages` in `lib/client.ts` (module-private `WireChatMessage`) and used
  it for the request body; `collectedToolCalls` now assigns `call_<uuid>` when a streamed call never
  carried an id. Two regression tests in `lib/client.test.ts` inspect the serialized body and the
  fallback id.
- Root cause confirmed against the live error: the gateway's OpenAI-schema validator names
  `tool_call_id`, and our body had only camelCase fields. The wire serialization is the core fix; the
  id fallback closes the deferred-work gap (a provider that omits `id` cannot produce an empty
  `tool_call_id`).
- Verified green: `tsc --noEmit`, 199 Vitest tests (197 + 2 new), ESLint, `wxt build`. INV-1
  unaffected (no key material touched).

## Plan Change Log

## Review Triage Log

- **Wire serialization drops a legitimate empty-string `tool_call_id`** — self-reviewed, not an
  issue: `toWireMessages` emits `tool_call_id` whenever the field is defined (including `''`), so a
  genuinely empty id still reaches the provider as `''` and fails loudly rather than being silently
  dropped; `collectedToolCalls` guarantees the agent loop never produces an empty id, so the normal
  path never hits it.
- **Generated id could collide across rounds** — self-reviewed, not an issue: ids are
  `call_<uuid>` (randomUUID), unique across rounds within one turn.
- **`crypto.randomUUID` availability** — verified: present on the MV3 service worker global and in
  the Vitest Node environment.

## Verification

**Commands:**
- `npx vitest run lib/client.test.ts lib/agent-loop.test.ts` -- expected: pass
- `npx tsc --noEmit` -- expected: clean
- `npm test` -- expected: full suite green (199)
- `npm run lint` -- expected: clean
- `npm run build` -- expected: clean build to `.output/chrome-mv3`
