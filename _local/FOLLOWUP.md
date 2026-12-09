# FOLLOWUP — open questions, risks, deferred work

## Open decisions (resolve in Phase 2 or at first use)

1. **Screenshot tool** — include in MVP as an optional tool (only useful with vision models), or
   skip? Not answered by user yet; proposed default: include, disabled unless the selected model
   supports vision.
2. **Search engine default** for `web_search` — proposed DuckDuckGo (`https://duckduckgo.com/?q=`),
   configurable later. `chrome.search` API is Chrome-only, so URL search is the cross-browser path.
3. **`bmad-project-context` (AGENTS.md)** — deferred from Phase 1 to Phase 2 (repo has no code
   yet; planning is where AGENTS.md gains substance). Must not be dropped.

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