import { useCallback, useEffect, useRef, useState } from 'react';
import {
  loadSettings,
  saveAutoApprove,
  saveSettings,
  validateSettings,
} from '@/lib/settings';
import type {
  ActionCategory,
  AppSettings,
  BackgroundToPanel,
  ChatMessage,
  ConversationSummary,
  ProviderError,
  ProviderSettings,
} from '@/types';
import { ACTION_CATEGORY_LABELS } from '@/types';
import MarkdownContent from './MarkdownContent';
import SettingsForm from './SettingsForm';

type View = 'chat' | 'settings';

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

export default function App() {
  const [view, setView] = useState<View>('chat');
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [streaming, setStreaming] = useState(false);
  // Transient working-indicator state (story 1.4, E01-REQ-06): elapsed time,
  // current activity, and streamed reasoning. Display-only and ephemeral — it
  // is cleared per turn and never reaches the transcript or persistence.
  const [activity, setActivity] = useState<string | null>(null);
  const [reasoning, setReasoning] = useState('');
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

  // Bind to a conversation and pull its stored history from the background.
  // Sending stays blocked until the load resolves so a turn can never be
  // persisted against a half-loaded transcript.
  const requestLoad = useCallback((conversationId: string) => {
    activeIdRef.current = conversationId;
    setActiveId(conversationId);
    setMessages([]);
    // E01-REQ-05 SWITCH_CLEARS: a queued message belongs to the conversation
    // the user left — drop the queue with the transcript.
    setQueue([]);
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

  const handleMessage = useCallback((incoming: BackgroundToPanel) => {
    if (incoming.sessionId !== sessionIdRef.current) {
      return;
    }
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
        // cannot grow panel memory without bound; never persisted.
        setReasoning((prev) => (prev + incoming.delta).slice(-8000));
        break;
      }
      case 'stream_end': {
        queuedTurnRef.current = false;
        setStreaming(false);
        setPendingConfirm(null);
        // Re-request the list so `updatedAt` ordering stays fresh after a turn.
        refreshConversations();
        break;
      }
      case 'stream_error': {
        const wasQueued = queuedTurnRef.current;
        queuedTurnRef.current = false;
        setStreaming(false);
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
    }
  }, [refreshConversations, requestLoad]);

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
      setStreaming(false);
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
    if (!text || loadingConversation) {
      return;
    }
    if (streaming) {
      // E01-REQ-05 QUEUE_SEND: a turn is in flight — park the trimmed message
      // in the transient queue; the dispatch effect sends it when the turn
      // ends. Whitespace-only text never reaches this branch.
      setQueue((prev) => [...prev, text]);
      setDraft('');
      return;
    }
    setError(null);
    queuedTurnRef.current = false;
    lastSentRef.current = draft;
    setMessages((prev) => [...prev, { role: 'user', content: text }]);
    setDraft('');
    setStreaming(true);
    const port = portRef.current ?? connectPort();
    try {
      port.postMessage({
        type: 'chat_send',
        sessionId: sessionIdRef.current,
        history: messages,
        text,
        conversationId: activeIdRef.current,
      });
    } catch {
      // Dead port: surface the failure instead of leaving the composer stuck.
      setStreaming(false);
      setError({
        step: 'connect',
        message: 'Could not reach the assistant. Check the extension and try again.',
      });
    }
  }, [draft, messages, streaming, loadingConversation, connectPort]);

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
    const history = messagesRef.current;
    setQueue((prev) => prev.slice(1));
    queuedTurnRef.current = true;
    setMessages((prev) => [...prev, { role: 'user', content: text }]);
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

  // Drop back to an empty transcript; the background creates the conversation
  // on the first successful turn of this new one.
  const startNewConversation = useCallback(() => {
    activeIdRef.current = null;
    setActiveId(null);
    setMessages([]);
    // E01-REQ-05 SWITCH_CLEARS: a fresh conversation starts with no queue.
    setQueue([]);
    setError(null);
    autoResumeRef.current = false;
    setLoadingConversation(false);
  }, []);

  const openSettings = useCallback(() => {
    setView('settings');
    setSettingsError(null);
  }, []);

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

  return (
    <div className="app">
      <header className="app-header">
        <span className="app-title">MZ browser AI Assistant</span>
        <button className="ghost" type="button" onClick={openSettings}>
          Settings
        </button>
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
        <select
          value={activeId ?? ''}
          disabled={streaming || conversations.length === 0}
          onChange={(event) => {
            const id = event.target.value;
            if (id) {
              requestLoad(id);
            }
          }}
        >
          <option value="" disabled>
            {conversations.length === 0 ? 'No conversations yet' : 'New conversation'}
          </option>
          {conversations.map((conversation) => (
            <option key={conversation.id} value={conversation.id}>
              {conversation.title}
            </option>
          ))}
        </select>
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
            Send a message to start the conversation.
          </div>
        )}
        {messages.map((message, index) => (
          <div key={index} className={`bubble ${message.role}`}>
            <div className="bubble-role">{message.role === 'user' ? 'You' : 'Assistant'}</div>
            {message.role === 'assistant' ? (
              // Assistant bubbles render sanitized Markdown (story 1.5): the
              // element tree escapes raw HTML, so page-influenced output can
              // never inject markup (INV-3). The stored content stays raw.
              // While the last message is still streaming, render it as plain
              // text and parse Markdown once at stream end — parsing the growing
              // string on every delta is O(n²) and janks long answers.
              <div className="bubble-content">
                {streaming && index === messages.length - 1 ? (
                  message.content
                ) : (
                  <MarkdownContent content={message.content} onOpenLink={openLink} />
                )}
              </div>
            ) : (
              // User bubbles stay plain text, rendered exactly as typed.
              <div className="bubble-content">{message.content}</div>
            )}
          </div>
        ))}
        {streaming && (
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
            {reasoning && (
              <div className="working-reasoning">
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

      <footer className="composer">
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
        <button
          type="button"
          disabled={loadingConversation || draft.trim() === ''}
          onClick={send}
        >
          Send
        </button>
      </footer>
    </div>
  );
}
