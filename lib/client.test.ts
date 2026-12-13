import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createSseParser,
  listModels,
  PRESETS,
  ProviderCallError,
  streamChatCompletion,
  USER_AGENT,
} from './client';
import type { ChatCompletionTool, ChatMessage } from '@/types';
import { wrapScreenshotData } from './context';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('PRESETS (AD-1: presets differ only by URL/headers)', () => {
  it('uses the OpenCode Go gateway paths and session headers', () => {
    const preset = PRESETS['opencode-go'];
    expect(preset.chatUrl({})).toBe('https://opencode.ai/inference/go/openai/v1/chat/completions');
    expect(preset.modelsUrl({})).toBe('https://opencode.ai/inference/go/v1/models');
    expect(preset.authHeaders('k')).toEqual({ Authorization: 'Bearer k' });
    expect(preset.extraHeaders?.({ sessionId: 'sess-1' })).toEqual({
      'x-opencode-session': 'sess-1',
      'User-Agent': USER_AGENT,
    });
  });

  it('uses the pay-as-you-go gateway paths', () => {
    const preset = PRESETS['opencode-paygo'];
    expect(preset.chatUrl({})).toBe('https://opencode.ai/inference/openai/v1/chat/completions');
    expect(preset.modelsUrl({})).toBe('https://opencode.ai/inference/v1/models');
    expect(preset.extraHeaders).toBeUndefined();
  });

  it('uses the OpenRouter base URL', () => {
    const preset = PRESETS.openrouter;
    expect(preset.chatUrl({})).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect(preset.modelsUrl({})).toBe('https://openrouter.ai/api/v1/models');
  });

  it('derives custom URLs from the configured base URL', () => {
    const preset = PRESETS.custom;
    expect(preset.chatUrl({ baseUrl: 'https://host/v1/' })).toBe('https://host/v1/chat/completions');
    expect(preset.modelsUrl({ baseUrl: 'https://host/v1' })).toBe('https://host/v1/models');
    expect(() => preset.chatUrl({})).toThrow(ProviderCallError);
    expect(preset.modelsUrl({})).toBeNull();
  });
});

describe('createSseParser', () => {
  it('emits events split across arbitrary chunk boundaries', () => {
    const events: string[] = [];
    const parser = createSseParser((data) => events.push(data));
    parser.push('data: {"a"');
    parser.push(':1}\n\ndata: {"b":2}\n\n');
    parser.flush();
    expect(events).toEqual(['{"a":1}', '{"b":2}']);
  });

  it('treats [DONE] as a normal payload and handles multi-line data blocks', () => {
    const events: string[] = [];
    const parser = createSseParser((data) => events.push(data));
    parser.push('data: [DONE]\n\ndata: line1\ndata: line2\n\n');
    parser.flush();
    expect(events).toEqual(['[DONE]', 'line1\nline2']);
  });

  it('ignores comments, event/id fields, and CRLF line endings', () => {
    const events: string[] = [];
    const parser = createSseParser((data) => events.push(data));
    parser.push(': keep-alive\r\nevent: delta\r\ndata: {"x":1}\r\n\r\n');
    parser.flush();
    expect(events).toEqual(['{"x":1}']);
  });

  it('flushes a trailing unterminated line', () => {
    const events: string[] = [];
    const parser = createSseParser((data) => events.push(data));
    parser.push('data: {"tail":true}');
    parser.flush();
    expect(events).toEqual(['{"tail":true}']);
  });
});

function sseResponse(chunks: string[], init?: { status?: number }): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
  return new Response(stream, { status: init?.status ?? 200 });
}

const messages: ChatMessage[] = [
  { role: 'system', content: 'You are helpful.' },
  { role: 'user', content: 'hello' },
];

