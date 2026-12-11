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
  /**
   * Manual per-model vision flag (story 3.3, E03-REQ-10): the screenshot tool is
   * offered only when this is on. Provider model lists are not uniform about
   * capability metadata, so the user enables it for models that accept images.
   */
  vision: boolean;
}

/**
 * Auto-approve categories for mutating tools (story 3.x, E03-REQ-12/13):
 * navigation covers `navigate`/`open_tab`, search covers `web_search`, and
 * page actions covers the `click`/`type`/`scroll` tools (story 3.2).
 */
export type ActionCategory = 'navigation' | 'search' | 'page-actions';

export const ACTION_CATEGORIES: ActionCategory[] = ['navigation', 'search', 'page-actions'];

/** Human-facing labels for the settings toggles and the confirm checkbox. */
export const ACTION_CATEGORY_LABELS: Record<ActionCategory, string> = {
  navigation: 'Navigation and tabs',
  search: 'Web search',
  'page-actions': 'Page actions',
};

export interface GateSettings {
  confirmEnabled: boolean;
  /** Per-category standing approval (INV-2); defaults off, persisted separately. */
  autoApprove: Record<ActionCategory, boolean>;
}

/** Context-budget knobs (story 2.2, E02-REQ-04/05/07); values in estimated tokens (≈4 chars/token). */
export interface BudgetSettings {
  /** Max page-text tokens sent per turn (page block and get_page results truncate to it). */
  pageTokens: number;
  /** Absolute estimated-token threshold above which older history rolls into a summary. */
  summaryThreshold: number;
  /**
   * Hard safety cap on tool calls per turn (a runaway-loop guard, not a working
   * limit). At the cap the loop still answers from what it gathered. Generous by
   * default; lower it in Settings to bound spend on long research turns.
   */
  maxToolCalls: number;
}

/** Minimum accepted values per budget field; below them (or non-finite) load clamps to the default. */
export const BUDGET_MINIMUMS: BudgetSettings = {
  pageTokens: 500,
  summaryThreshold: 500,
  maxToolCalls: 1,
};

/** Search settings (story 3.1, E03-REQ-06): `engine` is a URL prefix; blank = DuckDuckGo. */
export interface SearchSettings {
  engine: string;
}

export interface AppSettings {
  provider: ProviderSettings;
  gate: GateSettings;
  budget: BudgetSettings;
  search: SearchSettings;
}

export const DEFAULT_SETTINGS: AppSettings = {
  provider: {
    preset: 'opencode-go',
    apiKey: '',
    model: '',
    baseUrl: '',
    vision: false,
  },
  gate: {
    confirmEnabled: true,
    autoApprove: {
      navigation: false,
      search: false,
      'page-actions': false,
    },
  },
  budget: {
    pageTokens: 8000,
    summaryThreshold: 6000,
    maxToolCalls: 100,
  },
  search: {
    engine: '',
  },
};

/** One model-requested tool call (OpenAI chat-completions shape, AD-7). */
export interface ToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

/** Model-facing tool definition (registry output only, AD-7). */
export interface ChatCompletionTool {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: {
      type: 'object';
      properties: Record<string, { type: string; description?: string }>;
      required?: string[];
    };
  };
}

/** Live page read by the content script (extraction, AD-5). */
export interface PageExtraction {
  title: string;
  url: string;
  text: string;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  /** Assistant messages only: tool calls requested in this reply. Loop-internal; never persisted. */
  toolCalls?: ToolCall[];
  /** Tool messages only: id of the tool call this result answers. Loop-internal; never persisted. */
  toolCallId?: string;
  /**
   * User messages only: data URL of a captured screenshot attached to the model
   * context (story 3.3). Loop-internal only — never persisted, never part of
   * `assistantText` or the stored messages (AD-6).
   */
  imageUrl?: string;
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
export type ErrorStep = 'settings' | 'connect' | 'stream' | 'store' | 'tools' | 'unknown';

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
    }
  | {
      /** Panel answer to an `action_confirm` prompt (story 3.1, E03-REQ-01). */
      type: 'action_confirm_result';
      sessionId: string;
      confirmId: string;
      approved: boolean;
      /**
       * Category the user asked to remember via "Don't ask again" (story 3.x,
       * E03-REQ-13); honored only together with `approved: true`.
       */
      rememberCategory?: ActionCategory | null;
    }
  | {
      /**
       * Reply to a `stream_ping` keepalive (2026-12-11). The incoming port
       * event resets the MV3 worker's idle timer during quiet turn gaps.
       */
      type: 'keepalive';
      sessionId: string;
    }
  | {
      /**
       * Panel request to open one http(s) link the user clicked in rendered
       * assistant Markdown (story 1.5, E01-REQ-07). The background re-validates
       * the target before `chrome.tabs.create`; invalid targets are ignored.
       */
      type: 'open_link';
      sessionId: string;
      url: string;
    };

/** Background -> panel messages over the same port. */
export type BackgroundToPanel =
  | { type: 'stream_chunk'; sessionId: string; delta: string }
  | {
      /**
       * One human-facing working-indicator activity line (story 1.4,
       * E01-REQ-06): tool run, page read, model round, confirmation wait.
       * Display-only and ephemeral; never persisted.
       */
      type: 'stream_activity';
      sessionId: string;
      activity: string;
    }
  | {
      /**
       * One provider reasoning delta (story 1.4, E01-REQ-06), display-only
       * while the turn streams; never enters the assistant message or the
       * persistence payload.
       */
      type: 'stream_reasoning';
      sessionId: string;
      delta: string;
    }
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
    }
  | {
      /** Background request for the user to confirm one mutating tool (AD-4). */
      type: 'action_confirm';
      sessionId: string;
      confirmId: string;
      tool: string;
      target: string;
      /** Auto-approve category of the tool (story 3.x), or null when it has none. */
      category: ActionCategory | null;
    }
  | {
      /**
       * Keepalive ping sent every 20s while a turn is in flight (2026-12-11);
       * the panel answers with `keepalive` so the worker sees a port event.
       */
      type: 'stream_ping';
      sessionId: string;
    };

/**
 * One page action the background asks the content script to perform on the
 * active page (story 3.2, E03-REQ-07/08). Targets are text the model saw in
 * `page_data` (innerText), so resolution matches visible text, labels, and
 * placeholders — never DOM knowledge the model does not have.
 */
export type PageActionRequest =
  | { action: 'click'; target: string }
  | { action: 'type'; target: string; value: string }
  | {
      action: 'scroll';
      direction: 'up' | 'down' | 'top' | 'bottom';
      /** Pixels for up/down; clamped to 100–5000 by the actor (default 600). */
      amount?: number;
      /** Element to scroll into view instead of the page (by visible text). */
      target?: string;
    };

/** Outcome of one performed page action (echoes only model-supplied text, AD-3). */
export interface PageActionResult {
  ok: boolean;
  message: string;
}

/** Background -> content script messages (AD-2: the content script only reads or acts on the DOM). */
export type BackgroundToContent =
  | { type: 'page_extract'; requestId: string }
  | { type: 'page_action'; requestId: string; action: PageActionRequest };

/** Content script -> background responses to the messages above. */
export type ContentToBackground =
  | { type: 'page_extract_result'; requestId: string; extraction: PageExtraction }
  | { type: 'page_extract_error'; requestId: string }
  | { type: 'page_action_result'; requestId: string; result: PageActionResult }
  | { type: 'page_action_error'; requestId: string; message: string };
