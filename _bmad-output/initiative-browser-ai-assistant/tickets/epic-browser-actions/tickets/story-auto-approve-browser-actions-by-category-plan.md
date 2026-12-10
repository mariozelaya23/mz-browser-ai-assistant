---
title: 'Auto-approve browser actions by category'
type: feature
ticket: 4
created: '2026-12-10'
status: built
baseline_revision: '8eaa744b10bc6e30df6ad6a54e08e63e5f3c6d4d'
route: full
route_source: auto
risk: medium
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context:
  - _bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md
  - _local/ARCHITECTURE.md
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** E03-REQ-12, E03-REQ-13, E03-REQ-14, E03-REQ-15, INV-2, INV-4, OKR-3

**Problem:** Every mutating tool prompts, even when Mario is deliberately delegating a routine category such as navigation or search. He wants Kilo Code-style auto-approve so routine work flows without a prompt while other categories stay gated.

**Approach:** Add per-category auto-approve to the gate settings — navigation and tabs (`navigate`, `open_tab`), web search (`web_search`), and page actions (for the future `click`/`type`/`scroll` tools). With the gate ON, an auto-approved category executes without a prompt and logs as auto-approved; other categories still prompt. The Settings form gets the three toggles, and each confirmation prompt offers "Don't ask again for this category", which persists that category.

## Boundaries & Constraints

**Always:** Auto-approve defaults off; the master `gate.confirmEnabled` remains the gate; auto-approve is the user's standing confirmation for a category (INV-2); blocked and non-http(s) targets are still refused before the gate (INV-4); auto-approved executions are recorded in the transcript; remembered categories persist in `chrome.storage.local`; prompt memory applies to later calls in the same turn.

**Never:** build `click`/`type`/`scroll` (story 3.2) or screenshots (story 3.3); auto-approve screenshots; add a per-tool policy; change gate-OFF behavior (everything runs, logged as done); change the prompt for categories that are not auto-approved; add dependencies or a Dexie schema change; let a page or model enable auto-approve.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| E03-REQ-12 | AUTO_APPROVED | Gate ON, category auto-approved | Tool executes; no confirmation message; log says `auto-approved` | Executor failure still logs `failed` |
| E03-REQ-12 | NOT_APPROVED | Gate ON, category not auto-approved | Existing confirmation prompt appears before execution | Decline path unchanged |
| E03-REQ-13 | REMEMBER_PROMPT | Confirm with "Don't ask again" checked | Category becomes auto-approved; persists; the next same-category call (same turn or later) skips the prompt | Save failure does not undo the approved action |
| E03-REQ-13 | NO_CATEGORY | Mutating tool without a category (future) | Prompt appears; no remember option is offered or persisted | Fail closed to prompting |
| E03-REQ-14 | SETTINGS_TOGGLES | Settings form, gate ON | Three independent toggles render; Save/load round-trips each | Non-boolean stored value falls back to false |
| E03-REQ-14 | GATE_OFF_UI | Gate toggle off | Category toggles are disabled and irrelevant | — |
| E03-REQ-15 | AUTO_LOG | Auto-approved action executes | Transcript line names tool, target, and auto-approved result | — |
| INV-2 | NON_APPROVED_GATE | Gate ON, category off | Per-action prompt is still required | — |
| INV-4 | BLOCKED_AUTO | Auto-approved navigation targets `chrome://settings` | Refused before execution, no prompt | Refusal logged |

</frozen-after-approval>

## Code Map

