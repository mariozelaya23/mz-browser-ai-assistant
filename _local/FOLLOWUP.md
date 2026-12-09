# FOLLOWUP — open questions, risks, deferred work

## Open decisions — ALL RESOLVED (Phase 2, 2026-12-09, user-confirmed)

1. **Screenshot tool** — **RESOLVED: included**, as an optional tool offered only when the selected
   model supports vision (story 3.3, E03-REQ-10/11). Decision recorded in the initiative Notes.
2. **Search engine default** for `web_search` — **RESOLVED: DuckDuckGo** (`https://duckduckgo.com/?q=`),
   configurable via `search.engine`; opens the results URL in a tab (story 3.1, E03-REQ-06).
   Decision recorded in the initiative Notes.
3. **`bmad-project-context` (AGENTS.md)** — **RESOLVED: done in Phase 2.** `AGENTS.md` created at
   repo root (managed block, verified against b7f7e9d); user brought no extra rules. Re-run after
   the Phase 3 scaffold to replace the commands TODO with real ones.

## New follow-ups from Phase 2 planning

19. **Vision-support detection** — story 3.3 assumes a per-model vision flag in preset data (no
    runtime probe); confirm at build whether provider model lists expose capability, else keep the
    manual flag. Owner: epic-browser-actions build.
20. **Budget defaults to confirm** — max 10 tool calls/turn, 2 malformed-tool-call retries, page
    budget 6–8k tokens, summary threshold 60–70% (spine Assumptions). All configurable settings;
    sanity-check values during story 2.2. Owner: epic-page-reading build.
21. **Stack version pins** — record exact WXT/React/TS/Dexie versions in the arch spine at the
    first scaffold run (spine deferred-decisions table). Owner: Phase 3 / story 1.1.

## Verify during build phases

4. **OpenCode gateway from extension context:** (a) can `fetch` from the MV3 service worker set a
   custom `User-Agent` and the `x-opencode-session` header (Go requirement)? If UA cannot be
   overridden, Go may still accept session-header-only clients (validated clients vary); fallback
   is pay-as-you-go, which has no session/UA requirement. (b) tool-calling fidelity through the
   gateway's API-translation layer. (c) CORS is bypassed by `<all_urls>` host permission.
5. **IndexedDB availability inside the MV3 service worker** (expected: available); fallback
   `chrome.storage.local` with message trimming.
6. **Firefox side panel:** `sidebarAction.setPanel` shim pointing at the same side-panel HTML;
   fallback chat-in-extension-tab. Verify with a real Firefox build.
7. **Synthetic-event resistance** on common sites; per-site workarounds are post-MVP.

## Risks (accepted / mitigated)

8. **Prompt injection via page content** — mitigations: data/instruction separation in system
   prompt, confirmation gates for mutating actions, action log. Not eliminable; inherent.
9. **API key handling** — keys only in `chrome.storage.local`; never in repo, docs, or logs.
   User shared a Console screenshot containing (truncated) personal API keys on 2026-12-09;
   recommend rotating those keys in Console if the full values were ever exposed elsewhere.
10. **BMad security posture** — Skills CLI scanners rate several BMad skills Med/High/Critical
    because they intentionally run Python scripts via `uv`, read third-party text, and can install
    skills. User mandated BMad V7; treat as trusted open-source tooling (56k★, MIT). Review
    `_bmad/custom/` additions before trusting.
11. **`<all_urls>` install warning** — expected for this class of tool; unpacked local install.
12. **Cost/limits** — OpenCode Go usage bills against the subscription allowance (5h/weekly/
    monthly meters); OpenRouter bills the user's key. Model choice in settings controls spend.
13. **MV3 worker lifecycle** — persist state per message; keep streaming alive during loops.

## Deferred / out of scope for MVP

14. Voice/audio input (explicitly out of scope per user).
15. Per-site memory store ("remember I prefer…") — follow-up epic.
16. Safari packaging.
17. Chrome Web Store publishing.
18. Multi-tab simultaneous reading beyond active-tab focus (list/switch included; deep multi-tab
    synthesis is a later epic).