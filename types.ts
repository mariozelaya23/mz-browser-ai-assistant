// Shared types for every panel <-> background <-> content message and stored
// payload (arch spine §Consistency conventions: all message payloads typed here).

export type ProviderPreset = 'opencode-go' | 'opencode-paygo' | 'openrouter' | 'custom';

export const PROVIDER_PRESETS: ProviderPreset[] = [
  'opencode-go',
  'opencode-paygo',
  'openrouter',
  'custom',
];

export interface ProviderSettings {
  preset: ProviderPreset;
  apiKey: string;
  model: string;
  /** Base URL for the `custom` preset only (e.g. https://host/v1). */
  baseUrl: string;
}

export interface GateSettings {
  confirmEnabled: boolean;
}

export interface AppSettings {
  provider: ProviderSettings;
  gate: GateSettings;
}

export const DEFAULT_SETTINGS: AppSettings = {
  provider: {
    preset: 'opencode-go',
    apiKey: '',
    model: '',
    baseUrl: '',
  },
  gate: {
    confirmEnabled: true,
  },
};

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/** Failure envelope surfaced in the panel; raw provider bodies are never logged. */
export type ErrorStep = 'settings' | 'connect' | 'stream' | 'unknown';

export interface ProviderError {
  step: ErrorStep;
  message: string;
}

/** Panel -> background messages, carried over a `chrome.runtime.connect` port named "chat". */
export type PanelToBackground =
  | {
      type: 'chat_send';
      sessionId: string;
      /** Conversation history before this turn (system/user/assistant). */
      history: ChatMessage[];
      text: string;
    }
  | {
      type: 'list_models';
      sessionId: string;
      /** Provider config from the settings form (may be unsaved). */
      provider: ProviderSettings;
    };

/** Background -> panel messages over the same port. */
export type BackgroundToPanel =
  | { type: 'stream_chunk'; sessionId: string; delta: string }
  | { type: 'stream_end'; sessionId: string }
  | { type: 'stream_error'; sessionId: string; error: ProviderError }
  | { type: 'models_result'; sessionId: string; models: string[] }
  | { type: 'models_error'; sessionId: string; error: ProviderError };
