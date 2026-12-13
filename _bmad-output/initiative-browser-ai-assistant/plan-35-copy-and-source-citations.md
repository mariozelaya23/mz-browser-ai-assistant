---
title: 'Copy only the assistant reply at the bottom, and cite source URLs'
type: bugfix
ticket: ''
created: '2026-12-13'
status: built
baseline_revision: '659518a'
route: oneshot
route_source: auto
risk: low
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context:
  [
    'types.ts',
    'lib/page-links.ts',
    'lib/transcript.ts',
    'lib/context.ts',
    'lib/time.ts',
    'lib/tokens.ts',
    'entrypoints/content/index.ts',
    'entrypoints/background/index.ts',
    'entrypoints/sidepanel/App.tsx',
    'entrypoints/sidepanel/AssistantTurn.tsx',
    'entrypoints/sidepanel/style.css',
  ]
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Live use of the Phase 6 build surfaced two gaps. (1) The Copy button sat above the
assistant turn and copied the raw stored content — including every `[Action]` tool-log line — so the
user had to highlight the final report manually to copy just the answer. Kilo Code places copy at the
bottom and shows completion time and output rate. (2) In a real research report (rental listings),
the assistant listed properties without the direct listing URLs, so the user could not open or verify
each candidate. The page reader returned `innerText` only; hrefs never reached the model, and the
prompt did not require citations.

**Approach:** Move copy to a footer under the finished turn, copy only the final reply/report block
(never action cards or earlier progress narration), and show completion time, duration, and an
approximate tokens/sec rate computed with the shared ≈4 chars/token estimate. For citations: extract a bounded, deduped list of
http(s) links from the page and include it inside the `<page_data>` block ("Links on this page"), and
add a system-prompt rule requiring each reported fact/list item to carry its source URL (a Source
column in tables), never inventing one. Display-only turn stats and reasoning stay out of port history
and persistence.

**Success signal:** Copy writes only the final report; the footer shows time/duration/≈t/s; page blocks carry
a sanitized link list; prompt tests pin the citation rule; all checks and both builds green; live
citation demo remains human.

</frozen-after-approval>

## Implementation Notes

- 2026-12-13: `AssistantTurn` copies the **last** text segment (the report; normal one-block answers
  are unchanged) and renders a `.assistant-footer` (Copy + `HH:MM · duration · ≈N t/s`). `TurnMeta` is attached by the panel at
  `stream_end`/`stream_cancelled` from the turn start time; `formatClockTime`/`formatDuration` live in
  `lib/time.ts`. Display-only fields (`reasoning`, `turnMeta`) are stripped from the `chat_send`
  history by `toHistory` and never persisted.
- 2026-12-13: `PageExtraction.links` (`PageLink[]`) is filled by the content script via
  `lib/page-links.ts` (`collectPageLinks`: visible-text anchors, http(s) only, deduped, capped at 80,
  text capped at 120 chars). `wrapPageData` adds a sanitized "Links on this page (text — URL)" section,
  bounded at 60 links / 6,000 chars, outside the `pageTokens` text budget. `isPageExtraction` accepts
  an optional array. `get_page` shares the wrapper, so tool reads cite too.
- 2026-12-13: `SYSTEM_PROMPT` requires per-item source URLs (Source column for tables) and says the
  page link list provides direct URLs; never invent a URL. The link list is data like page text.
- Tests: copy test now asserts prose-only and footer position/stats; new link-extractor suite
  (happy-dom) and wrapper/prompt citation tests; 21 files / 291 tests.
- No new dependencies.

## Plan Change Log

## Review Triage Log

- **Links are extracted from all anchors, not only visible ones** — accepted: `innerText` itself
  represents what the user sees, while anchors add hrefs; hidden nav items are bounded, deduped, and
  capped, and the model treats the list as data. A visibility filter can be added if live pages show
  noisy lists.
- **Copy excludes interim narration** — yes: the user asked for JUST the report, so the last text
  segment is copied; progress narration and tool logs stay out. A normal turn has one text segment,
  so it still copies the whole answer. If a turn's main answer ever precedes a final one-liner after
  a tool call, the one-liner would be copied; revisit if that pattern appears live.
- **t/s is approximate** — accepted and labeled `≈`, using the same estimator as the budget layer;
  exact provider usage is not exposed through the SSE stream.
- **6,000-char link cap** — accepted: keeps the request bounded; direct links are what matters, and
  60 entries cover a results page's unique item URLs after dedupe.

## Verification

**Commands:**
- `npx tsc --noEmit` — expected: clean
- `npm test` — expected: 21 files / 291 tests green
- `npm run lint` — expected: clean
- `npm run build` — expected: Chromium MV3 build to `.output/chrome-mv3` (573.68 kB total)
- `npm run build:firefox` — expected: Firefox MV2 build to `.output/firefox-mv2` (573.71 kB; the
  usual two non-blocking warnings)

**Manual (human, real key):** ask for a research-style list (e.g., rental candidates) and confirm the
reply includes each item's direct URL (or a Source column); copy the reply and paste it — it must not
contain `[Action]` lines; confirm the footer time/duration/≈t/s.
