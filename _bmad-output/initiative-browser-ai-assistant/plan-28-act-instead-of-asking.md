---
title: 'Act instead of asking to proceed'
type: bugfix
ticket: ''
created: '2026-12-11'
status: built
baseline_revision: '331fcbd3ae796e449d33b2a9ed286763538737bc'
route: oneshot
route_source: auto
risk: low
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context: ['lib/context.ts', 'lib/context.test.ts']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The model ends turns with "What I'd do next … shall I proceed?" and waits for the user
to type "proceed", even with all three auto-approve categories checked (FOLLOWUP #28). The system
prompt tells the model that mutating actions need the user's confirmation, so it asks for permission
in chat — but the real confirmation point is the panel gate (AD-4) or auto-approve (E03-REQ-12).

**Approach:** Rewrite the confirmation sentence in `SYSTEM_PROMPT` (`lib/context.ts`): confirmation
is handled automatically by the panel (a confirmation prompt or category auto-approve), so the model
must call the tool directly whenever the user asks for an action and must never ask permission in
chat; keep the existing rule that a declined action is not retried. Update the context tests to pin
the new wording.

**Success signal:** The system prompt states that confirmation is handled by the panel and that the
model calls tools directly without asking in chat; `lib/context.test.ts` asserts it; the full check
suite is green. (A real-key demo confirming the behavior change is the optional hitl probe for
FOLLOWUP #28.)

</frozen-after-approval>

## Implementation Notes

Oneshot: the change is one prompt sentence in `lib/context.ts` plus test assertions — well under
100 lines, no behavioral code touched. Risk low: the gate/auto-approve machinery (AD-4/INV-2,
`lib/tools.ts` dispatch) is untouched; only the model-facing instruction changes. The tool schema
descriptions in `lib/tools.ts` ("needs the user's confirmation") stay: they describe the gate
factually, and the corrected system prompt now supersedes them with an explicit act-don't-ask rule.
The never-instructions rule, `<page_data>` handling, and the decline-no-retry rule are preserved.

Review patch (quick lens): the first wording claimed a confirmation prompt or auto-approve always
applies, which is false with the gate off (`lib/tools.ts:575` only runs the gate when
`confirmEnabled`). Rephrased config-independently: "whether an action needs confirmation is decided
by the panel's settings, not by you"; test assertions updated; re-verified green (190 Vitest tests,
typecheck, lint, build).

## Plan Change Log

## Review Triage Log

- **Gate-off inaccuracy in the prompt wording** — medium, real. The gate block runs only when
  `gate.confirmEnabled` is true (`lib/tools.ts:575`); with the gate off neither a prompt appears nor
  is the call auto-approved, so "either a confirmation prompt appears or the category is
  auto-approved" misdescribed that supported configuration. Patched: rephrased to
  "whether an action needs confirmation is decided by the panel's settings, not by you"
  (config-independent); `lib/context.test.ts` assertions updated; suite re-run green.
- **Plan file lacks a trailing newline** — low, real, cosmetic. Fixed during finalization (this
  edit adds the trailing newline).
- **Four `_local/` docs missing before commit** — medium, real. AGENTS.md requires the docs updated
  before the commit, and precedent commits (`5bfbcef`, `b71220d`) include them. Patched: TODO /
  ARCHITECTURE / FOLLOWUP / HANDOFF updated for the #28 disposition in the same commit.

## Verification

**Commands:**
- `npx vitest run lib/context.test.ts` -- expected: all context tests pass, including the new act-directly assertions
- `npm run typecheck` -- expected: no errors
- `npm test` -- expected: full suite green (189 existing tests + new assertions)
- `npm run lint` -- expected: no errors
- `npm run build` -- expected: clean build to `.output/chrome-mv3`
