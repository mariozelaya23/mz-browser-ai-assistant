// One OpenAI-compatible fetch + SSE chat-completions client serving every preset
// (AD-1): presets differ only by base URL, auth header, models endpoint, and extra
// headers. Raw provider bodies are never logged; failures surface as parsed
// provider messages inside a { step, message } envelope.

import type { ChatCompletionTool, ChatMessage, ErrorStep, ProviderPreset, ToolCall } from '@/types';

export class ProviderCallError extends Error {
  readonly step: ErrorStep;

  constructor(step: ErrorStep, message: string) {
    super(message);
    this.name = 'ProviderCallError';
    this.step = step;
  }
}

export const USER_AGENT = 'browser-ai-assistant/1.0';

export interface PresetDefinition {
  id: ProviderPreset;
  label: string;
  /** Full chat-completions URL for the preset; `baseUrl` is only set for `custom`. */
  chatUrl: (options: { baseUrl?: string }) => string;
  /** Full models-list URL, when the preset publishes one. */
  modelsUrl: (options: { baseUrl?: string }) => string | null;
  authHeaders: (apiKey: string) => Record<string, string>;
  /** Preset-specific headers beyond auth (OpenCode Go session/UA, AD-1). */
  extraHeaders?: (context: { sessionId: string }) => Record<string, string>;
}

function trimTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

function bearerHeaders(apiKey: string): Record<string, string> {
  return { Authorization: `Bearer ${apiKey}` };
}

export const PRESETS: Record<ProviderPreset, PresetDefinition> = {
  'opencode-go': {
    id: 'opencode-go',
    label: 'OpenCode Go',
    chatUrl: () => 'https://opencode.ai/inference/go/openai/v1/chat/completions',
    modelsUrl: () => 'https://opencode.ai/inference/go/v1/models',
    authHeaders: bearerHeaders,
    extraHeaders: ({ sessionId }) => ({
      'x-opencode-session': sessionId,
      'User-Agent': USER_AGENT,
    }),
  },
  'opencode-paygo': {
    id: 'opencode-paygo',
    label: 'OpenCode Pay-as-you-go',
    chatUrl: () => 'https://opencode.ai/inference/openai/v1/chat/completions',
    modelsUrl: () => 'https://opencode.ai/inference/v1/models',
    authHeaders: bearerHeaders,
  },
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter',
    chatUrl: () => 'https://openrouter.ai/api/v1/chat/completions',
    modelsUrl: () => 'https://openrouter.ai/api/v1/models',
    authHeaders: bearerHeaders,
  },
  custom: {
    id: 'custom',
    label: 'Custom',
    chatUrl: ({ baseUrl }) => {
      if (!baseUrl) {
        throw new ProviderCallError('settings', 'No base URL configured for the custom provider.');
      }
      return `${trimTrailingSlash(baseUrl)}/chat/completions`;
    },
    modelsUrl: ({ baseUrl }) =>
      baseUrl ? `${trimTrailingSlash(baseUrl)}/models` : null,
    authHeaders: bearerHeaders,
  },
};

/**
 * Incremental SSE parser: accepts arbitrary text pieces (chunks may split lines
 * and events) and emits one call per `data:` event payload, joined across
 * multi-line data blocks. Comment lines and non-data fields are ignored.
 */
export function createSseParser(onEvent: (data: string) => void): {
  push: (chunk: string) => void;
  flush: () => void;
} {
  let buffer = '';
  let dataLines: string[] = [];

  const dispatch = () => {
    if (dataLines.length > 0) {
      const payload = dataLines.join('\n');
      dataLines = [];
      onEvent(payload);
    }
  };

  const consumeLine = (rawLine: string) => {
    const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
    if (line === '') {
      dispatch();
      return;
    }
    if (line.startsWith(':')) {
      return;
    }
    if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).replace(/^ /, ''));
    }
  };

  return {
    push(chunk: string) {
      buffer += chunk;
      let newlineIndex = buffer.indexOf('\n');
      while (newlineIndex !== -1) {
        consumeLine(buffer.slice(0, newlineIndex));
        buffer = buffer.slice(newlineIndex + 1);
        newlineIndex = buffer.indexOf('\n');
      }
    },
    flush() {
      if (buffer !== '') {
        consumeLine(buffer);
        buffer = '';
      }
      dispatch();
    },
  };
}

