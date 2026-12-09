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

/** Row of the Dexie `conversations` table (written only by the background, AD-6). */
export interface ConversationSummary {
  id: string;
  title: string;
  /** ISO 8601 UTC. */
  createdAt: string;
  /** ISO 8601 UTC; drives the recency ordering of the switcher. */
  updatedAt: string;
}

/** Row of the Dexie `messages` table; `id` is the auto-increment key. */
export interface StoredMessage {
  id?: number;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  /** ISO 8601 UTC. */
  createdAt: string;
}

/** Failure envelope surfaced in the panel; raw provider bodies are never logged. */
export type ErrorStep = 'settings' | 'connect' | 'stream' | 'store' | 'unknown';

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
      /** Persisted conversation this turn belongs to; `null` starts a new one. */
      conversationId: string | null;
    }
  | {
      type: 'list_models';
      sessionId: string;
      /** Provider config from the settings form (may be unsaved). */
      provider: ProviderSettings;
    }
  | { type: 'conversations_list'; sessionId: string }
  | {
      type: 'conversation_load';
      sessionId: string;
      conversationId: string;
    };

/** Background -> panel messages over the same port. */
export type BackgroundToPanel =
  | { type: 'stream_chunk'; sessionId: string; delta: string }
  | { type: 'stream_end'; sessionId: string }
  | { type: 'stream_error'; sessionId: string; error: ProviderError }
  | { type: 'models_result'; sessionId: string; models: string[] }
  | { type: 'models_error'; sessionId: string; error: ProviderError }
  | { type: 'conversations_result'; sessionId: string; conversations: ConversationSummary[] }
  | { type: 'conversations_error'; sessionId: string; error: ProviderError }
  | {
      type: 'conversation_created';
      sessionId: string;
      conversationId: string;
      title: string;
    }
  | {
      type: 'conversation_loaded';
      sessionId: string;
      conversationId: string;
      messages: StoredMessage[];
    };
