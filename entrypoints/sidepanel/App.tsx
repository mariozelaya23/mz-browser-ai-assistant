import { useCallback, useEffect, useRef, useState } from 'react';
import {
  loadSettings,
  saveSettings,
  validateSettings,
} from '@/lib/settings';
import type {
  AppSettings,
  BackgroundToPanel,
  ChatMessage,
  ProviderError,
  ProviderSettings,
} from '@/types';
import SettingsForm from './SettingsForm';

type View = 'chat' | 'settings';

export default function App() {
  const [view, setView] = useState<View>('chat');
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<ProviderError | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [models, setModels] = useState<string[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelsError, setModelsError] = useState<string | null>(null);

  // Stable uuid per side-panel session (OpenCode Go `x-opencode-session`).
  const sessionIdRef = useRef<string>(crypto.randomUUID());
  const portRef = useRef<chrome.runtime.Port | null>(null);
  const disconnectHandlerRef = useRef<(() => void) | null>(null);
  const streamingRef = useRef(false);
  const lastSentRef = useRef<string>('');
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    void loadSettings().then(setSettings);
  }, []);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ block: 'end' });
  }, [messages]);

  useEffect(() => {
    streamingRef.current = streaming;
  }, [streaming]);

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
      case 'stream_end': {
        setStreaming(false);
        break;
      }
      case 'stream_error': {
        setStreaming(false);
        setError(incoming.error);
        // Drop the failed turn — a partial assistant bubble if deltas streamed,
        // then the user message — and keep its draft in the input (E01-REQ-03).
        setMessages((prev) => {
          let next = prev;
          const last = next[next.length - 1];
          if (last?.role === 'assistant') {
            next = next.slice(0, -1);
          }
          const beforeLast = next[next.length - 1];
          if (beforeLast?.role === 'user') {
            next = next.slice(0, -1);
          }
          return next;
        });
        setDraft(lastSentRef.current);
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
    }
  }, []);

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
      setStreaming(false);
      // An idle worker sleep is routine in MV3; only surface an error when a
      // stream was actually in flight and its reply was lost.
      if (wasStreaming) {
        setError({
          step: 'connect',
          message: 'Connection to the assistant was lost. Check your provider settings and try again.',
        });
      }
    };
    disconnectHandlerRef.current = onDisconnect;
    port.onDisconnect.addListener(onDisconnect);
    return port;
  }, [handleMessage]);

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

  const send = useCallback(() => {
    const text = draft.trim();
    if (!text || streaming) {
      return;
    }
    setError(null);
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
      });
    } catch {
      // Dead port: surface the failure instead of leaving the composer stuck.
      setStreaming(false);
      setError({
        step: 'connect',
        message: 'Could not reach the assistant. Check the extension and try again.',
      });
    }
  }, [draft, messages, streaming, connectPort]);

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
        <span className="app-title">Browser AI Assistant</span>
        <button className="ghost" type="button" onClick={openSettings}>
          Settings
        </button>
      </header>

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

      <main className="message-list">
        {messages.length === 0 && (
          <div className="empty-state">
            Send a message to start the conversation.
          </div>
        )}
        {messages.map((message, index) => (
          <div key={index} className={`bubble ${message.role}`}>
            <div className="bubble-role">{message.role === 'user' ? 'You' : 'Assistant'}</div>
            <div className="bubble-content">{message.content}</div>
          </div>
        ))}
        {streaming && messages[messages.length - 1]?.role !== 'assistant' && (
          <div className="bubble assistant">
            <div className="bubble-role">Assistant</div>
            <div className="bubble-content">…</div>
          </div>
        )}
        <div ref={listEndRef} />
      </main>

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
        <button type="button" disabled={streaming || draft.trim() === ''} onClick={send}>
          Send
        </button>
      </footer>
    </div>
  );
}
