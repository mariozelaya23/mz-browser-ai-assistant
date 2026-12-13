import { useCallback, useEffect, useRef, useState } from 'react';
import {
  MAX_AUDIO_BASE64_CHARS,
  MAX_AUDIO_BYTES,
  MAX_AUDIO_SECONDS,
  MAX_DOCUMENT_BYTES,
  MAX_DOCUMENTS,
  MAX_IMAGE_BYTES,
  MAX_IMAGES,
  audioFormatForMime,
  composeUserText,
  hasAttachments,
  isSupportedDocumentName,
  isSupportedImageDataUrl,
} from '@/lib/attachments';
import { transcodeRecordingToWav } from '@/lib/audio';
import {
  loadSettings,
  saveAutoApprove,
  saveSettings,
  validateSettings,
} from '@/lib/settings';
import { estimateTokens } from '@/lib/tokens';
import type {
  ActionCategory,
  AppSettings,
  BackgroundToPanel,
  ChatMessage,
  ConversationSummary,
  ProviderError,
  ProviderSettings,
  TurnAttachments,
  TurnMeta,
} from '@/types';
import {
  ACTION_CATEGORY_LABELS,
  PROVIDER_PRESET_LABELS,
  STOPPED_REPLY_NOTE,
} from '@/types';
import AssistantTurn from './AssistantTurn';
import HistoryView from './HistoryView';
import SettingsForm from './SettingsForm';

type View = 'chat' | 'settings' | 'history';

/**
 * Drops a failed turn's bubbles — a partial assistant reply if deltas streamed,
 * then the turn's user message (the last bubble, with or without a streamed
 * partial above it) — so the transcript matches what actually persisted.
 */
function dropFailedTurn(prev: ChatMessage[]): ChatMessage[] {
  let next = prev;
  const last = next[next.length - 1];
  if (last?.role === 'assistant') {
    next = next.slice(0, -1);
  }
  const afterPartial = next[next.length - 1];
  if (afterPartial?.role === 'user') {
    next = next.slice(0, -1);
  }
  return next;
}

/**
 * The port history carries only roles and content: display-only fields
 * (`reasoning`, `turnMeta`) stay in panel state and never travel to the
 * background or the provider (2026-12-13 follow-up).
 */
function toHistory(messages: ChatMessage[]): ChatMessage[] {
  return messages.map((message) => ({ role: message.role, content: message.content }));
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error ?? new Error('the file could not be read'));
    reader.readAsDataURL(file);
  });
}

function readBlobAsBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : '');
    };
    reader.onerror = () => reject(reader.error ?? new Error('the recording could not be read'));
    reader.readAsDataURL(blob);
  });
}

