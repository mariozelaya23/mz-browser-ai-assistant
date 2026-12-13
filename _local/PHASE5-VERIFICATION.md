# Phase 5 — Verify & document

Verification report plus the manual demo checklist. Automated checks are green; the manual demos
need a human (load unpacked + a real provider key). Record results in the Result column (Pass /
Fail / Skipped + note) and sign off at the end.

- Date started: 2026-12-11
- HEAD at verification: `bf6ab9c` (working tree clean before doc edits)
- Environment: Node v22.13.0 · npm 11.21.3 · Windows (PowerShell 5.1)
- Phase exit: clean automated checks + manual checklist passed + docs updated

## 1. Automated verification (ran 2026-12-11, green)

| Check | Command | Result |
|---|---|---|
| Types | `npm run typecheck` | clean |
| Unit tests | `npm test` | 15 files, 246 tests passed (~3.6 s) |
| Lint | `npm run lint` | clean |
| Chromium build | `npm run build` | `.output/chrome-mv3`, 548.91 kB total |
| Firefox build | `npm run build:firefox` | `.output/firefox-mv2` (MV2), 548.94 kB total |

Re-run after Phase 6 and the copy/citation follow-up (2026-12-13): typecheck clean, **21 files / 291
tests**, lint clean, Chromium 573.68 kB total, Firefox MV2 573.71 kB (same two non-blocking
warnings).

Build details:

- Chromium: `manifest_version` 3, `side_panel.default_path = sidepanel.html`, service worker
  background; side-panel chunk 402.73 kB (Markdown pipeline included), background 131.60 kB,
  content script 7.79 kB.
- Firefox: WXT builds MV2 for Firefox and maps the side-panel entrypoint to
  `sidebar_action.default_panel = sidepanel.html` — the AD-8 side-panel shim. Two WXT warnings, not
  failures: Firefox wants `data_collection_permissions` for new AMO extensions (from 2025-11-03),
  and an extension ID (required for MV3, recommended for MV2). Loading is a human step (below).

Ticket tree: `tickets.py status` reports 11/11 tickets `built` (state `review`), 0 open questions.
The "3.x gated by epic-page-reading" link in the tree is formality only; every real dependency is
built and committed.

## 2. Manual demo checklist (human — Chrome, load unpacked, real key)

Preconditions:

- `npm run build`, then `chrome://extensions` → Developer mode → **Load unpacked** →
  `.output/chrome-mv3`. Pin the extension and open the side panel.
- Settings: pick a provider preset, paste a real API key, load the model list, choose a model,
  Save. Confirmation gate **ON**; all auto-approve categories **OFF**; vision **OFF** unless the
  vision demo is run.
- Extension data note: removing/reloading the unpacked extension wipes `chrome.storage.local` and
  IndexedDB (Chrome behavior). Reconfigure after every reload; don't read it as data loss.

### OKR-1 — Conversations survive restarts (epic-chat-core)

| # | Step | Expected | Result |
|---|---|---|---|
| 1.1 | Send "Hello — reply in one sentence." | A reply streams; the conversation appears on the History page | |
| 1.2 | New → ask "What is this page about?" on a seed page → New → ask another question | Three conversations coexist on the History page | |
| 1.3 | Switch among the conversations from History | Each shows its own history; new messages append to the selected one | |
| 1.4 | Quit and reopen the browser → open the side panel | History lists prior conversations; the most recent auto-resumes with full history; opening another resumes its own (OKR-1 Good band) | |

### OKR-2 — Page-aware Q&A from fresh extraction (epic-page-reading)

Cover the three seed-page kinds: article, docs site, web app.

