<!-- bmad:context -->
<!-- Verified 2026-12-09 against b7f7e9d. Managed by bmad-project-context; edits inside this block are replaced on refresh. Keep anything you want preserved outside the markers. -->

## browser-ai-assistant

Browser AI assistant extension ("VS Code for the browser"): a side-panel chat whose agent reads the active page and acts on the browser behind confirmation gates. TypeScript, WXT, React, Manifest V3. Planning artifacts and tickets live in `_bmad-output/`; operational state lives in `_local/`.

## Policy

- Read `_local/HANDOFF.md`, then `_local/TODO.md`, before planning or building work — they carry phase state, gates, and rules.
- Never commit API keys or secrets; provider keys exist only in `chrome.storage.local` at runtime.
- Commit a phase only after its checks pass clean, and update all four `_local/` docs before that commit.
- Plan and develop through the BMad Method V7 skills in `.agents/skills/`; tickets live only in the `_bmad-output/` tree.

## Where things are

- Ticket tree (spec store): `_bmad-output/`; BMad runtime and config: `_bmad/`.
- Ops docs: `_local/TODO.md`, `_local/ARCHITECTURE.md`, `_local/FOLLOWUP.md`, `_local/HANDOFF.md`.
- Application code: none yet; the WXT scaffold lands in Phase 3 per `_local/TODO.md`.

## Running and verifying

- TODO (Phase 3 scaffold): dev, test, and lint commands arrive with the WXT + Vitest project; verify them on the first `bmad-project-context` refresh after code exists.

<!-- /bmad:context -->