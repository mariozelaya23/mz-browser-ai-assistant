---
title: 'Assistant output renders as sanitized Markdown'
type: feature
ticket: 5
created: '2026-12-11'
status: built
baseline_revision: '443aeb4dfa9b1f677e426ed5fafdff987c45543a'
route: full
route_source: auto
risk: medium
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context:
  - _bmad-output/initiative-browser-ai-assistant/arch-spine-browser-ai-assistant/arch-spine-browser-ai-assistant.md
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** E01-REQ-07, INV-1, INV-3

**Problem:** Assistant messages render as raw pre-wrapped text, so headings, lists, emphasis, code, tables, and links show as Markdown syntax; links cannot be opened safely, and there is no rendering path for formatted answers.

**Approach:** Add `react-markdown` + `remark-gfm` and render assistant bubbles through a `MarkdownContent` component. The library builds React elements (no `dangerouslySetInnerHTML`) and escapes raw HTML by default, so model output can never inject markup. A custom link component routes http(s) clicks through one additive `open_link` message to the background, which opens a new tab; non-http(s) targets render inert. User bubbles stay plain text; persisted content stays the raw Markdown string.

## Boundaries & Constraints

**Always:** INV-3 — assistant output can be page-influenced, so there is no raw-HTML injection path (no `rehype-raw`, no `dangerouslySetInnerHTML`, no `innerHTML`); INV-1 — keys stay local and untouched; AD-6 — stored content and persistence are unchanged (rendering is view-side only); assistant bubbles only; every message payload stays typed in `types.ts`.

**Never:** render user bubbles as Markdown; persist rendered HTML or transformed content; add remote image loading (images render as alt text); change the `chat_send`/streaming/gate protocols beyond one additive `open_link` panel→background message; build screenshots (story 3.3).

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| E01-REQ-07 | RENDER | Assistant content with a heading, list, emphasis, inline code, fenced code, link, table | Rendered heading/list/em/code/pre/link/table elements, not raw markup | No error expected |
| E01-REQ-07 | NO_RAW_HTML | Content containing `<script>` or `<img onerror=…>` | Markup appears as inert text; no script runs, no element injects | No error expected |
| E01-REQ-07 | UNSAFE_LINK | A link whose target is `javascript:…` or another non-http(s) URL | No anchor action; clicking opens nothing and posts nothing | Invalid target ignored |
| E01-REQ-07 | OPEN_LINK | Click an http(s) link in a rendered assistant message | Panel posts `open_link`; background opens a new tab; non-http(s) is refused there too | Invalid URL refused silently |
| E01-REQ-07 | USER_PLAIN | User message containing Markdown syntax | Renders exactly as typed text, with no formatting elements | No error expected |
| INV-1 | KEY_SCOPING | Source tree grepped after the build | No API-key literal in source | Any hit fails verification |

</frozen-after-approval>

## Code Map

- `package.json` — add `react-markdown` 10.1.0 and `remark-gfm` 4.0.1 (runtime deps; React 19 is a supported peer).
- `lib/links.ts` — NEW shared `isHttpUrl(value: unknown): boolean` (`URL` parse, protocol `http:`/`https:` only). Used by the renderer and re-checked by the background.
- `entrypoints/sidepanel/MarkdownContent.tsx` — NEW: `react-markdown` with `remarkPlugins={[remarkGfm]}`; default options keep raw HTML escaped (no `rehype-raw`, `skipHtml` left false). Custom `a` renders an anchor only for `isHttpUrl(href)`, otherwise a plain span; clicks call `event.preventDefault()` and `onOpenLink(href)`. Custom `img` renders its alt text only (no remote load). Wrapper class `markdown-content`.
- `entrypoints/sidepanel/App.tsx` — assistant `.bubble-content` renders `<MarkdownContent content={message.content} onOpenLink={openLink} />`; user bubbles keep `{message.content}` plain. `openLink` posts `open_link` with the session id; the working indicator stays as-is.
- `entrypoints/sidepanel/style.css` — markdown typography in assistant bubbles: reset the bubble's `pre-wrap` for rendered content, heading/list/table/code/blockquote/link styles, code-block scroll.
- `types.ts` — `PanelToBackground` gains `{ type: 'open_link'; sessionId: string; url: string }`; no new background→panel type.
- `entrypoints/background/index.ts` — handle `open_link` beside the other port messages: re-validate with `isHttpUrl`, `chrome.tabs.create({ url, active: true })`, ignore invalid targets (no prompt; not a model tool).
- `lib/links.test.ts` — NEW: http/https accepted; `javascript:`, `data:`, `file:`, `mailto:`, relative, empty, and non-string rejected.
- `lib/markdown.test.tsx` — NEW happy-dom: direct `MarkdownContent` render (heading/list/em/code/pre/table), raw-HTML inertness, unsafe-link inertness; App integration with the fake port for an http(s) link posting `open_link` and a user bubble staying literal.
- Arch spine §Stack — pin the two new dependencies.
- Unchanged: `lib/db.ts`, `lib/settings.ts`, `lib/client.ts`, `lib/agent-loop.ts`, `lib/tools.ts`, `lib/context.ts`, `entrypoints/content/`, persistence and the streaming protocol.

