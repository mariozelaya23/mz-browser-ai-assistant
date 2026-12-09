// Agent core (AD-2): every provider call originates here. The side panel
// connects a runtime port named "chat"; a chat_send triggers one streamed
// chat-completions call whose tokens flow back over the port. Failures map to
// the { step, message } envelope; raw provider bodies are never logged and
// there is no automatic retry.

import { ProviderCallError, listModels, streamChatCompletion } from '@/lib/client';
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
    await streamChatCompletion({
      preset: settings.provider.preset,
      apiKey: settings.provider.apiKey,
      model: settings.provider.model,
      baseUrl: settings.provider.baseUrl,
      sessionId: message.sessionId,
      messages,
      signal,
      onDelta: (delta) => {
        post({ type: 'stream_chunk', sessionId: message.sessionId, delta });
      },
    });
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