- `types.ts` — `GateSettings` (:21) gains `autoApprove: Record<ActionCategory, boolean>`; new `ActionCategory` union + `ACTION_CATEGORY_LABELS`; `action_confirm` (:187) gains `category`; `action_confirm_result` gains `rememberCategory?`.
- `lib/settings.ts` — `SETTING_KEYS` (:18), `loadSettings` (:81), `saveSettings` (:111): three `gate.autoApprove.*` keys, boolean clamp-on-load, default false.
- `lib/tools.ts` — `ToolContext` (:19) gate gains `autoApprove` + `onAutoApprove`; `ToolDefinition` (:61) gains `category`; register `navigate`/`open_tab` as navigation and `web_search` as search; gate check (: gate block) skips the prompt only when gate ON and category approved; `ConfirmDecision`; log outcome `auto-approved` vs `done`.
- `lib/agent-loop.ts` — `AgentTurnOptions` (:17) `confirmAction` (:34) returns a decision; add `onAutoApprove`; gate context (:104) passes settings category flags and mutates the live settings object on remember, then notifies the background to persist.
- `entrypoints/background/index.ts` — `requestConfirmation` (:45) posts `category` and resolves `{ approved, remember }`; pending map (:139) and result handler (:149); `handleChatSend` (:185) passes the confirmation through (no settings write — the panel owns settings, AD-6); timeout/disconnect resolve `{ approved:false, remember:false }`.
- `entrypoints/sidepanel/App.tsx` — `pendingConfirm` (:34) gains category + remember state; `respondConfirm` (:370) sends `rememberCategory`, persists the single category key via `saveAutoApprove` and updates local settings; confirm bar (:462) renders the checkbox when a category exists.
- `entrypoints/sidepanel/SettingsForm.tsx` — three auto-approve checkboxes (:164), disabled when the master gate is off.
- Tests: `lib/settings.test.ts`, `lib/tools.test.ts`, `lib/agent-loop.test.ts`, `lib/settings-form.test.tsx` (SSR render for E03-REQ-14); settings literals in `lib/summary.test.ts`; `vitest.config.ts` includes `.tsx` tests.

## Tasks & Acceptance

**Execution:**
- [x] `types.ts` + `lib/settings.ts` — add categories, gate.autoApprove shape/keys/defaults/load/save, and port message fields
- [x] `lib/tools.ts` — per-tool categories, auto-approve gate skip, remember callback, `auto-approved` log outcome
- [x] `lib/agent-loop.ts` — decision-returning confirmation and live settings update; the panel owns persistence
- [x] `entrypoints/background/index.ts` — category in the prompt, remember result, fail-closed decisions
- [x] `entrypoints/sidepanel/App.tsx` + `SettingsForm.tsx` (+ styles if needed) — prompt checkbox, single-key persistence, and three settings toggles
- [x] Tests — settings round-trip/defaults, category skip + log, prompt for non-approved, remember persistence + same-turn skip, blocked URL still refused, gate OFF unchanged
- [x] Run `npm run typecheck`, `npm test`, `npm run lint`, `npm run build`, INV-1 grep

**Acceptance Criteria:**
- E03-REQ-12: WHEN the gate is ON and a mutating tool's category is auto-approved, the background executes without a prompt (unit-tested).
- E03-REQ-13: WHEN the user chooses "Don't ask again" and confirms, the category is persisted and the next same-category action skips the prompt (unit-tested).
- E03-REQ-14: The settings form exposes three independent auto-approve toggles that save and load (unit-tested).
- E03-REQ-15: Auto-approved executions appear in the transcript labeled auto-approved (unit-tested).
- INV-2: Non-approved categories still prompt; INV-4: blocked targets are still refused even when auto-approved (unit-tested).

## Implementation Notes

- A `general-fast` subagent hit its step cap after completing `types.ts`, `lib/settings.ts`, and the `lib/tools.ts` gate; the coordinating session finished `lib/agent-loop.ts`, the background wiring, the panel/Settings UI, styles, and all tests.
- `ActionCategory` literals are `navigation`, `search`, `page-actions`; settings keys are `gate.autoApprove.navigation|search|pageActions` (the last stores the `page-actions` category).
- Confirmation decisions flow as `{ approved, remember }`; the agent loop flips `settings.gate.autoApprove[category]` for the rest of the turn, and the panel persists only that category key with `saveAutoApprove` (AD-6; no full-settings write, so concurrent Settings saves cannot be clobbered).
- Auto-approved executions log `[Action] ... — auto-approved: ...`; gate OFF still logs `done`; remember is honored only with an approval and only when the tool has a category.
- Review patches: persistence ownership moved to the panel (single-key `saveAutoApprove`, AD-6) to avoid a background storage writer and lost updates; added `web_search`/`open_tab` category-isolation tests and the SSR settings-form test; refreshed the arch-spine setting-key convention and the S4 INV-4 trace.
- Verification (coordinating session, 2026-12-10): `npm run typecheck` clean; `npm test` 144/144 passed (9 files, including the new SSR settings-form test); `npm run lint` clean; `npm run build` produced `.output/chrome-mv3`; INV-1 grep clean.

