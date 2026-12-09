// Agent core (AD-2): every provider call originates here. The side panel
// connects a runtime port named "chat"; a chat_send triggers one streamed
// chat-completions call whose tokens flow back over the port. Failures map to
// the { step, message } envelope; raw provider bodies are never logged and
// there is no automatic retry.

import { ProviderCallError, listModels, streamChatCompletion } from '@/lib/client';
import { listConversations, loadMessages, persistTurn } from '@/lib/db';
import { loadSettings } from '@/lib/settings';
import { setPanelBehaviorOnActionClick } from '@/lib/platform';
import type {
  BackgroundToPanel,
  ChatMessage,
  PanelToBackground,
  ProviderError,
} from '@/types';

export default defineBackground(() => {
  void setPanelBehaviorOnActionClick();

  chrome.runtime.onConnect.addListener((port) => {
    if (port.name !== 'chat') {
      return;
    }
    let controller: AbortController | null = null;
    port.onDisconnect.addListener(() => {
      // Panel gone: stop the in-flight provider call so it cannot keep spending.
      controller?.abort();
      controller = null;
    });
    port.onMessage.addListener((message: PanelToBackground) => {
      if (message.type === 'chat_send') {
        console.log('[background] chat_send received');
        controller = new AbortController();
        void handleChatSend(port, message, controller.signal);
      } else if (message.type === 'list_models') {
        console.log('[background] list_models received');
        void handleListModels(port, message);
      } else if (message.type === 'conversations_list') {
        console.log('[background] conversations_list received');
        void handleConversationsList(port, message);
      } else if (message.type === 'conversation_load') {
        console.log('[background] conversation_load received');
        void handleConversationLoad(port, message);
      }
    });
  });
});

async function handleChatSend(
  port: chrome.runtime.Port,
  message: Extract<PanelToBackground, { type: 'chat_send' }>,
  signal: AbortSignal,
): Promise<void> {
  const post = (out: BackgroundToPanel): void => {
    try {
      port.postMessage(out);
    } catch {
      // Panel disconnected mid-stream: drop the chunk, do not retry.
    }
  };

  try {
    const settings = await loadSettings();
    if (!settings.provider.apiKey.trim() || !settings.provider.model.trim()) {
      throw new ProviderCallError(
        'settings',
        'No provider configured yet — add an API key and model in settings.',
      );
    }

    const messages: ChatMessage[] = [...message.history, { role: 'user', content: message.text }];
    let assistantText = '';
    await streamChatCompletion({
      preset: settings.provider.preset,
      apiKey: settings.provider.apiKey,
      model: settings.provider.model,
      baseUrl: settings.provider.baseUrl,
      sessionId: message.sessionId,
      messages,
      signal,
      onDelta: (delta) => {
        assistantText += delta;
        post({ type: 'stream_chunk', sessionId: message.sessionId, delta });
      },
    });
    // Persist only on success (PERSIST_ON_SUCCESS): user + assistant messages in
    // one transaction. A failure here never breaks the stream — it is logged and
    // the turn is not retried.
    try {
      const persisted = await persistTurn(message.conversationId, message.text, assistantText);
      if (persisted.conversationCreated) {
        post({
          type: 'conversation_created',
          sessionId: message.sessionId,
          conversationId: persisted.conversationId,
          title: persisted.title,
        });
      }
    } catch (storeError) {
      console.error(
        '[background] failed to persist turn:',
        storeError instanceof Error ? storeError.message : String(storeError),
      );
    }
    post({ type: 'stream_end', sessionId: message.sessionId });
  } catch (error) {
    const providerError = toProviderError(error);
    console.error('[background] provider call failed:', providerError.step, '-', providerError.message);
    post({ type: 'stream_error', sessionId: message.sessionId, error: providerError });
  }
}

function toProviderError(error: unknown): ProviderError {
  if (error instanceof ProviderCallError) {
    return { step: error.step, message: error.message };
  }
  return {
    step: 'unknown',
    message: 'Unexpected background error while contacting the provider.',
  };
}

async function handleListModels(
  port: chrome.runtime.Port,
  message: Extract<PanelToBackground, { type: 'list_models' }>,
): Promise<void> {
  const post = (out: BackgroundToPanel): void => {
    try {
      port.postMessage(out);
    } catch {
      // Panel disconnected: drop the result.
    }
  };
  try {
    const models = await listModels({
      preset: message.provider.preset,
      apiKey: message.provider.apiKey,
      baseUrl: message.provider.baseUrl,
      sessionId: message.sessionId,
    });
    post({ type: 'models_result', sessionId: message.sessionId, models });
  } catch (error) {
    const providerError = toProviderError(error);
    console.error('[background] models list failed:', providerError.step, '-', providerError.message);
    post({ type: 'models_error', sessionId: message.sessionId, error: providerError });
  }
}

async function handleConversationsList(
  port: chrome.runtime.Port,
  message: Extract<PanelToBackground, { type: 'conversations_list' }>,
): Promise<void> {
  const post = (out: BackgroundToPanel): void => {
    try {
      port.postMessage(out);
    } catch {
      // Panel disconnected: drop the result.
    }
  };
  try {
    const conversations = await listConversations();
    post({ type: 'conversations_result', sessionId: message.sessionId, conversations });
  } catch (storeError) {
    const providerError = toStoreError(storeError);
    console.error('[background] conversation list failed:', providerError.message);
    post({ type: 'conversations_error', sessionId: message.sessionId, error: providerError });
  }
}

async function handleConversationLoad(
  port: chrome.runtime.Port,
  message: Extract<PanelToBackground, { type: 'conversation_load' }>,
): Promise<void> {
  const post = (out: BackgroundToPanel): void => {
    try {
      port.postMessage(out);
    } catch {
      // Panel disconnected: drop the result.
    }
  };
  try {
    const messages = await loadMessages(message.conversationId);
    post({
      type: 'conversation_loaded',
      sessionId: message.sessionId,
      conversationId: message.conversationId,
      messages,
    });
  } catch (storeError) {
    const providerError = toStoreError(storeError);
    console.error('[background] conversation load failed:', providerError.message);
    post({ type: 'conversations_error', sessionId: message.sessionId, error: providerError });
  }
}

function toStoreError(error: unknown): ProviderError {
  return {
    step: 'store',
    message:
      error instanceof Error
        ? `Could not access stored conversations: ${error.message}`
        : 'Could not access stored conversations.',
  };
}
