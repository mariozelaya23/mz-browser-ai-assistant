<!-- bmad:context -->
<!-- Verified 2026-12-09 against the Phase 3 scaffold (story 1.1); focused refresh — run bmad-project-context for a full SHA-stamped pass. Managed by bmad-project-context; edits inside this block are replaced on refresh. Keep anything you want preserved outside the markers. -->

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
- Application code: WXT + React + TypeScript extension at the repo root — `entrypoints/` (`background`, `sidepanel`, `content`), `lib/` (`client`, `settings`, `platform`, `db`), and `types.ts` (shared message types).

## Running and verifying

- `npm run dev` — WXT dev server with HMR; builds and loads the unpacked extension into a browser.
- `npm run build` — production build to `.output/<browser>-mv3` (Chromium by default; `npm run build:firefox` for Firefox).
- `npm test` — Vitest unit tests (`vitest run`) over `lib/`.
- `npm run lint` — ESLint (flat config; ignores `_bmad*`, `_local/`, `.agents/`, and build output).
- `npm run typecheck` — `tsc --noEmit`.
- Manual load: `chrome://extensions` → Load unpacked → `.output/chrome-mv3`.

<!-- /bmad:context -->