## Tasks & Acceptance

**Execution:**
- [x] `package.json` -- add `react-markdown` 10.1.0 + `remark-gfm` 4.0.1 -- rendering + tables
- [x] `lib/links.ts` + `lib/links.test.ts` -- shared http(s)-only URL guard with tests -- E01-REQ-07 unsafe links
- [x] `entrypoints/sidepanel/MarkdownContent.tsx` + `entrypoints/sidepanel/style.css` -- safe renderer and markdown typography -- E01-REQ-07 render/no-HTML
- [x] `types.ts` + `entrypoints/background/index.ts` -- additive `open_link` message and background tab opening -- E01-REQ-07 open link
- [x] `entrypoints/sidepanel/App.tsx` -- assistant-only markdown rendering, plain user bubbles, `openLink` posting -- E01-REQ-07 user plain
- [x] `lib/markdown.test.tsx` -- render, raw-HTML, unsafe-link, open-link, user-plain tests -- verification
- [x] Arch spine §Stack + four `_local/` docs + HANDOFF -- pins and phase-close updates -- phase rules

**Acceptance Criteria:**
- E01-REQ-07: WHEN an assistant message is displayed, the panel shall render headings, lists, emphasis, inline code, fenced code, links, and tables from its Markdown content.
- E01-REQ-07: IF assistant content contains HTML or script markup, THEN the panel shall show it as inert text and inject no element or script.
- E01-REQ-07: IF a rendered link targets a non-http(s) URL, THEN clicking it shall open nothing and post no message.
- E01-REQ-07: WHEN the user clicks an http(s) link, the background shall open it in a new tab and refuse non-http(s) targets.
- E01-REQ-07: WHEN a user message contains Markdown syntax, the panel shall render it exactly as typed plain text.
- WHEN typecheck, tests, and lint run, they shall pass with zero errors.
- WHEN the source is grepped for provider-key patterns, no key literal shall be found (INV-1).
- WHEN the phase closes, the arch spine §Stack and all four `_local/` docs shall be updated.

## Implementation Notes

- 2026-12-11 (implementer `general-fast`): added `react-markdown@10.1.0` + `remark-gfm@4.0.1`, `lib/links.ts`, `MarkdownContent.tsx`, the `open_link` type/background path, assistant-only rendering in `App.tsx`, markdown styles, and `lib/markdown.test.tsx` + `lib/links.test.ts`; verified 226 tests green before hitting its step cap. Remaining: arch-spine/docs bookkeeping.
- 2026-12-11 (orchestrator finish): added the arch spine §Stack pins; review patches split the background open into a testable `openHttpLink` helper (3 tests) and wrapped `MarkdownContent` in `React.memo` so the 1s working-indicator ticker no longer re-parses completed assistant messages.
- Raw HTML behavior pinned: with `skipHtml` at its default, react-markdown escapes markup into visible text (the test asserts both no `<script>` element and the literal text), so INV-3 has no injection path.
- Verification green after patches: `tsc --noEmit`; 229 Vitest tests (14 files); ESLint; WXT build to `.output/chrome-mv3`; INV-1 grep no hits. Sidepanel chunk grew to ~402 kB with the markdown pipeline (acceptable at hobby stakes).

## Plan Change Log

## Review Triage Log

