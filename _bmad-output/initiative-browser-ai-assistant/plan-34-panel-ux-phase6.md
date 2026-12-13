---
title: 'Phase 6 — Panel UX: stop, copy, history, model chip, attachments, voice, segmented turns'
type: feature
ticket: ''
created: '2026-12-13'
status: built
baseline_revision: '659518a'
route: oneshot
route_source: auto
risk: medium
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context:
  [
    'types.ts',
    'lib/attachments.ts',
    'lib/audio.ts',
    'lib/transcript.ts',
    'lib/time.ts',
    'lib/clipboard.ts',
    'lib/context.ts',
    'lib/client.ts',
    'lib/db.ts',
    'lib/settings.ts',
    'entrypoints/background/index.ts',
    'entrypoints/sidepanel/App.tsx',
    'entrypoints/sidepanel/AssistantTurn.tsx',
    'entrypoints/sidepanel/HistoryView.tsx',
    'entrypoints/sidepanel/SettingsForm.tsx',
    'entrypoints/sidepanel/style.css',
    'wxt.config.ts',
  ]
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** After living with the Phase 3/4 MVP, the user asked for seven UX gaps versus Kilo Code:
(1) no way to stop an in-flight agent turn; (2) no copy button on assistant responses; (3) the
conversation switcher is a select instead of a history page with delete; (4) the composer does not
show which model is active; (5) no way to attach images or documents; (6) no voice input; and
(7) assistant output is one blob instead of separate action / reasoning / reply squares.

**Approach:** Close all seven with the existing architecture: additive panel↔background messages
(`chat_cancel`, `conversation_delete`), loop-internal attachments built into the model user message,
a new history view that owns delete via the background (AD-6), a model chip in the composer, and a
transcript parser that turns persisted `[Action]` lines into action cards while reasoning gets its
own ephemeral card. Voice notes are recorded with MediaRecorder, transcoded to mono 16-bit WAV (the
documented OpenAI `input_audio` shape), and gated by a new manual `provider.audioInput` flag, mirroring
`provider.vision`.

**Success signal:** typecheck/tests/lint/builds green; stop persists the partial turn and preserves
the transcript; attachments reach the model while the stored transcript keeps a text summary;
history delete removes a conversation and its messages; all seven behaviors have component or unit
coverage. Remaining hitl: live provider-key demos of attachments/voice.

</frozen-after-approval>

## Implementation Notes

- 2026-12-13 — Stop: `chat_cancel` aborts the turn's AbortController. The background accumulates
  streamed text and, on an explicit stop, persists the user turn plus the partial reply (or
  `[Stopped before a reply was received.]`); the agent loop refuses to start another model round or
  execute further tool calls once aborted. The panel keeps the partial bubbles and offers Stop next
  to Send while streaming.
- 2026-12-13 — Copy: `AssistantTurn` has a per-turn Copy button with a 1.5 s "Copied" state;
  `lib/clipboard.ts` prefers `navigator.clipboard` and falls back to `execCommand`. `clipboardWrite`
  added to the manifest. **Follow-up (plan-35):** the button moved to a footer under the turn and now
  copies only the reply prose (action lines excluded), alongside completion time, duration, and an
  approximate tokens/sec rate.
- 2026-12-13 — History: the header select is gone. `HistoryView` lists conversations (title + local
  date, active marker) with open, New, Back, and inline-confirm delete. Delete goes through
  `conversation_delete`; `deleteConversation` removes the conversation and its messages in one Dexie
  transaction. History and New are disabled while a turn streams; deleting the open conversation
  resets the panel.
- 2026-12-13 — Model chip: the composer footer shows `Preset · model` (or "No model selected"),
  clickable into Settings. Provider labels are shared from `PROVIDER_PRESET_LABELS`.
- 2026-12-13 — Image/document attachments: image picker (PNG/JPEG/WebP/GIF, max 4, 4 MB each) and
  text-document picker (max 5, 200 KB each, text-like extensions). Images ride as `image_url` parts;
  documents are wrapped in labeled `<document_data>` blocks (sanitized, capped at 60k chars each /
  120k total) appended to the user message. Persistence stores a text summary (`composeUserText`:
  typed text plus `[Attached …]` lines) so history stays meaningful; payloads stay loop-internal.
- 2026-12-13 — Voice: mic button records up to 60 s (MediaRecorder), transcodes to mono 16-bit PCM
  WAV via Web Audio (`lib/audio.ts`), and sends one OpenAI `input_audio` part. Gated by the new
  `provider.audioInput` settings checkbox ("Model supports audio input (enables voice notes)");
  falls back to the recorder's container when decoding fails. Send is blocked while recording or
  transcoding.
- 2026-12-13 — Segmented turns: `lib/transcript.ts` splits assistant content into `[Action]` cards and
  reply text; `AssistantTurn` renders actions as their own squares, reply segments as Markdown
  bubbles, and the finished turn's reasoning as a collapsible card (display-only, never persisted).
  Streaming still renders one plain-text bubble, so Markdown parsing stays at turn end.
- 2026-12-13 — Assistant messages may carry an ephemeral `reasoning` field; it is never sent to the
  provider or stored. `ChatMessage` also gained `imageUrls` and `audio` wire-only fields.
- 2026-12-13 — No new dependencies. Plan doc only; the seven requests arrived together and are one
  coherent panel-lane phase.

## Plan Change Log

## Review Triage Log

- **Action cards are parsed from assistant text, not structured events** — accepted: the existing
  loop already writes stable `[Action] tool → target — outcome` lines and persistence is raw text
  (AD-6); parsing keeps old conversations rendering as cards with no schema migration. A structured
  action event can replace it later if tool output ever embeds newlines.
- **Attachments are not persisted, only summarized** — accepted: AD-6 stores `{role, content}`;
  tokens for a 60k-char document on every later turn would be unbounded. The summary line keeps the
  transcript understandable, and the document context is one-shot by design.
- **Voice format support depends on the provider/model** — accepted and surfaced in Settings/README:
  the app transcodes to WAV, but `input_audio` support is the gateway's; unsupported models return a
  provider error. The flag is manual because model lists do not expose audio modality reliably.
- **Stop persists a partial turn** — deliberate extension of "persist only successful turns": an
  explicit user stop is not a failure, and losing the typed message would be worse. Disconnects and
  provider errors still persist nothing.

## Verification

**Commands:**
- `npx tsc --noEmit` — expected: clean
- `npm test` — expected: 20 files / 284 tests green
- `npm run lint` — expected: clean
- `npm run build` — expected: Chromium MV3 build to `.output/chrome-mv3` (570.95 kB total)
- `npm run build:firefox` — expected: Firefox MV2 build to `.output/firefox-mv2` (570.98 kB; the
  usual two non-blocking Firefox warnings: extension ID and `data_collection_permissions`)

**Manual (human, real key):** stop mid-stream and reload (partial reply survives); copy a response;
open History, delete a conversation, revisit; check the model chip; attach an image + document and
ask about them; record a voice note with an audio-input model; verify action/reasoning/reply cards.