export interface StreamChatOptions {
  preset: ProviderPreset;
  apiKey: string;
  model: string;
  baseUrl?: string;
  /** Stable uuid per conversation; sent as `x-opencode-session` on OpenCode Go. */
  sessionId: string;
  messages: ChatMessage[];
  /** Tool schemas offered to the model; omitted from the body when empty (AD-7). */
  tools?: ChatCompletionTool[];
  signal?: AbortSignal;
  onDelta: (text: string) => void;
  /**
   * Display-only reasoning deltas (story 1.4, E01-REQ-06): forwarded as
   * received and never accumulated here; absent when the caller does not
   * want them.
   */
  onReasoning?: (text: string) => void;
}

/** One streamed `delta.tool_calls` fragment, keyed to a full call by `index`. */
interface ToolCallDelta {
  index: number;
  id?: string;
  function?: { name?: string; arguments?: string };
}

interface ChatCompletionChunk {
  choices?: Array<{
    delta?: {
      content?: string | null;
      /** DeepSeek-style reasoning delta (story 1.4). */
      reasoning_content?: string | null;
      /** OpenRouter-style reasoning delta (story 1.4). */
      reasoning?: string | null;
      tool_calls?: ToolCallDelta[];
    };
  }>;
  error?: { message?: string };
}

/** OpenAI content part for image/audio messages (stories 3.3 and Phase 6). */
type WireContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } }
  | { type: 'input_audio'; input_audio: { data: string; format: string } };

/** OpenAI wire shape for a message: internal camelCase becomes the spec's snake_case keys. */
interface WireChatMessage {
  role: ChatMessage['role'];
  content: string | WireContentPart[];
  tool_calls?: ToolCall[];
  tool_call_id?: string;
}

/**
 * Serializes the internal message list for the provider (AD-1). The loop keeps
 * tool calls in camelCase (`toolCalls`, `toolCallId`); the OpenAI-compatible
 * wire format needs `tool_calls` and `tool_call_id`, and the gateway rejects a
 * tool message without a non-empty `tool_call_id`. Loop-internal `imageUrl` /
 * `imageUrls` (story 3.3 and Phase 6) and `audio` (Phase 6) become OpenAI
 * content parts.
 */
function toWireMessages(messages: ChatMessage[]): WireChatMessage[] {
  return messages.map((message) => {
    const images = [
      ...(message.imageUrl ? [message.imageUrl] : []),
      ...(message.imageUrls ?? []),
    ];
    const parts: WireContentPart[] = [];
    if (images.length > 0 || message.audio) {
      parts.push({ type: 'text', text: message.content });
      for (const url of images) {
        parts.push({ type: 'image_url', image_url: { url } });
      }
      if (message.audio) {
        parts.push({ type: 'input_audio', input_audio: message.audio });
      }
    }
    const wire: WireChatMessage = {
      role: message.role,
      content: parts.length > 0 ? parts : message.content,
    };
    if (message.toolCalls && message.toolCalls.length > 0) {
      wire.tool_calls = message.toolCalls;
    }
    if (message.toolCallId !== undefined) {
      wire.tool_call_id = message.toolCallId;
    }
    return wire;
  });
}