## Plan Change Log

## Review Triage Log

Quick lens (1 pass, `review_loop_iteration: 0`). 7 findings: 3 medium, 3 low, 1 false.

- **Finding 1 — background writes settings, violating AD-6** (`entrypoints/background/index.ts`): verdict **medium**. Real: the new save-on-remember made the background a second settings writer while it already owns Dexie. Route **patch**: removed `saveSettings`/`onAutoApprove` from the background; the panel now persists the category via single-key `saveAutoApprove`.
- **Finding 2 — save-on-remember clobbers concurrent settings saves** (`lib/settings.ts` + background): verdict **medium**. Real: a whole-snapshot write from the turn-start settings could revert a Settings save made mid-stream. Route **patch**: same fix writes only the category key; the panel also updates its local settings state.
- **Finding 3 — no category-isolation tests for `web_search`/`open_tab`** (`lib/tools.test.ts`): verdict **medium**. Real: the story's verification table requires the `web_search` non-approved prompt, and mapping regressions would pass. Route **patch**: added `open_tab` navigation mapping and `web_search`-still-gated-when-navigation-approved tests.
- **Finding 4 — arch-spine setting-key convention stale** (`arch-spine...md` §Consistency): verdict **low**. Real: the authoritative key list lacked the three auto-approve keys (and was already missing `provider.baseUrl` / `budget.maxToolCalls`). Route **patch**: refreshed the row.
- **Finding 5 — `_local/` docs not updated**: verdict **false** at review time. The four `_local/` docs are updated in the completion step before the phase commit; the review runs before that step. Updated for story 3.4 before commit.
- **Finding 6 — S4 trace omits INV-4** (story frontmatter, `tickets.toml`, epic S4 row): verdict **low**. Real metadata gap; the plan and tests cover blocked targets under auto-approve. Route **patch**: added `INV-4` to all three.
- **Finding 7 — build-order table vs handoff next story**: verdict **low**. The table intentionally places S4 before S2 (user asked for auto-approve now); the handoff is rewritten in the completion step to name S4 built and S2 next. Route **patch** (doc update).

## Design Notes

- **Category mapping:** navigation = `navigate`, `open_tab`; search = `web_search`; page actions = future `click`/`type`/`scroll` (toggle ships inert until 3.2). Read-only `get_page`, `list_tabs`, `switch_tab` carry no category and never prompt.
- **Gate check:** auto-approve applies only when `gate.confirmEnabled` is true; if the gate is OFF, existing no-prompt behavior and `done` logging are unchanged. Auto-approved executions log `[Action] tool → target — auto-approved: <result>`; a remember decision updates `options.settings.gate.autoApprove` before the background saves, so later calls in the same turn skip the prompt.
- **Prompt memory:** `action_confirm` carries the category; the panel shows the checkbox only when it is non-null; `action_confirm_result.rememberCategory` is honored only with `approved: true`. The panel persists only that category key via `saveAutoApprove` (settings writes stay in the panel, AD-6) after updating its local settings state; a storage failure surfaces an error and does not undo the approved action. The agent loop keeps the live turn settings in sync so later calls in the same turn skip the prompt.
- **Settings UI:** the three checkboxes sit under the master gate checkbox and are disabled when it is off; the settings form keeps its single Save action.
- **No new dependencies, DB schema, or tool schemas;** category is internal and never sent to the model.

## Verification

**Commands:**
- `npm run typecheck` — expected: no errors
- `npm test` — expected: all Vitest tests pass, including auto-approve coverage
- `npm run lint` — expected: clean
- `npm run build` — expected: `.output/chrome-mv3` produced
- INV-1 grep — expected: no provider-key literals in application code

**Manual checks (recommended; ticket hitl is false):**
- Load unpacked with a real key and the gate ON: enable navigation auto-approve, ask "open a new tab and search for flights" — the tab opens without a prompt, the search still prompts; check "Don't ask again for web search" on that prompt and repeat — the search runs unprompted; both actions show as auto-approved; `chrome://settings` navigation is still refused.