describe('streamChatCompletion', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  it('posts an OpenAI-compatible streaming request and forwards deltas', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      sseResponse([
        'data: {"choices":[{"delta":{"content":"Hel"}}]}\n\n',
        'data: {"choices":[{"delta":{"content":"lo"}}]}\n',
        '\ndata: [DONE]\n\n',
      ]),
    );
    vi.stubGlobal('fetch', fetchMock);

    const deltas: string[] = [];
    await streamChatCompletion({
      preset: 'opencode-go',
      apiKey: 'k',
      model: 'm',
      sessionId: 'sess-9',
      messages,
      onDelta: (text) => deltas.push(text),
    });

    expect(deltas).toEqual(['Hel', 'lo']);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://opencode.ai/inference/go/openai/v1/chat/completions');
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer k');
    expect(headers['x-opencode-session']).toBe('sess-9');
    expect(headers['User-Agent']).toBe(USER_AGENT);
    expect(JSON.parse(init.body as string)).toEqual({
      model: 'm',
      messages,
      stream: true,
    });
  });

  it('forwards reasoning_content deltas to onReasoning without mixing them into content', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        sseResponse([
          'data: {"choices":[{"delta":{"reasoning_content":"Think"}}]}\n\n',
          'data: {"choices":[{"delta":{"reasoning_content":"ing"}}]}\n\n',
          'data: {"choices":[{"delta":{"content":"Answer"}}]}\n\n',
          '\ndata: [DONE]\n\n',
        ]),
      ),
    );

    const deltas: string[] = [];
    const reasoning: string[] = [];
    const result = await streamChatCompletion({
      preset: 'openrouter',
      apiKey: 'k',
      model: 'm',
      sessionId: 's',
      messages,
      onDelta: (text) => deltas.push(text),
      onReasoning: (text) => reasoning.push(text),
    });

    expect(reasoning).toEqual(['Think', 'ing']);
    expect(deltas).toEqual(['Answer']);
    expect(result).toEqual({ toolCalls: [] });
  });

  it('accepts the OpenRouter-style reasoning field and ignores empty or non-string deltas', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        sseResponse([
          'data: {"choices":[{"delta":{"reasoning":"Open"}}]}\n\n',
          'data: {"choices":[{"delta":{"reasoning":"","reasoning_content":null}}]}\n\n',
          'data: {"choices":[{"delta":{"content":"ok"}}]}\n\n',
          '\ndata: [DONE]\n\n',
        ]),
      ),
    );

    const deltas: string[] = [];
    const reasoning: string[] = [];
    await streamChatCompletion({
      preset: 'openrouter',
      apiKey: 'k',
      model: 'm',
      sessionId: 's',
      messages,
      onDelta: (text) => deltas.push(text),
      onReasoning: (text) => reasoning.push(text),
    });

    expect(reasoning).toEqual(['Open']);
    expect(deltas).toEqual(['ok']);
  });

  it('prefers reasoning_content when a chunk carries both reasoning fields', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        sseResponse([
          'data: {"choices":[{"delta":{"reasoning":"ignored","reasoning_content":"shown"}}]}\n\n',
          '\ndata: [DONE]\n\n',
        ]),
      ),
    );

    const reasoning: string[] = [];
    await streamChatCompletion({
      preset: 'openrouter',
      apiKey: 'k',
      model: 'm',
      sessionId: 's',
      messages,
      onDelta: () => undefined,
      onReasoning: (text) => reasoning.push(text),
    });

    expect(reasoning).toEqual(['shown']);
  });

  it('maps an HTTP error status to a connect-step ProviderCallError with the parsed message', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(
        async () =>
          new Response(JSON.stringify({ error: { message: 'bad key' } }), {
            status: 401,
          }),
      ),
    );

    const promise = streamChatCompletion({
      preset: 'openrouter',
      apiKey: 'k',
      model: 'm',
      sessionId: 's',
      messages,
      onDelta: () => undefined,
    });

    await expect(promise).rejects.toMatchObject({
      name: 'ProviderCallError',
      step: 'connect',
      message: expect.stringContaining('401'),
    });
    await expect(
      streamChatCompletion({
        preset: 'openrouter',
        apiKey: 'k',
        model: 'm',
        sessionId: 's',
        messages,
        onDelta: () => undefined,
      }),
    ).rejects.toThrow(/bad key/);
  });

  it('maps a network failure to a connect-step ProviderCallError', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('down')));

    await expect(
      streamChatCompletion({
        preset: 'openrouter',
        apiKey: 'k',
        model: 'm',
        sessionId: 's',
        messages,
        onDelta: () => undefined,
      }),
    ).rejects.toMatchObject({ step: 'connect' });
  });

  it('maps a mid-stream error payload to a stream-step ProviderCallError', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        sseResponse([
          'data: {"choices":[{"delta":{"content":"Hi"}}]}\n\n',
          'data: {"error":{"message":"overloaded"}}\n\n',
        ]),
      ),
    );

    const deltas: string[] = [];
    await expect(
      streamChatCompletion({
        preset: 'openrouter',
        apiKey: 'k',
        model: 'm',
        sessionId: 's',
        messages,
        onDelta: (text) => deltas.push(text),
      }),
    ).rejects.toMatchObject({ step: 'stream', message: 'overloaded' });
    expect(deltas).toEqual(['Hi']);
  });

  it('omits tools from the request body when none are provided', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      sseResponse(['data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n']),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await streamChatCompletion({
      preset: 'openrouter',
      apiKey: 'k',
      model: 'm',
      sessionId: 's',
      messages,
      onDelta: () => undefined,
    });

    expect(result).toEqual({ toolCalls: [] });
    const body = JSON.parse((fetchMock.mock.calls[0]?.[1] as RequestInit).body as string);
    expect(body).toEqual({ model: 'm', messages, stream: true });
  });

  it('sends tools and accumulates delta.tool_calls fragments by index', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      sseResponse([
        `data: ${JSON.stringify({
          choices: [
            { delta: { tool_calls: [{ index: 0, id: 'c1', function: { name: 'get_' } }] } },
          ],
        })}\n\n`,
        `data: ${JSON.stringify({
          choices: [{ delta: { tool_calls: [{ index: 0, function: { name: 'page' } }] } }],
        })}\n\n`,
        `data: ${JSON.stringify({
          choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: '{"a":' } }] } }],
        })}\n\n`,
        `data: ${JSON.stringify({
          choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: '1}' } }] } }],
        })}\n\n`,
        '\ndata: [DONE]\n\n',
      ]),
    );
    vi.stubGlobal('fetch', fetchMock);

    const tools: ChatCompletionTool[] = [
      {
        type: 'function',
        function: { name: 'get_page', description: 'd', parameters: { type: 'object', properties: {} } },
      },
    ];
    const deltas: string[] = [];
    const result = await streamChatCompletion({
      preset: 'openrouter',
      apiKey: 'k',
      model: 'm',
      sessionId: 's',
      messages,
      tools,
      onDelta: (text) => deltas.push(text),
    });

    expect(result).toEqual({
      toolCalls: [
        { id: 'c1', type: 'function', function: { name: 'get_page', arguments: '{"a":1}' } },
      ],
    });
    const body = JSON.parse((fetchMock.mock.calls[0]?.[1] as RequestInit).body as string);
    expect(body.tools).toEqual(tools);
    expect(deltas).toEqual([]);
  });

  it('orders multiple interleaved tool calls by stream index and skips nameless fragments', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        sseResponse([
          `data: ${JSON.stringify({
            choices: [
              { delta: { tool_calls: [{ index: 1, id: 'c2', function: { name: 'b_tool' } }] } },
            ],
          })}\n\n`,
          `data: ${JSON.stringify({
            choices: [
              { delta: { tool_calls: [{ index: 0, id: 'c1', function: { name: 'a_tool' } }] } },
            ],
          })}\n\n`,
          `data: ${JSON.stringify({
            choices: [{ delta: { tool_calls: [{ index: 2, id: 'c3' }] } }],
          })}\n\n`,
          '\ndata: [DONE]\n\n',
        ]),
      ),
    );

    const result = await streamChatCompletion({
      preset: 'openrouter',
      apiKey: 'k',
      model: 'm',
      sessionId: 's',
      messages,
      onDelta: () => undefined,
    });

    expect(result).toEqual({
      toolCalls: [
        { id: 'c1', type: 'function', function: { name: 'a_tool', arguments: '' } },
        { id: 'c2', type: 'function', function: { name: 'b_tool', arguments: '' } },
      ],
    });
  });

  it('serializes assistant tool calls and tool results to the OpenAI wire format', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      sseResponse(['data: {"choices":[{"delta":{"content":"done"}}]}\n\ndata: [DONE]\n\n']),
    );
    vi.stubGlobal('fetch', fetchMock);

    const loopMessages: ChatMessage[] = [
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'read the page' },
      {
        role: 'assistant',
        content: '',
        toolCalls: [
          { id: 'call-1', type: 'function', function: { name: 'get_page', arguments: '{}' } },
        ],
      },
      { role: 'tool', toolCallId: 'call-1', content: '<page_data>…</page_data>' },
    ];

    await streamChatCompletion({
      preset: 'opencode-go',
      apiKey: 'k',
      model: 'm',
      sessionId: 's',
      messages: loopMessages,
      onDelta: () => undefined,
    });

    const body = JSON.parse((fetchMock.mock.calls[0]?.[1] as RequestInit).body as string);
    expect(body.messages[2]).toEqual({
      role: 'assistant',
      content: '',
      tool_calls: [
        { id: 'call-1', type: 'function', function: { name: 'get_page', arguments: '{}' } },
      ],
    });
    expect(body.messages[3]).toEqual({
      role: 'tool',
      content: '<page_data>…</page_data>',
      tool_call_id: 'call-1',
    });
    // The internal camelCase keys never reach the provider.
    expect(body.messages[2].toolCalls).toBeUndefined();
    expect(body.messages[3].toolCallId).toBeUndefined();
  });

  it('assigns a non-empty fallback id when a streamed tool call has no id', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        sseResponse([
          `data: ${JSON.stringify({
            choices: [
              { delta: { tool_calls: [{ index: 0, function: { name: 'get_page', arguments: '{}' } }] } },
            ],
          })}\n\n`,
          '\ndata: [DONE]\n\n',
        ]),
      ),
    );

    const result = await streamChatCompletion({
      preset: 'opencode-go',
      apiKey: 'k',
      model: 'm',
      sessionId: 's',
      messages,
      onDelta: () => undefined,
    });

    const call = result.toolCalls[0];
    expect(call?.function.name).toBe('get_page');
    expect(call?.id).toMatch(/^call_/);
  });

  it('serializes a loop-internal imageUrl as text + image_url content parts', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      sseResponse(['data: {"choices":[{"delta":{"content":"seen"}}]}\n\ndata: [DONE]\n\n']),
    );
    vi.stubGlobal('fetch', fetchMock);

    const loopMessages: ChatMessage[] = [
      { role: 'user', content: 'what do you see?' },
      {
        role: 'assistant',
        content: '',
        toolCalls: [
          { id: 'call-1', type: 'function', function: { name: 'screenshot', arguments: '{}' } },
        ],
      },
      { role: 'tool', toolCallId: 'call-1', content: 'Captured the visible tab as an image.' },
      {
        role: 'user',
        content: wrapScreenshotData(),
        imageUrl: 'data:image/jpeg;base64,SHOT',
      },
    ];

    await streamChatCompletion({
      preset: 'opencode-go',
      apiKey: 'k',
      model: 'm',
      sessionId: 's',
      messages: loopMessages,
      onDelta: () => undefined,
    });

    const body = JSON.parse((fetchMock.mock.calls[0]?.[1] as RequestInit).body as string);
    expect(body.messages[3]).toEqual({
      role: 'user',
      content: [
        {
          type: 'text',
          text: wrapScreenshotData(),
        },
        {
          type: 'image_url',
          image_url: { url: 'data:image/jpeg;base64,SHOT' },
        },
      ],
    });
    // The loop-internal camelCase field never reaches the provider.
    expect(body.messages[3].imageUrl).toBeUndefined();
  });

  it('serializes attached images and a voice note as content parts (Phase 6)', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      sseResponse(['data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n']),
    );
    vi.stubGlobal('fetch', fetchMock);

    const loopMessages: ChatMessage[] = [
      {
        role: 'user',
        content: 'compare these',
        imageUrls: ['data:image/png;base64,AAA', 'data:image/png;base64,BBB'],
        audio: { data: 'QUJD', format: 'webm' },
      },
    ];

    await streamChatCompletion({
      preset: 'openrouter',
      apiKey: 'k',
      model: 'm',
      sessionId: 's',
      messages: loopMessages,
      onDelta: () => undefined,
    });

    const body = JSON.parse((fetchMock.mock.calls[0]?.[1] as RequestInit).body as string);
    expect(body.messages[0]).toEqual({
      role: 'user',
      content: [
        { type: 'text', text: 'compare these' },
        { type: 'image_url', image_url: { url: 'data:image/png;base64,AAA' } },
        { type: 'image_url', image_url: { url: 'data:image/png;base64,BBB' } },
        { type: 'input_audio', input_audio: { data: 'QUJD', format: 'webm' } },
      ],
    });
  });
});

describe('listModels', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  it('fetches and parses model ids from the preset models endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: [{ id: 'model-a' }, { id: 'model-b' }] }), {
        status: 200,
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const models = await listModels({ preset: 'opencode-go', apiKey: 'k', sessionId: 's' });

    expect(models).toEqual(['model-a', 'model-b']);
    const [url] = fetchMock.mock.calls[0] as [string];
    expect(url).toBe('https://opencode.ai/inference/go/v1/models');
  });

  it('maps a non-OK response to a connect-step error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 500 })));
    await expect(listModels({ preset: 'openrouter', apiKey: 'k' })).rejects.toMatchObject({
      step: 'connect',
    });
  });

  it('throws a settings error when the preset has no models endpoint', async () => {
    await expect(listModels({ preset: 'custom', apiKey: 'k' })).rejects.toMatchObject({
      step: 'settings',
    });
  });
});