/** Streams an OpenAI chat-completions reply, invoking `onDelta` per content token and returning the accumulated tool calls. */
export async function streamChatCompletion(
  options: StreamChatOptions,
): Promise<{ toolCalls: ToolCall[] }> {
  const preset = PRESETS[options.preset];
  const url = preset.chatUrl({ baseUrl: options.baseUrl });
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    ...preset.authHeaders(options.apiKey),
    ...preset.extraHeaders?.({ sessionId: options.sessionId }),
  };

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: options.model,
        messages: toWireMessages(options.messages),
        stream: true,
        ...(options.tools && options.tools.length > 0 ? { tools: options.tools } : {}),
      }),
      signal: options.signal,
    });
  } catch {
    throw new ProviderCallError(
      'connect',
      `Could not reach ${preset.label}. Check the network or the configured endpoint.`,
    );
  }

  if (!response.ok || !response.body) {
    const detail = await extractProviderErrorMessage(response);
    throw new ProviderCallError(
      'connect',
      `${preset.label} returned HTTP ${response.status}${detail ? `: ${detail}` : ''}.`,
    );
  }

  let done = false;
  const pendingToolCalls = new Map<number, ToolCall>();
  const parser = createSseParser((data) => {
    if (data === '[DONE]') {
      done = true;
      return;
    }
    let chunk: ChatCompletionChunk;
    try {
      chunk = JSON.parse(data) as ChatCompletionChunk;
    } catch {
      return;
    }
    if (chunk.error) {
      throw new ProviderCallError(
        'stream',
        chunk.error.message || `${preset.label} reported a stream error.`,
      );
    }
    const delta = chunk.choices?.[0]?.delta?.content;
    if (typeof delta === 'string' && delta.length > 0) {
      options.onDelta(delta);
    }
    // Reasoning deltas (story 1.4, E01-REQ-06): display-only, forwarded to the
    // optional hook; DeepSeek-style `reasoning_content` takes precedence over
    // the OpenRouter-style `reasoning`, and any other shape is ignored.
    const deltaObject = chunk.choices?.[0]?.delta;
    const reasoningDelta = deltaObject?.reasoning_content || deltaObject?.reasoning;
    if (typeof reasoningDelta === 'string' && reasoningDelta.length > 0 && options.onReasoning) {
      options.onReasoning(reasoningDelta);
    }
    const deltaToolCalls = chunk.choices?.[0]?.delta?.tool_calls;
    if (Array.isArray(deltaToolCalls)) {
      for (const fragment of deltaToolCalls) {
        if (typeof fragment.index !== 'number') {
          continue;
        }
        let entry = pendingToolCalls.get(fragment.index);
        if (!entry) {
          entry = { id: '', type: 'function', function: { name: '', arguments: '' } };
          pendingToolCalls.set(fragment.index, entry);
        }
        if (typeof fragment.id === 'string' && fragment.id && !entry.id) {
          entry.id = fragment.id;
        }
        if (fragment.function?.name) {
          entry.function.name += fragment.function.name;
        }
        if (fragment.function?.arguments) {
          entry.function.arguments += fragment.function.arguments;
        }
      }
    }
  });

  const decoder = new TextDecoder();
  const reader = response.body.getReader();
  try {
    for (;;) {
      if (done) {
        await reader.cancel().catch(() => undefined);
        return { toolCalls: collectedToolCalls(pendingToolCalls) };
      }
      const { value, done: streamDone } = await reader.read();
      if (streamDone) {
        break;
      }
      if (value) {
        parser.push(decoder.decode(value, { stream: true }));
      }
    }
    parser.flush();
    return { toolCalls: collectedToolCalls(pendingToolCalls) };
  } catch (error) {
    await reader.cancel().catch(() => undefined);
    if (error instanceof ProviderCallError) {
      throw error;
    }
    throw new ProviderCallError('stream', 'The reply stream was interrupted before completion.');
  }
}

/**
 * Orders the accumulated tool calls by stream index; nameless fragments are
 * dropped. A provider that streams a call without an `id` (the deferred-work
 * shape) gets a stable generated id here, so the assistant `tool_calls` entry
 * and the tool result's `tool_call_id` always carry a non-empty matching value.
 */
function collectedToolCalls(pending: Map<number, ToolCall>): ToolCall[] {
  return [...pending.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, call]) => call)
    .filter((call) => call.function.name.length > 0)
    .map((call) => (call.id.length > 0 ? call : { ...call, id: `call_${crypto.randomUUID()}` }));
}

export interface ListModelsOptions {
  preset: ProviderPreset;
  apiKey: string;
  baseUrl?: string;
  sessionId?: string;
}

/** Fetches the preset's model ids from its OpenAI-compatible `/models` endpoint. */
export async function listModels(options: ListModelsOptions): Promise<string[]> {
  const preset = PRESETS[options.preset];
  const url = preset.modelsUrl({ baseUrl: options.baseUrl });
  if (!url) {
    throw new ProviderCallError('settings', `${preset.label} does not publish a models list.`);
  }
  const headers: Record<string, string> = {
    ...preset.authHeaders(options.apiKey),
    ...preset.extraHeaders?.({ sessionId: options.sessionId ?? '' }),
  };
  let response: Response;
  try {
    response = await fetch(url, { method: 'GET', headers });
  } catch {
    throw new ProviderCallError('connect', `Could not reach ${preset.label} to load models.`);
  }
  if (!response.ok) {
    const detail = await extractProviderErrorMessage(response);
    throw new ProviderCallError(
      'connect',
      `${preset.label} returned HTTP ${response.status}${detail ? `: ${detail}` : ''} while loading models.`,
    );
  }
  const body = (await response.json()) as { data?: Array<{ id?: unknown }> };
  const models = Array.isArray(body.data)
    ? body.data
        .map((entry) => entry?.id)
        .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
    : [];
  return models;
}

/**
 * Pulls a human-readable message out of an error response without logging the
 * raw body: only a parsed `error.message` / `message` string is surfaced.
 */
async function extractProviderErrorMessage(response: Response): Promise<string | null> {
  try {
    const text = await response.text();
    const parsed = JSON.parse(text) as { error?: { message?: string }; message?: string };
    if (typeof parsed?.error?.message === 'string') {
      return parsed.error.message;
    }
    if (typeof parsed?.message === 'string') {
      return parsed.message;
    }
  } catch {
    // Non-JSON or empty body: fall through to the status-only message.
  }
  return null;
}
