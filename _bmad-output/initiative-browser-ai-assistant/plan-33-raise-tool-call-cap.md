---
title: 'Raise the tool-call cap so research turns are not cut off'
type: bugfix
ticket: ''
created: '2026-12-11'
status: built
baseline_revision: 'aef4d117768126bae56facaea49e085f31912b47'
route: oneshot
route_source: auto
risk: low
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context: ['types.ts', 'lib/settings.ts', 'lib/settings.test.ts', 'entrypoints/sidepanel/SettingsForm.tsx']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The user hit the `budget.maxToolCalls` cap (default 10) on three live research turns and
asked why tool calls are limited at all. Reads (`get_page`) spend the same budget as actions, so a
research task that reads several pages legitimately exceeds 10 well before it can answer. The cap is
meant as a runaway-loop guard, not a working limit, but 10 is far too low for that role.

**Approach:** Raise `DEFAULT_SETTINGS.budget.maxToolCalls` to 100 (a runaway failsafe that no realistic
turn reaches) and, on load, treat a stored value equal to the old default (10) as the untuned default
and adopt the new one, so existing installs get the headroom without re-saving. The field stays visible
and editable in Settings, and the loop still answers at the cap (fix #32).

**Success signal:** Settings tests pin the raised default and the legacy-10 migration; the full suite is
green. Remaining hitl: a live research re-test.

</frozen-after-approval>

## Implementation Notes

- 2026-12-11: `types.ts` default `maxToolCalls` 10 → 100 with a comment that it is a runaway guard, not
  a working limit. `lib/settings.ts` `asMaxToolCalls` maps a stored `10` to the new default (any other
  stored value is respected). Added a settings test. The Settings form already exposes the field.
- Why 100 and not unlimited: an unbounded loop is a real spend risk on the Go allowance; 100 is a hard
  backstop no normal turn hits, and the loop answers with the gathered results at the cap.
- Verified green: typecheck, 202 Vitest tests, ESLint, `wxt build`.

## Plan Change Log

## Review Triage Log

- **Legacy-10 migration overrides a deliberate 10** — accepted: 10 was the shipped default and is too
  low to be a useful working cap, so treating it as untuned is reasonable; a user who truly wants 10
  can set it again and it will be re-raised only while it equals exactly 10 (a documented trade-off).
- **Double-digit cap may increase spend** — accepted and documented: the field is in Settings; the
  comment states the field's purpose is a runaway guard.

## Verification

**Commands:**
- `npx vitest run lib/settings.test.ts` -- expected: pass (incl. the migration test)
- `npx tsc --noEmit` -- expected: clean
- `npm test` -- expected: full suite green (202)
- `npm run lint` -- expected: clean
- `npm run build` -- expected: clean build to `.output/chrome-mv3`
