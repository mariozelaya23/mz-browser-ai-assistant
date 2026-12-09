# HANDOFF — Browser AI Assistant

Read this file first in any new conversation, then `_local/TODO.md`.

## Project

Browser AI assistant extension ("VS Code for the browser"): side-panel chat + agent that reads the
active page and acts on the browser. User: Mario Zelaya. Repo:
`C:\Users\Mario Zelaya\Documents\browser-ai-assistant` (git, identity configured globally:
Mario Zelaya / mariozelaya23@gmail.com).

## Ground rules (user-mandated)

- **BMad Method V7 mandatory** for planning and development. Skills in `.agents/skills/`
  (26 skills: core-tools + method, v7.2.1), runtime in `_bmad/`, planning artifacts in
  `_bmad-output/` (config: `_bmad/config.toml`, project_name `browser-ai-assistant`,
  output_folder `{project-root}/_bmad-output`, repo_topology `monorepo`).
- **Small phases**: implement → test → commit (only if clean) → update all four `_local/` docs →
  hand off instructions for the next fresh conversation. A phase may span conversations.
- **No code before Phase 2 planning artifacts are approved.**
- Report everything in `_local/` docs (TODO / ARCHITECTURE / FOLLOWUP / HANDOFF). Mandatory.

## Environment (verified 2026-12-09)

Node v22.13.0 · npm 11.21.3 · git 2.47.1 · uv 0.7.19 · Windows (PowerShell 5.1) · Kilo CLI.

## State after Phase 1 (done, committed 2026-12-09)

- Git repo initialized; first commit contains skills, `_bmad/`, `_local/`, `skills-lock.json`.
- BMad V7 installed via Skills CLI (`npx skills add bmad-code-org/BMAD-METHOD/skills/{core-tools,method} --skill '*' --agent '*' --copy -y`);
  `bmad setup` ran with user-approved defaults; status `current: true`.
- OpenCode API question answered: **usable directly from the extension** — see
  `ARCHITECTURE.md` §Providers (base URLs, `x-opencode-session`, UA, models/usage endpoints).
  OpenRouter is an equal alternative. Keys never enter the repo.
- No application code yet (correct: planning gate not passed).

## BMad module post-install messages (verbatim, for the record)

core-tools:
> The BMad Agent is ready. Ask the BMad Agent for help, a quick tour, module additions, or update checks at any time.
>
> 🌟 100% free. 100% open source. Always. No paywalls. No gated content. Knowledge shared, not sold.
>
> 🤝 TRAINING, CONSULTING & SUPPORT:
>   Team training, consulting at scale & sponsorship: https://bmadcode.com/#contact · contact@bmadcode.com
>   Donate:            https://buymeacoffee.com/bmad
>
> 🌐 CONNECT:
>   Website:           https://bmadcode.com/
>   Blog & newsletter: https://blog.bmadcode.com
>   Discord:           https://discord.gg/gk8jAdXWmj
>   YouTube:           https://www.youtube.com/@BMadCode
>   X:                 https://x.com/BMadCode

method:
> BMad Method is ready — the AI SDLC framework combining Spec-Driven Development at every altitude with compound engineering that learns and evolves with your project, powered by Mary, John, Sofia, Sally, Winston, and Amelia to help you ideate, analyze, plan, design, build, validate, and release. Planning artifacts and tickets live in your configured output folder by default; if you prefer an external tracker (Linear, Jira, GitHub Issues), customize the PO agent or ask the BMad Agent to help configure it.
>
> Next step: run `bmad-project-context` to set up or optimize this repository's `AGENTS.md` (its agent context file).

## Next conversation: Phase 2 — BMad planning

Start a fresh Kilo session in the project folder and paste:

> Read `_local/HANDOFF.md` and `_local/TODO.md` first. Phase 2 — BMad planning, no code.
> Follow the installed BMad V7 skills in `.agents/skills/`:
> 1. Run `bmad-project-context` to create/optimize `AGENTS.md` (deferred from Phase 1).
> 2. Run the BMad planning flow (bmad-agent-po for the initiative and story slicing;
>    bmad-agent-architect for the architecture document) to produce, in `_bmad-output/`:
>    the initiative spec, the architecture document, and the epic/story tickets for the MVP
>    described in `_local/ARCHITECTURE.md` (scope: side-panel chat, page reading, Q&A about the
>    page, navigate/open-tab/web-search/click/type/scroll, OpenCode + OpenRouter providers,
>    confirmation gates). Resolve the open decisions listed in `_local/FOLLOWUP.md` items 1–3
>    with me before finalizing tickets.
> 3. Do NOT scaffold or write application code. Present the artifacts for my approval.
> 4. Update `_local/TODO.md`, `_local/ARCHITECTURE.md`, `_local/FOLLOWUP.md`, `_local/HANDOFF.md`
>    with everything decided; commit when done.

## Pointers

- BMad config: `_bmad/config.toml` · shared scripts: `_bmad/scripts/` · module scripts: `_bmad/method/scripts/`
- Skills: `.agents/skills/bmad*/SKILL.md` (read the SKILL.md of the skill you invoke; follow it)
- Planning output (empty until Phase 2): `_bmad-output/`
- Feasibility verdict and full plan: `_local/ARCHITECTURE.md` + conversation of 2026-12-09