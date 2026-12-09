# HANDOFF — Browser AI Assistant

Read this file first in any new conversation, then `_local/TODO.md`.

## Project

Browser AI assistant extension ("VS Code for the browser"): side-panel chat + agent that reads the
active page and acts on the browser. User: Mario Zelaya. Repo:
`C:\Users\Mario Zelaya\Documents\browser-ai-assistant` (git, identity configured globally:
Mario Zelaya / mariozelaya23@gmail.com).

## Ground rules (user-mandated)

- **BMad Method V7 mandatory** for planning and development. Skills in `.agents/skills/`
  (26 skills: core-tools + method, v7.2.1), runtime in `_bmad/`, planning artifacts and the
  ticket tree in `_bmad-output/` (config: `_bmad/config.toml`, project_name
  `browser-ai-assistant`, output_folder `{project-root}/_bmad-output`, repo_topology
  `monorepo`; active initiative set in `_bmad/custom/config.user.toml` — gitignored local state).
- **Small phases**: implement → test → commit (only if clean) → update all four `_local/` docs →
  hand off instructions for the next fresh conversation. A phase may span conversations.
- **No application code before the Phase 2 planning artifacts are approved by the user.**
  (Artifacts produced 2026-12-09; approval is the next conversation's first act.)
- Report everything in `_local/` docs (TODO / ARCHITECTURE / FOLLOWUP / HANDOFF). Mandatory.
- **Never commit API keys or secrets**; provider keys exist only in `chrome.storage.local`.
- `AGENTS.md` at repo root carries the managed agent-instructions block
  (`bmad-project-context`); refresh it after the scaffold lands real commands.

## Environment (verified 2026-12-09)

Node v22.13.0 · npm 11.21.3 · git 2.47.1 · uv 0.7.19 · Windows (PowerShell 5.1) · Kilo CLI.

## State after Phase 2 (planning complete, committed 2026-12-09)

Phase 1 (commit `b7f7e9d`): git init; BMad V7 installed; `bmad setup`; `_local/` docs.
Phase 2 (this phase): **all planning artifacts produced and validated; pending user approval.**

- `AGENTS.md` — managed block created via `bmad-project-context` (greenfield; commands are TODOs
  until the scaffold exists; user brought no extra rules).
- `_bmad-output/initiative-browser-ai-assistant/initiative-browser-ai-assistant.md` — initiative
  spec: CAP-1..3, INV-1..4, OKR-1..3 (demo-measured), boundaries, dated decisions.
- `_bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md`
  — authoritative architecture (arch-spine, status final): AD-1..AD-8, consistency conventions,
  contract index, capability map, deferred decisions, assumptions.
- `tickets/` — 3 epics in build order (`epic-chat-core` → `epic-page-reading` →
  `epic-browser-actions`), **7 refined stories**. `tickets.py status`: all clean, 0 open
  questions, first ready entry **1.1** "First streamed conversation from the side panel"
  (hitl: user loads unpacked extension + supplies a real provider key). Story 1.1 folds in the
  WXT scaffold; there is no separate scaffold story.
- Open decisions resolved with the user (2026-12-09): screenshot **included, vision-gated**;
  **DuckDuckGo** default for web_search; AGENTS.md **done**. See `FOLLOWUP.md` (new items 19–21
  are build-time confirmations, not blockers).
- Validation: `tickets.py status`/`trace` clean on all epics; `spec_lint.py` zero findings on
  initiative + 3 epics + 7 stories.
- No application code (correct until approval).

## Next conversation: approval → Phase 3 (story 1.1)

First: present the artifacts for approval (or the user reviews `_bmad-output/` directly).
If changes are requested, apply them through the owning BMad agent (Sofia for tickets,
Winston for the spine) and re-run `tickets.py` + `spec_lint.py` checks before re-presenting.

When approved, paste:

> Read `_local/HANDOFF.md` and `_local/TODO.md` first. I approve the Phase 2 planning artifacts —
> Phase 2 is closed. Phase 3: build story 1.1 "First streamed conversation from the side panel"
> (`_bmad-output/initiative-browser-ai-assistant/tickets/epic-chat-core/tickets/story-first-streamed-conversation.md`)
> using the `bmad-build` skill (`.agents/skills/bmad-build/SKILL.md`): WXT + React + TypeScript
> scaffold with side-panel, background, and content-script entrypoints; provider settings
> (OpenCode / OpenRouter / Custom presets) stored in `chrome.storage.local`; OpenAI-compatible
> streaming client in the background; chat UI that streams replies. Do NOT build page reading
> (story 2.1), Dexie persistence (story 1.2), or browser actions (epic 3) yet. Load-unpacked and
> real-key steps are human (hitl). Follow phase rules: implement → test → commit only if clean →
> update all four `_local/` docs → handoff instructions. Record pinned stack versions in the arch
> spine (FOLLOWUP item 21) and refresh AGENTS.md commands (item: AGENTS.md refresh).

## Pointers

- BMad config: `_bmad/config.toml` · shared scripts: `_bmad/scripts/` · module scripts: `_bmad/method/scripts/`
- Skills: `.agents/skills/bmad*/SKILL.md` (read the SKILL.md of the skill you invoke; follow it)
- Planning output: `_bmad-output/initiative-browser-ai-assistant/` (initiative spec, arch spine,
  `tickets/` with 3 epic folders and 7 stories)
- Ops docs: `_local/TODO.md`, `_local/ARCHITECTURE.md`, `_local/FOLLOWUP.md`, this file
- Agent instructions: `AGENTS.md` (managed block — refresh via `bmad-project-context`)
- Feasibility verdict and provider details: `_local/ARCHITECTURE.md` + arch spine