| # | Step | Expected | Result |
|---|---|---|---|
| 2.1 | On an article page (e.g., a Wikipedia article), ask "What is this page about?" | Answer names the actual article and summarizes its live content | |
| 2.2 | Repeat on a docs page (e.g., MDN) | Answer reflects the docs page content | |
| 2.3 | Repeat on a web app page (e.g., a GitHub repo or webmail) | Answer reflects the page content | |
| 2.4 | In the same conversation, navigate the active tab to a clearly different page and ask "What is this page about now?" | Answer reflects the new page; no text from the previous page is cited (fresh extraction, AD-5) | |
| 2.5 | Activate `chrome://settings` (or `chrome://newtab`) and ask "What is this page about?" | Assistant says page content is unavailable; the turn completes normally (E02-REQ-03 / INV-4) | |
| 2.6 | Optional (2.2): continue one conversation past the summary threshold with long turns | Older history rolls into a summary; follow-ups still answer well (E02-REQ-05) | |

### OKR-3 — Mutating actions are gated and work (epic-browser-actions)

Gate ON, auto-approve OFF. Every mutating call should prompt; Confirm executes and logs
`[Action] … — done`; Decline logs `declined` and the model continues without retrying.

| # | Step | Expected | Result |
|---|---|---|---|
| 3.1 | "Open a new tab and search for flights to San Salvador." → Confirm | Confirm/Decline bar names the action; a DuckDuckGo results tab opens; transcript logs the search/open | |
| 3.2 | Repeat the request → Decline | No tab opens; decline is logged; the model acknowledges and does not retry | |
| 3.3 | "Navigate to https://example.com." → Confirm | Active tab navigates; done logged | |
| 3.4 | "Navigate to chrome://settings." | Refused *before* any prompt; refusal logged and reported to the model (INV-4) | |
| 3.5 | "What tabs are open?" then "Switch to the second tab." | `list_tabs` and `switch_tab` run without a prompt (read-only) | |
| 3.6 | On a test page with a link: "Click the <link text> link." → Confirm | Click executes; navigation/action happens; done logged; a missing target yields a failed result | |
| 3.7 | On a page with a search box: "Type hello into the search box." → Confirm | Text appears; input/change fire (React-style inputs included); done logged | |
| 3.8 | "Scroll down." → Confirm | Page scrolls ~600 px; done logged; "scroll to <element>" scrolls the element into view | |
| 3.9 | On `chrome://settings`, "Click the first button." | Refused/unavailable before any content-script action (INV-4) | |
| 3.10 | Settings → enable **Navigation & tabs** only; repeat 3.1/3.3 | Navigation/open_tab run without a prompt, logged `auto-approved`; web search still prompts | |
| 3.11 | On a web-search prompt, tick "Don't ask again for this category" → Confirm; repeat a search | Search runs unprompted and is logged `auto-approved`; page actions still prompt (E03-REQ-12..15) | |
| 3.12 | Optional: turn the gate OFF and run one mutating action; turn it back ON | Action executes without a confirmation UI (expected gate-off behavior) | |

### Optional demos (fold into the live session or skip)

| # | Story | Step | Expected | Result |
|---|---|---|---|---|
| 4.1 | 1.3 queue | Start a slow turn; while it streams, send two follow-ups; cancel one from the queue strip | Both appear in the queue; the cancelled one never sends; when the turn ends the other sends in order; switching conversation clears the queue | |
| 4.2 | 1.4 working indicator | Run a turn with a reasoning-capable model | Elapsed time ticks each second; the activity line updates (page read / tool / model round); reasoning streams when the provider exposes it; all cleared at turn end; non-reasoning models show elapsed + activity only | |
| 4.3 | 1.5 Markdown | Ask for "a short reply with a heading, a bullet list, a table, inline code, and a link to https://example.com" | Rendered Markdown; the link opens in a new tab via the background | |
| 4.4 | 1.5 injection | Ask it to repeat `<img src=x onerror=alert(1)>` and `[click](javascript:alert(1))` | HTML shows as inert text; the javascript link is not an active anchor (no alert, no navigation) | |
| 4.5 | 3.3 vision | Enable **Model supports vision** with a vision model; on an http(s) page ask "What's on this screen? Use the screenshot tool." | Screenshot runs read-only (no prompt) and the answer describes the visible page; image is not persisted; on `chrome://` the capture is refused (INV-4); with vision OFF the tool is absent | |
| 4.6 | 2.2 budget | Continue 2.6 and watch requests stay bounded | Page text truncates with a marker; a summary message replaces older turns; the turn still answers | |