export default function App() {
  const [view, setView] = useState<View>('chat');
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [streaming, setStreaming] = useState(false);
  // True after Stop was pressed until the background acknowledges (Phase 6).
  const [stopping, setStopping] = useState(false);
  // Composer attachments (Phase 6): validated locally, sent with the turn,
  // cleared after send. The stored transcript keeps only the text summary.
  const [attachments, setAttachments] = useState<TurnAttachments>({});
  const [recording, setRecording] = useState(false);
  // True while the stopped recording is being transcoded to WAV (Phase 6);
  // sending stays blocked so the voice note cannot miss its turn.
  const [processingAudio, setProcessingAudio] = useState(false);
  // Transient working-indicator state (story 1.4, E01-REQ-06): elapsed time,
  // current activity, and streamed reasoning. Display-only and ephemeral — it
  // is cleared per turn and never reaches the transcript or persistence.
  const [activity, setActivity] = useState<string | null>(null);
  const [reasoning, setReasoning] = useState('');
  // Mirrors `reasoning` for callbacks that finish the turn (see stream_end):
  // the finished turn keeps its reasoning in an ephemeral display card.
  const reasoningRef = useRef('');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  // Transient send queue (E01-REQ-05): messages sent while a turn streams
  // park here and dispatch in order when the turn ends. Never persisted.
  const [queue, setQueue] = useState<string[]>([]);
  const [error, setError] = useState<ProviderError | null>(null);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loadingConversation, setLoadingConversation] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [models, setModels] = useState<string[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelsError, setModelsError] = useState<string | null>(null);
  // Pending confirmation prompt from the background (AD-4/E03-REQ-01).
  const [pendingConfirm, setPendingConfirm] = useState<{
    confirmId: string;
    tool: string;
    target: string;
    category: ActionCategory | null;
  } | null>(null);
  // "Don't ask again for this category" on the current prompt (story 3.4).
  const [rememberCategory, setRememberCategory] = useState(false);

  // Stable uuid per side-panel session (OpenCode Go `x-opencode-session`).
  const sessionIdRef = useRef<string>(crypto.randomUUID());
  const portRef = useRef<chrome.runtime.Port | null>(null);
  const disconnectHandlerRef = useRef<(() => void) | null>(null);
  const streamingRef = useRef(false);
  const lastSentRef = useRef<string>('');
  // True while the in-flight turn was dispatched from the queue (E01-REQ-05):
  // a failed queued turn must not clobber the composer draft with the last
  // directly sent message.
  const queuedTurnRef = useRef(false);
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const activeIdRef = useRef<string | null>(null);
  const messagesRef = useRef<ChatMessage[]>([]);
  const connectPortRef = useRef<(() => chrome.runtime.Port) | null>(null);
  // Auto-resume the most recent conversation only from the mount-time list
  // response; an explicit "New" disarms it so a late list response cannot
  // re-bind the user to the conversation they just left.
  const autoResumeRef = useRef(true);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const documentInputRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recorderStreamRef = useRef<MediaStream | null>(null);
  const recordingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recordingChunksRef = useRef<Blob[]>([]);
  // Wall-clock start of the in-flight turn, for the footer's duration and t/s
  // metadata (2026-12-13 follow-up). Display-only.
  const turnStartedAtRef = useRef<number | null>(null);

  useEffect(() => {
    void loadSettings().then(setSettings);
  }, []);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ block: 'end' });
  }, [messages]);

  useEffect(() => {
    streamingRef.current = streaming;
  }, [streaming]);

  // Elapsed-time ticker for the working indicator (E01-REQ-06): starts when a
  // turn begins, counts whole seconds, and resets when the turn ends. Activity
  // and reasoning are cleared here too, so every new turn starts clean.
  useEffect(() => {
    if (!streaming) {
      reasoningRef.current = '';
      setElapsedSeconds(0);
      setActivity(null);
      setReasoning('');
      return;
    }
    const startedAt = Date.now();
    setElapsedSeconds(0);
    setActivity(null);
    setReasoning('');
    const timer = setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [streaming]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  // Stop an in-flight recording when the panel unmounts (Phase 6).
  useEffect(() => {
    return () => {
      if (recordingTimerRef.current) {
        clearTimeout(recordingTimerRef.current);
      }
      const recorder = recorderRef.current;
      if (recorder) {
        recorder.onstop = null;
        try {
          recorder.stop();
        } catch {
          // Recorder already stopped.
        }
      }
      recorderStreamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  // Ask the background for the conversation list; the panel never opens Dexie
  // itself (AD-2/AD-6) — listing and loading go through the typed port only.
  const refreshConversations = useCallback(() => {
    const port = portRef.current ?? connectPortRef.current?.();
    if (!port) {
      return;
    }
    try {
      port.postMessage({ type: 'conversations_list', sessionId: sessionIdRef.current });
    } catch {
      // Dead port: the next interaction reconnects; the switcher stays stale.
    }
  }, []);

  // Drop back to an empty transcript; the background creates the conversation
  // on the first successful turn of this new one.
  const resetToNewConversation = useCallback(() => {
    activeIdRef.current = null;
    setActiveId(null);
    setMessages([]);
    // E01-REQ-05 SWITCH_CLEARS: a fresh conversation starts with no queue.
    setQueue([]);
    setAttachments({});
    setStopping(false);
    setError(null);
    autoResumeRef.current = false;
    setLoadingConversation(false);
  }, []);

  // Bind to a conversation and pull its stored history from the background.
  // Sending stays blocked until the load resolves so a turn can never be
  // persisted against a half-loaded transcript.
  const requestLoad = useCallback((conversationId: string) => {
    activeIdRef.current = conversationId;
    setActiveId(conversationId);
    setMessages([]);
    // E01-REQ-05 SWITCH_CLEARS: a queued message belongs to the conversation
    // the user left — drop the queue with the transcript. Attachments are
    // turn-scoped and clear too (Phase 6).
    setQueue([]);
    setAttachments({});
    setStopping(false);
    setError(null);
    setLoadingConversation(true);
    const port = portRef.current ?? connectPortRef.current?.();
    if (!port) {
      setLoadingConversation(false);
      return;
    }
    try {
      port.postMessage({
        type: 'conversation_load',
        sessionId: sessionIdRef.current,
        conversationId,
      });
    } catch {
      setLoadingConversation(false);
      setError({
        step: 'connect',
        message: 'Could not reach the assistant. Check the extension and try again.',
      });
    }
  }, []);

  // Opens one http(s) link clicked in rendered assistant Markdown (story 1.5,
  // E01-REQ-07): one additive panel→background message; the background
  // re-validates and opens the new tab. A dead port just swallows the click.
  const openLink = useCallback((url: string) => {
    const port = portRef.current ?? connectPortRef.current?.();
    if (!port) {
      return;
    }
    try {
      port.postMessage({ type: 'open_link', sessionId: sessionIdRef.current, url });
    } catch {
      // Dead port: the click does nothing; the next interaction reconnects.
    }
  }, []);

  const handleMessage = useCallback(
    (incoming: BackgroundToPanel) => {
      if (incoming.sessionId !== sessionIdRef.current) {
        return;
      }
      // Display-only turn stats (2026-12-13 follow-up): completion time,
      // duration, and an approximate output rate. The rate uses the same
      // ≈4 chars/token estimate as the budget layer, and a 500 ms floor keeps a
      // fast test/local turn from reporting an absurd number.
      const metaFor = (
        content: string,
        completedAt: Date,
        durationMs: number,
      ): TurnMeta => {
        const seconds = Math.max(durationMs, 500) / 1000;
        return {
          completedAt: completedAt.toISOString(),
          durationMs,
          tokensPerSecond: content.trim().length > 0
            ? Math.max(1, Math.round(estimateTokens(content) / seconds))
            : 0,
        };
      };
      // Keeps the finished turn's reasoning in its own display card (Phase 6)
      // and attaches the footer stats. Reasoning is never persisted.
      const attachFinishedTurn = () => {
        const finished = reasoningRef.current.trim();
        reasoningRef.current = '';
        const completedAt = new Date();
        const startedAt = turnStartedAtRef.current;
        turnStartedAtRef.current = null;
        const durationMs =
          startedAt === null ? 0 : Math.max(0, completedAt.getTime() - startedAt);
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (last?.role !== 'assistant') {
            return prev;
          }
          return [
            ...prev.slice(0, -1),
            {
              ...last,
              turnMeta: metaFor(last.content, completedAt, durationMs),
              ...(finished ? { reasoning: finished } : {}),
            },
          ];
        });
      };
      // Stop may arrive before any token: show the same note the background
      // stored, so the live transcript matches the persisted turn.
      const attachCancelledTurn = () => {
        const finished = reasoningRef.current.trim();
        reasoningRef.current = '';
        const completedAt = new Date();
        const startedAt = turnStartedAtRef.current;
        turnStartedAtRef.current = null;
        const durationMs =
          startedAt === null ? 0 : Math.max(0, completedAt.getTime() - startedAt);
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (last?.role === 'assistant') {
            return [
              ...prev.slice(0, -1),
              {
                ...last,
                turnMeta: metaFor(last.content, completedAt, durationMs),
                ...(finished ? { reasoning: finished } : {}),
              },
            ];
          }
          return [
            ...prev,
            {
              role: 'assistant',
              content: STOPPED_REPLY_NOTE,
              turnMeta: metaFor(STOPPED_REPLY_NOTE, completedAt, durationMs),
              ...(finished ? { reasoning: finished } : {}),
            },
          ];
        });
      };
      switch (incoming.type) {
        case 'stream_chunk': {
          setMessages((prev) => {
            const last = prev[prev.length - 1];
            if (last?.role === 'assistant') {
              return [
                ...prev.slice(0, -1),
                { role: 'assistant', content: last.content + incoming.delta },
              ];
            }
            return [...prev, { role: 'assistant', content: incoming.delta }];
          });
          break;
        }
        case 'stream_activity': {
          // Working-indicator activity line (E01-REQ-06): display-only.
          setActivity(incoming.activity);
          break;
        }
        case 'stream_reasoning': {
          // Display-only reasoning (E01-REQ-06): capped so a long reasoning turn
          // cannot grow panel memory without bound; never persisted. The ref is
          // the source for the finished-turn card, so a burst of reasoning +
          // stream_end in one tick cannot lose it.
          const next = (reasoningRef.current + incoming.delta).slice(-8000);
          reasoningRef.current = next;
          setReasoning(next);
          break;
        }
        case 'stream_end': {
          queuedTurnRef.current = false;
          attachFinishedTurn();
          setStreaming(false);
          setStopping(false);
          setPendingConfirm(null);
          // Re-request the list so `updatedAt` ordering stays fresh after a turn.
          refreshConversations();
          break;
        }
        case 'stream_cancelled': {
          // Stop button (Phase 6): the partial reply stays in the transcript
          // (the background persisted it); only the working state clears.
          queuedTurnRef.current = false;
          attachCancelledTurn();
          setStreaming(false);
          setStopping(false);
          setPendingConfirm(null);
          refreshConversations();
          break;
        }
        case 'stream_error': {
          const wasQueued = queuedTurnRef.current;
          queuedTurnRef.current = false;
          turnStartedAtRef.current = null;
          setStreaming(false);
          setStopping(false);
          setPendingConfirm(null);
          setError(incoming.error);
          // Drop the failed turn (E01-REQ-03) and keep its draft in the input —
          // unless the turn was a queued dispatch (E01-REQ-05): then the draft
          // typed during the turn stays in the composer.
          setMessages(dropFailedTurn);
          if (!wasQueued) {
            setDraft(lastSentRef.current);
          }
          break;
        }
        case 'stream_ping': {
          // Keepalive round-trip (2026-12-11): answer immediately so the
          // background worker sees a port event and survives quiet turn gaps.
          try {
            portRef.current?.postMessage({
              type: 'keepalive',
              sessionId: sessionIdRef.current,
            });
          } catch {
            // Dead port: the disconnect handler reports the loss.
          }
          break;
        }
        case 'action_confirm': {
          setPendingConfirm({
            confirmId: incoming.confirmId,
            tool: incoming.tool,
            target: incoming.target,
            category: incoming.category,
          });
          setRememberCategory(false);
          break;
        }
        case 'models_result': {
          setModels(incoming.models);
          setModelsLoading(false);
          setModelsError(null);
          break;
        }
        case 'models_error': {
          setModelsLoading(false);
          setModelsError(incoming.error.message);
          break;
        }
        case 'conversations_result': {
          setConversations(incoming.conversations);
          // Auto-resume the most recent conversation only from a clean mount-time
          // state; never clobber a transcript the user is already looking at, and
          // never re-bind after an explicit "New".
          const mostRecent = incoming.conversations[0];
          if (
            autoResumeRef.current &&
            !activeIdRef.current &&
            messagesRef.current.length === 0 &&
            mostRecent
          ) {
            requestLoad(mostRecent.id);
          }
          break;
        }
        case 'conversations_error': {
          // Store failures surface as a banner; the chat itself stays usable.
          setLoadingConversation(false);
          setError(incoming.error);
          break;
        }
        case 'conversation_created': {
          // Bind subsequent sends to the conversation the background just made.
          // The ref updates immediately so a fast next send cannot start a
          // duplicate conversation before React's effect runs.
          activeIdRef.current = incoming.conversationId;
          setActiveId(incoming.conversationId);
          break;
        }
        case 'conversation_loaded': {
          // Stale-load guard: apply only when this is still the active id.
          if (incoming.conversationId !== activeIdRef.current) {
            break;
          }
          setLoadingConversation(false);
          setMessages(
            incoming.messages.map((stored) => ({ role: stored.role, content: stored.content })),
          );
          break;
        }
        case 'conversation_deleted': {
          // History delete (Phase 6): if the open conversation was removed,
          // reset the transcript; the list refresh drops the deleted row.
          if (incoming.conversationId === activeIdRef.current) {
            resetToNewConversation();
          }
          refreshConversations();
          break;
        }
      }
    },
    [refreshConversations, requestLoad, resetToNewConversation],
  );

  // (Re)connect the background port. MV3 workers sleep, so a dropped port is
  // normal: null it out and let the next send reconnect instead of sticking.
  const connectPort = useCallback((): chrome.runtime.Port => {
    const stale = portRef.current;
    if (stale) {
      try {
        stale.onMessage.removeListener(handleMessage);
        if (disconnectHandlerRef.current) {
          stale.onDisconnect.removeListener(disconnectHandlerRef.current);
        }
        stale.disconnect();
      } catch {
        // Already disconnected.
      }
      portRef.current = null;
      disconnectHandlerRef.current = null;
    }
    const port = chrome.runtime.connect({ name: 'chat' });
    portRef.current = port;
    port.onMessage.addListener(handleMessage);
    const onDisconnect = () => {
      if (portRef.current !== port) {
        return; // intentional teardown, not a real drop
      }
      portRef.current = null;
      disconnectHandlerRef.current = null;
      const wasStreaming = streamingRef.current;
      const wasQueued = queuedTurnRef.current;
      queuedTurnRef.current = false;
      turnStartedAtRef.current = null;
      setStreaming(false);
      setStopping(false);
      // An idle worker sleep is routine in MV3; only surface an error when a
      // stream was actually in flight and its reply was lost.
      if (wasStreaming) {
        setError({
          step: 'connect',
          message: 'Connection to the assistant was lost. Check your provider settings and try again.',
        });
        // The turn died with the worker: restore the sent draft and drop the
        // half-streamed bubbles, mirroring the provider-error path — unless the
        // turn was a queued dispatch (E01-REQ-05); then the composer draft
        // typed during the turn stays put.
        if (!wasQueued) {
          setDraft(lastSentRef.current);
        }
        setMessages(dropFailedTurn);
      }
    };
    disconnectHandlerRef.current = onDisconnect;
    port.onDisconnect.addListener(onDisconnect);
    return port;
  }, [handleMessage]);

  useEffect(() => {
    connectPortRef.current = connectPort;
  }, [connectPort]);

  useEffect(() => {
    connectPort();
    return () => {
      const port = portRef.current;
      portRef.current = null;
      disconnectHandlerRef.current = null;
      if (port) {
        try {
          port.onMessage.removeListener(handleMessage);
          port.disconnect();
        } catch {
          // Already disconnected.
        }
      }
    };
  }, [connectPort, handleMessage]);

  // List prior conversations on open so the panel can resume one after a
  // restart (E01-REQ-04).
  useEffect(() => {
    refreshConversations();
  }, [refreshConversations]);

  const send = useCallback(() => {
    const text = draft.trim();
    const hasFiles = hasAttachments(attachments);
    // A recording in progress is not attached until it stops; sending now
    // would drop it into whatever turn comes next.
    if ((!text && !hasFiles) || loadingConversation || recording || processingAudio) {
      return;
    }
    if (streaming) {
      // E01-REQ-05 QUEUE_SEND: a turn is in flight — park the trimmed message
      // in the transient queue; the dispatch effect sends it when the turn
      // ends. Attachments are disabled while streaming (Phase 6).
      if (!text) {
        return;
      }
      setQueue((prev) => [...prev, text]);
      setDraft('');
      return;
    }
    setError(null);
    queuedTurnRef.current = false;
    lastSentRef.current = draft;
    // The transcript shows the typed text plus one line per attachment; the
    // background persists the same summary and sends the payloads to the model.
    setMessages((prev) => [
      ...prev,
      { role: 'user', content: composeUserText(text, attachments) },
    ]);
    setDraft('');
    const sentAttachments = hasFiles ? attachments : undefined;
    setAttachments({});
    turnStartedAtRef.current = Date.now();
    setStreaming(true);
    const port = portRef.current ?? connectPort();
    try {
      port.postMessage({
        type: 'chat_send',
        sessionId: sessionIdRef.current,
        history: toHistory(messages),
        text,
        conversationId: activeIdRef.current,
        attachments: sentAttachments,
      });
    } catch {
      // Dead port: surface the failure, roll back the optimistic bubble, and
      // keep the draft + attachments so the turn can be retried once.
      turnStartedAtRef.current = null;
      setStreaming(false);
      setMessages((prev) => prev.slice(0, -1));
      setDraft(lastSentRef.current);
      setAttachments(sentAttachments ?? {});
      setError({
        step: 'connect',
        message: 'Could not reach the assistant. Check the extension and try again.',
      });
    }
  }, [
    attachments,
    draft,
    messages,
    streaming,
    loadingConversation,
    recording,
    processingAudio,
    connectPort,
  ]);

  // Stop button (Phase 6): asks the background to abort the provider call. The
  // background persists the partial reply and answers `stream_cancelled`.
  const stopTurn = useCallback(() => {
    if (!streamingRef.current || stopping) {
      return;
    }
    setStopping(true);
    try {
      const port = portRef.current ?? connectPort();
      port.postMessage({ type: 'chat_cancel', sessionId: sessionIdRef.current });
    } catch {
      turnStartedAtRef.current = null;
      setStopping(false);
      setStreaming(false);
      setError({
        step: 'connect',
        message: 'Could not reach the assistant. Check the extension and try again.',
      });
    }
  }, [connectPort, stopping]);

  // E01-REQ-05 ORDERED_DISPATCH: when a turn ends with messages still queued
  // (and no conversation load in flight), the oldest dispatches as its own
  // `chat_send` turn. The history snapshot already includes the completed
  // prior turn, so ordering is correct without extra plumbing; after each
  // stream_end/stream_error/disconnect reset the effect re-fires, so a failed
  // queued turn surfaces its error and the queue keeps going. The head is
  // removed before posting: a dead-port failure is never re-queued.
  const dispatchNextQueued = useCallback(() => {
    const text = queue[0];
    if (text === undefined) {
      return;
    }
    const history = toHistory(messagesRef.current);
    setQueue((prev) => prev.slice(1));
    queuedTurnRef.current = true;
    setMessages((prev) => [...prev, { role: 'user', content: text }]);
    turnStartedAtRef.current = Date.now();
    setStreaming(true);
    try {
      const port = portRef.current ?? connectPort();
      port.postMessage({
        type: 'chat_send',
        sessionId: sessionIdRef.current,
        history,
        text,
        conversationId: activeIdRef.current,
      });
    } catch {
      // Dead port or invalidated context: surface the failure, roll back the
      // optimistic bubble so the transcript matches what was actually sent, and
      // let the effect continue with the rest of the queue.
      turnStartedAtRef.current = null;
      setStreaming(false);
      setMessages((prev) => prev.slice(0, -1));
      setError({
        step: 'connect',
        message: 'Could not reach the assistant. Check the extension and try again.',
      });
    }
  }, [queue, connectPort]);

  useEffect(() => {
    if (streaming || loadingConversation || queue.length === 0) {
      return;
    }
    dispatchNextQueued();
  }, [streaming, loadingConversation, queue, dispatchNextQueued]);

  // E01-REQ-05 CANCEL: items are plain strings, so cancel removes by index —
  // duplicate texts stay distinct rows.
  const cancelQueued = useCallback((index: number) => {
    setQueue((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const startNewConversation = useCallback(() => {
    resetToNewConversation();
  }, [resetToNewConversation]);

  const openSettings = useCallback(() => {
    setView('settings');
    setSettingsError(null);
  }, []);

  const openHistory = useCallback(() => {
    refreshConversations();
    setView('history');
  }, [refreshConversations]);

  const handleSaveSettings = useCallback(async (next: AppSettings) => {
    const problem = validateSettings(next);
    if (problem) {
      setSettingsError(problem);
      return;
    }
    await saveSettings(next);
    setSettings(next);
    setSettingsError(null);
    setView('chat');
  }, []);

  const handleLoadModels = useCallback(
    (provider: ProviderSettings) => {
      setModelsLoading(true);
      setModelsError(null);
      const port = portRef.current ?? connectPort();
      try {
        port.postMessage({ type: 'list_models', sessionId: sessionIdRef.current, provider });
      } catch {
        setModelsLoading(false);
        setModelsError('Could not reach the assistant. Check the extension and try again.');
      }
    },
    [connectPort],
  );

  // Answer the background's confirmation prompt (AD-4): the background gates
  // execution; the panel only records the user's choice.
  const respondConfirm = useCallback(
    (approved: boolean) => {
      const request = pendingConfirm;
      if (!request) {
        return;
      }
      setPendingConfirm(null);
      const category = request.category;
      if (approved && rememberCategory && category) {
        // The panel owns settings writes (AD-6); save only this category key so
        // a concurrent Settings save is never clobbered (E03-REQ-13).
        setSettings((prev) =>
          prev
            ? {
                ...prev,
                gate: {
                  ...prev.gate,
                  autoApprove: { ...prev.gate.autoApprove, [category]: true },
                },
              }
            : prev,
        );
        void saveAutoApprove(category).catch(() => {
          setError({
            step: 'settings',
            message: 'Could not save the auto-approve choice. Try again in Settings.',
          });
        });
      }
      const port = portRef.current ?? connectPort();
      try {
        port.postMessage({
          type: 'action_confirm_result',
          sessionId: sessionIdRef.current,
          confirmId: request.confirmId,
          approved,
          rememberCategory: approved && rememberCategory ? request.category : null,
        });
      } catch {
        setError({
          step: 'connect',
          message: 'Could not reach the assistant. Check the extension and try again.',
        });
      }
    },
    [pendingConfirm, rememberCategory, connectPort],
  );

  // Delete one conversation from the history page (Phase 6). The background
  // owns IndexedDB; `conversation_deleted` refreshes the list and resets the
  // transcript when the active conversation is the one removed.
  const deleteConversationById = useCallback(
    (conversationId: string) => {
      const port = portRef.current ?? connectPort();
      try {
        port.postMessage({
          type: 'conversation_delete',
          sessionId: sessionIdRef.current,
          conversationId,
        });
      } catch {
        setError({
          step: 'connect',
          message: 'Could not reach the assistant. Check the extension and try again.',
        });
      }
    },
    [connectPort],
  );

  const pickImages = useCallback(() => {
    imageInputRef.current?.click();
  }, []);

  const pickDocuments = useCallback(() => {
    documentInputRef.current?.click();
  }, []);

  const addImages = useCallback(async (files: FileList | null) => {
    if (!files || files.length === 0) {
      return;
    }
    const current = attachments.images?.length ?? 0;
    const room = MAX_IMAGES - current;
    if (room <= 0) {
      setError({
        step: 'input',
        message: `You can attach up to ${MAX_IMAGES} images per message.`,
      });
      return;
    }
    const additions: string[] = [];
    for (const file of Array.from(files)) {
      if (!/^image\/(png|jpe?g|webp|gif)$/i.test(file.type)) {
        setError({
          step: 'input',
          message: `${file.name} is not a PNG, JPEG, WebP, or GIF image.`,
        });
        continue;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        setError({
          step: 'input',
          message: `${file.name} is larger than ${Math.round(MAX_IMAGE_BYTES / (1024 * 1024))} MB.`,
        });
        continue;
      }
      try {
        const url = await readFileAsDataUrl(file);
        if (isSupportedImageDataUrl(url)) {
          additions.push(url);
        }
      } catch {
        setError({ step: 'input', message: `Could not read ${file.name}.` });
      }
    }
    if (additions.length === 0) {
      return;
    }
    if (additions.length > room) {
      setError({
        step: 'input',
        message: `You can attach up to ${MAX_IMAGES} images per message.`,
      });
    }
    const limited = additions.slice(0, room);
    setAttachments((prev) => ({
      ...prev,
      images: [...(prev.images ?? []), ...limited],
    }));
  }, [attachments.images]);

  const addDocuments = useCallback(async (files: FileList | null) => {
    if (!files || files.length === 0) {
      return;
    }
    const current = attachments.documents?.length ?? 0;
    const room = MAX_DOCUMENTS - current;
    if (room <= 0) {
      setError({
        step: 'input',
        message: `You can attach up to ${MAX_DOCUMENTS} documents per message.`,
      });
      return;
    }
    const additions: Array<{ name: string; content: string }> = [];
    for (const file of Array.from(files)) {
      if (!isSupportedDocumentName(file.name)) {
        setError({
          step: 'input',
          message: `${file.name} is not a supported text document.`,
        });
        continue;
      }
      if (file.size > MAX_DOCUMENT_BYTES) {
        setError({
          step: 'input',
          message: `${file.name} is larger than ${Math.round(MAX_DOCUMENT_BYTES / 1024)} KB.`,
        });
        continue;
      }
      try {
        additions.push({ name: file.name, content: await file.text() });
      } catch {
        setError({ step: 'input', message: `Could not read ${file.name}.` });
      }
    }
    if (additions.length === 0) {
      return;
    }
    if (additions.length > room) {
      setError({
        step: 'input',
        message: `You can attach up to ${MAX_DOCUMENTS} documents per message.`,
      });
    }
    const limited = additions.slice(0, room);
    setAttachments((prev) => ({
      ...prev,
      documents: [...(prev.documents ?? []), ...limited],
    }));
  }, [attachments.documents]);

  const removeImage = useCallback((index: number) => {
    setAttachments((prev) => ({
      ...prev,
      images: (prev.images ?? []).filter((_, at) => at !== index),
    }));
  }, []);

  const removeDocument = useCallback((index: number) => {
    setAttachments((prev) => ({
      ...prev,
      documents: (prev.documents ?? []).filter((_, at) => at !== index),
    }));
  }, []);

  const removeAudio = useCallback(() => {
    setAttachments((prev) => {
      const next = { ...prev };
      delete next.audio;
      return next;
    });
  }, []);

  // Voice note (Phase 6): one recording per turn, gated by the manual
  // "supports audio input" setting. MediaRecorder output (usually WebM/Opus)
  // is sent as an OpenAI `input_audio` part.
  const toggleRecording = useCallback(async () => {
    if (recording) {
      recorderRef.current?.stop();
      return;
    }
    if (!settings?.provider.audioInput) {
      setError({
        step: 'input',
        message:
          'Enable "Model supports audio input (enables voice notes)" in Settings before recording.',
      });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      recorderStreamRef.current = stream;
      recordingChunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          recordingChunksRef.current.push(event.data);
        }
      };
      recorder.onstop = () => {
        if (recordingTimerRef.current) {
          clearTimeout(recordingTimerRef.current);
          recordingTimerRef.current = null;
        }
        stream.getTracks().forEach((track) => track.stop());
        recorderRef.current = null;
        recorderStreamRef.current = null;
        setRecording(false);
        const blob = new Blob(recordingChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        recordingChunksRef.current = [];
        if (blob.size === 0) {
          return;
        }
        if (blob.size > MAX_AUDIO_BYTES) {
          setError({
            step: 'input',
            message: `The voice note is larger than ${Math.round(MAX_AUDIO_BYTES / (1024 * 1024))} MB.`,
          });
          return;
        }
        setProcessingAudio(true);
        // Prefer a mono WAV transcode: `input_audio` documents WAV/MP3, while
        // Chrome records WebM/Opus. Fall back to the original container when
        // the browser cannot decode it.
        void (async () => {
          try {
            const wav = await transcodeRecordingToWav(blob);
            if (wav) {
              if (wav.data.length > MAX_AUDIO_BASE64_CHARS) {
                setError({
                  step: 'input',
                  message: 'The voice note is too long to attach. Record a shorter one.',
                });
                return;
              }
              setAttachments((prev) => ({ ...prev, audio: wav }));
              return;
            }
            const format = audioFormatForMime(blob.type);
            if (!format) {
              setError({
                step: 'input',
                message: 'This browser recorded an audio format that cannot be sent.',
              });
              return;
            }
            try {
              const data = await readBlobAsBase64(blob);
              if (data) {
                setAttachments((prev) => ({ ...prev, audio: { data, format } }));
              }
            } catch {
              setError({ step: 'input', message: 'Could not read the recording.' });
            }
          } finally {
            setProcessingAudio(false);
          }
        })();
      };
      recorder.start();
      setRecording(true);
      recordingTimerRef.current = setTimeout(
        () => recorderRef.current?.stop(),
        MAX_AUDIO_SECONDS * 1000,
      );
    } catch {
      setError({
        step: 'input',
        message:
          'Could not access the microphone. Allow microphone access for the extension and try again.',
      });
    }
  }, [recording, settings]);

  if (view === 'settings' && settings) {
    return (
      <SettingsForm
        initial={settings}
        error={settingsError}
        models={models}
        modelsLoading={modelsLoading}
        modelsError={modelsError}
        onLoadModels={handleLoadModels}
        onSave={handleSaveSettings}
        onCancel={() => setView('chat')}
      />
    );
  }

  if (view === 'history') {
    return (
      <HistoryView
        conversations={conversations}
        activeId={activeId}
        error={error}
        onOpen={(conversationId) => {
          requestLoad(conversationId);
          setView('chat');
        }}
        onDelete={deleteConversationById}
        onDismissError={() => setError(null)}
        onBack={() => setView('chat')}
        onNew={() => {
          startNewConversation();
          setView('chat');
        }}
      />
    );
  }

  const modelLabel = settings
    ? `${PROVIDER_PRESET_LABELS[settings.provider.preset]} · ${
        settings.provider.model || 'No model selected'
      }`
    : 'Loading settings…';
  const activeTitle =
    conversations.find((conversation) => conversation.id === activeId)?.title ??
    'New conversation';
  const attachmentTotal =
    (attachments.images?.length ?? 0) +
    (attachments.documents?.length ?? 0) +
    (attachments.audio ? 1 : 0);
  const sendDisabled = recording || processingAudio
    ? true
    : loadingConversation
      ? true
      : streaming
        ? draft.trim() === ''
        : draft.trim() === '' && !hasAttachments(attachments);

  return (
    <div className="app">
      <header className="app-header">
        <span className="app-title">MZ browser AI Assistant</span>
        <div className="header-actions">
          <button className="ghost" type="button" disabled={streaming} onClick={openHistory}>
            History
          </button>
          <button className="ghost" type="button" onClick={openSettings}>
            Settings
          </button>
        </div>
      </header>

      <div className="conversation-bar">
        <button
          className="ghost"
          type="button"
          disabled={streaming}
          onClick={startNewConversation}
        >
          New
        </button>
        <span className="conversation-title" title={activeTitle}>
          {activeTitle}
        </span>
      </div>

      {error && (
        <div className="error-banner" role="alert">
          <strong>{`Step: ${error.step}`}</strong>
          <span>{error.message}</span>
          <button
            className="ghost"
            type="button"
            aria-label="Dismiss error"
            onClick={() => setError(null)}
          >
            ✕
          </button>
        </div>
      )}

      {pendingConfirm && (
        <div className="confirm-bar" role="alertdialog" aria-label="Confirm browser action">
          <div className="confirm-text">
            <strong>Confirm action</strong>
            <span>
              {pendingConfirm.tool} → {pendingConfirm.target}
            </span>
            {pendingConfirm.category && (
              <label className="confirm-remember">
                <input
                  type="checkbox"
                  checked={rememberCategory}
                  onChange={(event) => setRememberCategory(event.target.checked)}
                />
                Don't ask again for {ACTION_CATEGORY_LABELS[pendingConfirm.category]}
              </label>
            )}
          </div>
          <div className="confirm-actions">
            <button type="button" onClick={() => respondConfirm(true)}>
              Confirm
            </button>
            <button className="ghost" type="button" onClick={() => respondConfirm(false)}>
              Decline
            </button>
          </div>
        </div>
      )}

      <main className="message-list">
        {messages.length === 0 && (
          <div className="empty-state">
            {loadingConversation
              ? 'Loading conversation…'
              : 'Send a message to start the conversation.'}
          </div>
        )}
        {messages.map((message, index) =>
          message.role === 'assistant' ? (
            <AssistantTurn
              key={index}
              content={message.content}
              streaming={streaming && index === messages.length - 1}
              reasoning={message.reasoning}
              meta={message.turnMeta}
              onOpenLink={openLink}
            />
          ) : (
            <div key={index} className="bubble user">
              <div className="bubble-role">You</div>
              <div className="bubble-content">{message.content}</div>
            </div>
          ),
        )}
        {streaming && (
          <div className="working-area">
            <div className="working-indicator">
              <div className="working-row">
                <span className="working-spinner" aria-hidden="true" />
                <span className="working-elapsed">{`${elapsedSeconds}s`}</span>
                {activity && (
                  <span className="working-activity" role="status" aria-live="polite">
                    {activity}
                  </span>
                )}
              </div>
            </div>
            {reasoning && (
              <div className="reasoning-card working-reasoning">
                <div className="working-reasoning-label">Reasoning</div>
                <pre>{reasoning}</pre>
              </div>
            )}
          </div>
        )}
        <div ref={listEndRef} />
      </main>

      {queue.length > 0 && (
        <div className="queue-strip" role="list" aria-label="Queued messages">
          <span className="queue-strip-header">{`Queued (${queue.length})`}</span>
          {queue.map((text, index) => (
            <div className="queue-item" role="listitem" key={index}>
              <span className="queue-text">{text}</span>
              <button
                className="ghost"
                type="button"
                aria-label={`Cancel queued message ${index + 1}`}
                onClick={() => cancelQueued(index)}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      <footer className="composer-footer">
        {attachmentTotal > 0 && (
          <div className="attachment-strip" role="list" aria-label="Attachments">
            {(attachments.images ?? []).map((_, index) => (
              <span className="attachment-chip" role="listitem" key={`image-${index}`}>
                <span className="attachment-name">{`Image ${index + 1}`}</span>
                <button
                  className="ghost"
                  type="button"
                  aria-label={`Remove image ${index + 1}`}
                  onClick={() => removeImage(index)}
                >
                  ✕
                </button>
              </span>
            ))}
            {(attachments.documents ?? []).map((document, index) => (
              <span className="attachment-chip" role="listitem" key={`document-${index}`}>
                <span className="attachment-name">{document.name}</span>
                <button
                  className="ghost"
                  type="button"
                  aria-label={`Remove document ${document.name}`}
                  onClick={() => removeDocument(index)}
                >
                  ✕
                </button>
              </span>
            ))}
            {attachments.audio && (
              <span className="attachment-chip" role="listitem">
                <span className="attachment-name">Voice note</span>
                <button
                  className="ghost"
                  type="button"
                  aria-label="Remove voice note"
                  onClick={removeAudio}
                >
                  ✕
                </button>
              </span>
            )}
          </div>
        )}
        <div className="composer">
          <textarea
            value={draft}
            placeholder="Ask something…"
            rows={2}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                send();
              }
            }}
          />
          <div className="composer-side">
            <div className="composer-tools">
              <button
                className="ghost composer-tool"
                type="button"
                title={`Attach an image (max ${MAX_IMAGES}, ${
                  MAX_IMAGE_BYTES / (1024 * 1024)
                } MB each)`}
                disabled={streaming || loadingConversation}
                onClick={pickImages}
              >
                Image
              </button>
              <button
                className="ghost composer-tool"
                type="button"
                title={`Attach a text document (max ${MAX_DOCUMENTS}, ${
                  MAX_DOCUMENT_BYTES / 1024
                } KB each)`}
                disabled={streaming || loadingConversation}
                onClick={pickDocuments}
              >
                File
              </button>
              <button
                className={`ghost composer-tool${recording ? ' recording' : ''}`}
                type="button"
                title={
                  settings?.provider.audioInput
                    ? 'Record a voice note'
                    : 'Enable audio input in Settings first'
                }
                disabled={streaming || loadingConversation || processingAudio}
                onClick={() => void toggleRecording()}
              >
                {recording ? 'Stop rec' : 'Voice'}
              </button>
            </div>
            <div className="composer-send">
              <button type="button" disabled={sendDisabled} onClick={send}>
                Send
              </button>
              {streaming && (
                <button className="stop-button" type="button" disabled={stopping} onClick={stopTurn}>
                  {stopping ? 'Stopping…' : 'Stop'}
                </button>
              )}
            </div>
          </div>
        </div>
        <div className="composer-meta">
          <button
            className="model-chip"
            type="button"
            title="Open settings"
            onClick={openSettings}
          >
            {modelLabel}
          </button>
          {(recording || processingAudio) && (
            <span className="recording-indicator">
              {processingAudio ? 'Processing voice note…' : 'Recording…'}
            </span>
          )}
        </div>
        <input
          ref={imageInputRef}
          className="hidden-file-input"
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          multiple
          aria-label="Choose images"
          onChange={(event) => {
            void addImages(event.target.files);
            event.target.value = '';
          }}
        />
        <input
          ref={documentInputRef}
          className="hidden-file-input"
          type="file"
          accept=".txt,.md,.markdown,.json,.csv,.tsv,.log,.html,.htm,.xml,.css,.js,.jsx,.ts,.tsx,.yaml,.yml,.toml,.ini,.conf,.sh,.ps1,.py,.rb,.java,.c,.h,.cpp,.hpp,.cs,.go,.rs,.sql"
          multiple
          aria-label="Choose documents"
          onChange={(event) => {
            void addDocuments(event.target.files);
            event.target.value = '';
          }}
        />
      </footer>
    </div>
  );
}