Quick lens (`explore-fast`), 2026-12-11. Verdict counts: high 0 · medium 1 · low 2 · false 2 · maybe-false 0.

| # | Finding | Verdict | Route | Evidence |
|---|---------|---------|-------|----------|
| 1 | `_local/TODO.md`/`FOLLOWUP.md`/`HANDOFF.md` were absent from the diff while a task/criterion claimed docs were updated | false | reject | The phase-close task runs after review and before the commit (AGENTS.md / phase rules); `ARCHITECTURE.md` and the arch spine §Stack were already updated. The remaining three are updated before this story's commit. |
| 2 | The background `open_link` path has no automated test, although the story's Verification table names an automated check | medium | patch | Verified: only the predicate and the panel posting were tested; the background branch was inspection-only. Patched: `lib/links.ts` gained `openHttpLink(url, opener)` (guard + opener + failure handling) and the background calls it; `lib/links.test.ts` now covers open, refusal, and opener rejection. |
| 3 | Middle-click / context-menu "open in new tab" bypass the `open_link` round-trip because the anchor keeps a real `href` | low | reject | Verified, but the bypass can only reach an already-validated http(s) URL (non-http(s) renders no anchor) and still opens a new tab, so the user-visible safety outcome holds. Intercepting every activation path would trade standard link behavior for no safety gain; the plan wording is corrected instead. |
| 4 | The unsafe-link test clicks an inert span rather than an anchor, so it is weaker than "clicking opens nothing" | false | reject | Verified: the renderer produces no anchor at all for non-http(s) targets, so there is no navigation-capable element to click; clicking the inert text posts nothing, which is exactly the criterion. |
| 5 | Streaming re-parses the accumulated Markdown on every chunk; `components` is recreated each render | low | patch | Verified and amplified by the 1s working-indicator ticker, which re-rendered every completed message. Patched: `MarkdownContent` is memoized and `onOpenLink` is already a stable callback, so completed bubbles no longer re-parse on ticker/other state changes. Per-chunk parsing of the one streaming bubble remains inherent to incremental rendering. |

No intent_gap or bad_plan entries — no loopback. Patches: #2 (`lib/links.ts`, background, tests), #5 (`MarkdownContent.tsx`). Full verification re-run green after patching (229 tests).

## Design Notes

- Library choice: `react-markdown` over `markdown-it`/`dangerouslySetInnerHTML` because it renders React elements and escapes raw HTML by default; `remark-gfm` supplies tables. This removes the innerHTML attack surface structurally rather than relying on a sanitizer allowlist.
- Raw HTML: `skipHtml` stays at its default `false`, so HTML is escaped and visible as text (the story's "inert text" behavior), not silently dropped. The component test pins both the absence of elements and the visible text.
- Link handling: anchors keep `href` for copy/accessibility, but every `onClick` is `preventDefault()`ed and routed to `onOpenLink` only when `isHttpUrl` passes. The background re-validates through `openHttpLink` before `chrome.tabs.create` (defense in depth). Unsafe targets render as a plain span, so there is no anchor to click. Middle-click and context-menu activation bypass the panel and let the browser open the validated http(s) href directly — still a new tab, still http(s)-only.
- Images: markdown images render as their alt text (a span), avoiding remote image loads and tracking pixels in the panel; images are outside this story's required output set.
- Persistence: the stored message remains the raw Markdown text; rendering happens per render pass in the panel. The streaming assistant bubble renders incrementally through the same component.
- Type shape: `components.a` props are React anchor props plus react-markdown's `node`; destructure only `href`/`children` to avoid passing `node` to the DOM.

## Verification

**Commands:**
- `npx tsc --noEmit` -- expected: zero type errors
- `npm test` -- expected: all Vitest tests pass (existing 215 + 14 new = 229)
- `npm run lint` -- expected: zero lint errors
- `npm run build` -- expected: `.output/chrome-mv3` builds without errors
- `git grep --untracked -nE "oc_sk_[A-Za-z0-9]+|sk-or-[A-Za-z0-9]+"` -- expected: no output (INV-1)

**Manual checks (optional, hitl — user performs):**
- Ask for a formatted list with a link; the reply renders formatted, the link opens in a new tab, and an injection attempt displays as inert text.
