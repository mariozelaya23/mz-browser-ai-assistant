# TODO — Browser AI Assistant

Operational tracker for this project. **Mandatory:** every phase updates this file, plus
`ARCHITECTURE.md`, `FOLLOWUP.md`, and `HANDOFF.md` before its commit.

## Phase rules (agreed with user, 2026-12-09)

- Work in **small phases**. Each phase: (1) implement, (2) test, (3) commit only if tests pass
  with no errors, (4) report everything in these `_local/` docs, (5) provide instructions to
  start the next fresh conversation.
- A phase may span more than one conversation if context grows; the user will say so.
- **No application code before the BMad planning artifacts (Phase 2) are approved by the user.**
- BMad Method V7 is mandatory for planning and development. Skills live in `.agents/skills/`,
  runtime config in `_bmad/`, planning artifacts in `_bmad-output/`.

## Phases

| # | Phase | Scope | Exit criteria | Status |
|---|-------|-------|---------------|--------|
| 0 | Prerequisites | Node 22+, npm, Git, uv present | All four verified | **done** (node v22.13.0, npm 11.21.3, git 2.47.1, uv 0.7.19) |
| 1 | Bootstrap | git init; BMad V7 skills (core-tools + method) installed; `bmad setup`; `_local/` docs; first commit | Repo initialized, BMad setup `current: true`, docs committed | **done** (2026-12-09) |
| 2 | BMad planning | `bmad-project-context` (AGENTS.md, deferred from Phase 1); initiative spec, architecture doc, epic/story tickets in `_bmad-output/` | User reviews and approves planning artifacts | **pending — next** |
| 3 | Scaffold | WXT + React + TypeScript extension project; deps (dexie); side panel + background + content script entrypoints skeleton | `npm run dev` builds; extension loads unpacked in Chrome | pending (after Phase 2 approval) |
| 4 | MVP stories | Per Phase 2 tickets: agent core + OpenAI-compatible LLM client (OpenCode & OpenRouter presets); side-panel chat UI + settings; page reader; browser actions (navigate/open tab/search/click/type/scroll) + confirmation gate | Each story verified end-to-end per its acceptance criteria | pending |
| 5 | Verify & document | typecheck, tests, lint; manual test checklist; usage docs; Firefox load check | Clean build + checklist passed; docs updated | pending |

## Notes

- Phase 1 also answered the OpenCode API question: **usable directly** (see `ARCHITECTURE.md`
  §Providers). OpenRouter remains an equal alternative, not a fallback.
- Open decisions carried into Phase 2 (see `FOLLOWUP.md`): screenshot tool in/out, search engine
  default (DuckDuckGo proposed), Firefox shim verification.