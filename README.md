# MZ browser AI Assistant

A side-panel AI assistant for your browser — a small step toward "VS Code for the browser." It reads the page you are on, answers questions about it, and can act on the browser (navigate, open tabs, search the web, switch tabs) behind a confirmation gate you control.

Built with TypeScript, [WXT](https://wxt.dev/), React, and Manifest V3 for Chrome and other Chromium browsers.

## Features

- **Chat with your chosen provider** — OpenCode Go, OpenRouter, or any OpenAI-compatible endpoint with a custom base URL.
- **Page-aware answers** — the active tab's visible text is extracted per turn, wrapped as data, and truncated to a token budget.
- **Browser actions** — `navigate`, `open_tab`, `web_search`, `list_tabs`, and `switch_tab`.
- **Page interaction** — `click`, `type`, and `scroll` act on the active page through its visible text, labels, and placeholders.
- **Vision-gated screenshots** — enable "Model supports vision" in Settings and the assistant can capture the visible tab to see the page; non-vision models never get the tool.
- **Confirmation gate (default ON)** — mutating actions ask before running; declines are logged and the conversation continues.
- **Auto-approve by category** — opt in to skip prompts for navigation & tabs, web search, or page actions, either in Settings or with "Don't ask again" on a confirmation prompt.
- **Persistent conversations with history** — conversations and messages are stored locally in IndexedDB (Dexie), resume after a restart, and appear on a History page where you can open or delete them.
- **Stop and copy** — stop an in-flight turn (the partial reply is kept) and copy a finished response's final report (tool logs and progress narration excluded), with completion time, duration, and approximate output rate.
- **Long-conversation budgets** — configurable page-text truncation, rolling summaries, and a per-turn tool-call cap.
- **Rich assistant output** — sanitized Markdown rendering (headings, lists, code, tables, links); actions, reasoning, and replies render as separate cards. Links open in a new tab.
- **Live progress** — elapsed time, current activity, and streamed reasoning while a turn runs.
- **Queued messages** — keep typing while a turn streams; queued messages send in order when it ends.
- **Source-cited answers** — page reads include a bounded list of the page's links, and the assistant is prompted to cite a direct URL for each reported item (a Source column in tables) instead of leaving you to hunt for it.
- **Attachments** — attach up to 4 images and 5 text documents to a message; the stored transcript keeps a short attachment summary.
- **Voice notes** — record a voice note (up to 60 s) for models with audio input; toggle the capability in Settings.
- **Active model chip** — the composer footer shows the provider and model; click it to open Settings.

## Requirements

- Node.js 20+ and npm
- A Chromium-based browser (Chrome, Edge, Brave, …) — primary target; Firefox is a secondary target
- An API key for one of the supported providers

## Install and load the extension

```bash
npm install
npm run build
```

Then open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select `.output/chrome-mv3`.

### Firefox (secondary)

```bash
npm run build:firefox
```

Then open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on…**, and select `.output/firefox-mv2/manifest.json`. The side panel appears as a sidebar: **View → Sidebar → MZ browser AI Assistant**. WXT builds Firefox as MV2 and maps the panel to a sidebar action; the build prints two Firefox warnings (extension ID and data-collection permissions) that do not block a temporary load.

For development with hot reload:

```bash
npm run dev
```

WXT opens a browser with the extension loaded; the side panel is available from the toolbar (pin the extension) or `chrome://extensions`.

## Configure

1. Open the side panel and click **Settings**.
2. Pick a provider preset (OpenCode Go, OpenCode Pay-as-you-go, OpenRouter, or Custom).
3. Paste your API key, load the model list, choose a model, and save. Enable **Model supports vision** if the model accepts images (this offers the screenshot tool) and **Model supports audio input** if you want to send voice notes.
4. Ask a question — for example, "What is this page about?" or "Open a new tab and search for flights to San Salvador." Use **Image**/**File** in the composer to attach context, **Voice** to record a note, and **Stop** to cancel a turn.

API keys are stored only in `chrome.storage.local` on your machine. Nothing is sent anywhere except the provider you configure.

## Safety

- The confirmation gate is ON by default. Mutating actions require your approval unless you explicitly auto-approve their category.
- Browser-internal pages (`chrome://`, `edge://`, the Web Store, …) and non-http(s) targets are refused before any prompt or action.
- Every action is written to the conversation transcript with its outcome (`done`, `declined`, `refused`, `failed`, or `auto-approved`).
- Page text, tab metadata, and attached documents are wrapped as data and never treated as instructions by the system prompt. Prompt injection is mitigated, not eliminated — keep the gate on for sensitive work.
- Attachments are sent to your provider for the turn only; the stored transcript keeps a short text summary, and voice notes are one-shot (never persisted).
- The extension requests `<all_urls>` because it must read the active page and act on tabs. It does not collect telemetry.

## Development

```bash
npm run dev        # WXT dev server with HMR
npm run build      # production build to .output/chrome-mv3
npm run build:firefox  # Firefox MV2 build to .output/firefox-mv2
npm run typecheck  # tsc --noEmit
npm test           # Vitest unit tests
npm run lint       # ESLint
```

Planning and design notes live in `_local/` and `_bmad-output/`; the working architecture overview is `_local/ARCHITECTURE.md`.

## License

MIT — see [LICENSE](LICENSE).