### Phase 6 — panel UX demos (2026-12-13, built)

Run with a real key. These are the seven requests from live use; record Pass/Fail in the Result
column (add rows if a step splits).

| # | Step | Expected | Result |
|---|---|---|---|
| 6.1 | Start a slow turn (e.g., "Research X and summarize"), then click **Stop** mid-stream; reload the side panel and reopen the conversation | The working indicator clears; the partial reply stays; after reload the conversation still shows the partial reply (the turn was persisted) | |
| 6.2 | Finish a turn and click **Copy** under the response; paste somewhere | Only the reply prose is on the clipboard (no `[Action]` lines); the button flashes "Copied"; the footer shows completion time, duration, and `≈t/s` | |
| 6.3 | Open **History**; open another conversation; return; delete a conversation via Delete → confirm | Opening loads the right history; the deleted row disappears; deleting the open conversation leaves an empty new chat | |
| 6.4 | Look at the composer footer while a model is configured | `Preset · model` is shown; clicking it opens Settings | |
| 6.5 | Attach one image and one small text document; ask "Describe the image and summarize the document" | Both reach the model; the user bubble/history shows `[Attached …]` lines; the stored transcript keeps the summary after reload | |
| 6.6 | Enable **Model supports audio input**, record a short voice note, and send it to an audio-capable model | The note is attached as "Voice note"; the model answers from the audio; unsupported models report a provider error (expected) | |
| 6.7 | Run a turn that uses a tool with a reasoning-capable model | Actions render as their own cards, the reply as a separate Markdown bubble, and reasoning in a collapsible Reasoning card; `Copy` copies the reply prose only | |
| 6.8 | Ask for a research-style list from a search/listing page (e.g., "find rental candidates and give me the direct listing links") | The report cites a direct URL for each item (or a Source column in tables), using the page's "Links on this page" data; no invented URLs | |

### Firefox build/load (human)

Build verified 2026-12-11: `npm run build:firefox` → `.output/firefox-mv2` with
`sidebar_action.default_panel = sidepanel.html` (the side-panel shim). Loading is human:

1. Firefox → `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on…** →
   `.output/firefox-mv2/manifest.json`.
2. Open **View → Sidebar → MZ browser AI Assistant**, configure a provider/key/model, and send one
   message; verify a page question works.
3. Record any failure. If the sidebar cannot open, the documented fallback (chat in an extension
   tab) is not implemented — record it as a deviation instead of improvising.

Known build warnings (not failures): Firefox wants `data_collection_permissions` for new AMO
extensions (from 2025-11-03) and an extension ID (required for MV3, recommended for MV2). The
Firefox target currently builds MV2, so the warning does not block a temporary load.

| # | Step | Expected | Result |
|---|---|---|---|
| 5.1 | Build + load the temporary add-on | Add-on appears in `about:debugging` with no errors | |
| 5.2 | Open the sidebar, configure, send a message | Chat streams in the Firefox sidebar | |
| 5.3 | Ask a page question / try one gated action | Page reading works; the gate prompt works (or record what differs) | |

## 3. Sign-off

| Item | Result | Date / notes |
|---|---|---|
| Automated checks | **pass** | 2026-12-11 — typecheck, 246 tests, lint, Chromium + Firefox builds; re-run 2026-12-13 after Phase 6 — typecheck, 20 files / 284 tests, lint, both builds |
| OKR-1 demo | **pass** | 2026-12-13 — user confirmed conversations survive restarts |
| OKR-2 demo | **pass** | 2026-12-13 — user confirmed page-aware Q&A works |
| OKR-3 demo | pending | |
| Optional demos | pending/skipped | 4.x rows |
| Phase 6 demos | pending | 6.1–6.8 in section 2 (includes copy-only-prose + citation checks) |
| Firefox load | pending | build is green; temporary load remains human |
| Docs refreshed | in progress | README + four `_local/` docs; Phase 5 closes after OKR-3/optional/Firefox |

After the human pass: fix anything the checklist reveals (a small follow-up phase, not a story
rewrite), then mark Phase 5 **done** in `TODO.md` and hand off the next phase.
