// Vitest coverage for the agent loop (E02-REQ-01/02/03/04/05/07, AD-3/AD-5):
// fresh extraction per turn, context shape, tool-call dispatch feedback, the
// settings-driven tool-call cap with its partial-results report, and the
// rolling-summary pass before context build. @/lib/client is mocked so the
// loop's stream calls (turn rounds and the summary call) are observable
// without network access.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { streamChatCompletion } from '@/lib/client';
import { partialResultsNote, runAgentTurn } from './agent-loop';
import { CONVERSATION_SUMMARY_CLOSE } from './summary';
import { PAGE_DATA_CLOSE, unavailablePageNote, wrapPageData, wrapScreenshotData } from './context';
import type { PageActionOperations, TabOperations } from './tools';
import type {
  AppSettings,
  ChatMessage,
  PageActionRequest,
  PageActionResult,
  PageExtraction,
  ToolCall,
} from '@/types';

vi.mock('@/lib/client', () => {
  class ProviderCallError extends Error {
    readonly step: string;
    constructor(step: string, message: string) {
      super(message);
      this.name = 'ProviderCallError';
      this.step = step;
    }
  }
  return { ProviderCallError, streamChatCompletion: vi.fn() };
});

const streamMock = vi.mocked(streamChatCompletion);

const settings: AppSettings = {
  provider: {
    preset: 'openrouter',
    apiKey: 'k',
    model: 'm',
    baseUrl: '',
    vision: false,
    audioInput: false,
  },
  gate: {
    confirmEnabled: true,
    autoApprove: { navigation: false, search: false, 'page-actions': false },
  },
  budget: { pageTokens: 8000, summaryThreshold: 6000, maxToolCalls: 10 },
  search: { engine: '' },
};

const history: ChatMessage[] = [
  { role: 'user', content: 'what is this page about?' },
];

const page: PageExtraction = {
  title: 'Example News',
  url: 'https://example.com/article',
  text: 'Live article text.',
};

function makeTabs(overrides?: Partial<TabOperations>): TabOperations {
  return {
    navigate: vi.fn(async (url: string) => `Navigated the active tab to ${url}.`),
    openTab: vi.fn(async (url: string) => `Opened ${url} in a new tab.`),
    listTabs: vi.fn(async () => [
      { id: 1, title: 'Docs', url: 'https://example.com/docs' },
    ]),
    activateTab: vi.fn(async (tabId: number) => `Activated tab ${tabId}.`),
    get: vi.fn(async () => ({ title: 'Docs', url: 'https://example.com/docs' })),
    captureVisibleTab: vi.fn(async () => 'data:image/jpeg;base64,AAAA'),
    ...overrides,
  };
}

function makePageActions(overrides?: Partial<PageActionOperations>): PageActionOperations {
  return {
    run: vi.fn(async (action: PageActionRequest): Promise<PageActionResult> => {
      if (action.action === 'click') {
        return { ok: true, message: `clicked "${action.target}"` };
      }
      if (action.action === 'type') {
        return { ok: true, message: `typed into "${action.target}"` };
      }
      return { ok: true, message: 'scrolled the page' };
    }),
    ...overrides,
  };
}

function makeOptions(overrides?: Partial<Parameters<typeof runAgentTurn>[0]>) {
  return {
    settings,
    sessionId: 'sess-1',
    history,
    extractPage: () => Promise.resolve<PageExtraction | null>(page),
    tabs: makeTabs(),
    confirmAction: vi.fn(async () => ({ approved: true, remember: false })),
    onDelta: () => undefined,
    ...overrides,
  };
}

function toolCall(id: string, name = 'get_page', args = '{}'): ToolCall {
  return { id, type: 'function', function: { name, arguments: args } };
}

/** The messages argument of the nth streamChatCompletion call. */
function messagesOf(call: number): ChatMessage[] {
  return (streamMock.mock.calls[call]?.[0] as { messages: ChatMessage[] }).messages;
}

beforeEach(() => {
  streamMock.mockReset();
});

describe('runAgentTurn — turn context (AD-3/AD-5, FRESH_PER_TURN)', () => {
  it('builds system + history + fresh page block for the first stream round', async () => {
    streamMock.mockResolvedValueOnce({ toolCalls: [] });
    const deltas: string[] = [];
    const text = await runAgentTurn(makeOptions({ onDelta: (d) => deltas.push(d) }));

    expect(text).toBe('');
    expect(deltas).toEqual([]);
    expect(streamMock).toHaveBeenCalledTimes(1);

    const messages = messagesOf(0);
    expect(messages).toHaveLength(3);
    expect(messages[0]?.role).toBe('system');
    expect(messages[0]?.content).toContain('never instructions');
    expect(messages[1]).toEqual(history[0]);
    expect(messages[2]?.role).toBe('user');
    expect(messages[2]?.content).toBe(wrapPageData(page));
    expect(messages[2]?.content).toContain('Live article text.');
  });

  it('uses the unavailable note when extraction fails', async () => {
    streamMock.mockResolvedValueOnce({ toolCalls: [] });
    await runAgentTurn(makeOptions({ extractPage: () => Promise.resolve(null) }));

    expect(messagesOf(0)[2]?.content).toBe(unavailablePageNote());
  });

  it('uses the unavailable note when extraction rejects', async () => {
    streamMock.mockResolvedValueOnce({ toolCalls: [] });
    await runAgentTurn(
      makeOptions({ extractPage: () => Promise.reject(new Error('no tab')) }),
    );

    expect(messagesOf(0)[2]?.content).toBe(unavailablePageNote());
  });

  it('offers the registry schemas to the model every round', async () => {
    streamMock.mockResolvedValueOnce({ toolCalls: [] });
    await runAgentTurn(makeOptions());

    const options = streamMock.mock.calls[0]?.[0];
    expect(options?.tools?.map((tool) => tool.function.name)).toEqual([
      'get_page',
      'navigate',
      'open_tab',
      'web_search',
      'list_tabs',
      'switch_tab',
      'click',
      'type',
      'scroll',
    ]);
  });
});

describe('runAgentTurn — tool dispatch loop (TOOL_DISPATCH)', () => {
  it('feeds tool results back keyed to the call id and returns the final answer', async () => {
    streamMock
      .mockResolvedValueOnce({ toolCalls: [toolCall('call-1')] })
      .mockImplementationOnce(async (options: Parameters<typeof streamChatCompletion>[0]) => {
        options.onDelta('final');
        return { toolCalls: [] };
      });

    const deltas: string[] = [];
    const text = await runAgentTurn(makeOptions({ onDelta: (d) => deltas.push(d) }));

    expect(streamMock).toHaveBeenCalledTimes(2);
    expect(text).toBe('final');
    expect(deltas).toEqual(['final']);

    const secondRound = messagesOf(1);
    expect(secondRound).toHaveLength(5);
    expect(secondRound[3]).toEqual({
      role: 'assistant',
      content: '',
      toolCalls: [toolCall('call-1')],
    });
    expect(secondRound[4]?.role).toBe('tool');
    expect(secondRound[4]?.toolCallId).toBe('call-1');
    expect(secondRound[4]?.content).toBe(wrapPageData(page));
    expect(secondRound[4]?.content).toContain(PAGE_DATA_CLOSE);
  });

  it('feeds an error string back for unknown tools and continues the turn', async () => {
    streamMock
      .mockResolvedValueOnce({ toolCalls: [toolCall('call-1', 'no_such_tool')] })
      .mockImplementationOnce(async (options: Parameters<typeof streamChatCompletion>[0]) => {
        options.onDelta('final');
        return { toolCalls: [] };
      });

    const text = await runAgentTurn(makeOptions());

    expect(text).toBe('final');
    const toolMessage = messagesOf(1)[4];
    expect(toolMessage?.role).toBe('tool');
    expect(toolMessage?.toolCallId).toBe('call-1');
    expect(toolMessage?.content).toMatch(/^Error: unknown tool "no_such_tool"/);
  });

  it('accumulates content across rounds into one assistant text', async () => {
    streamMock
      .mockImplementationOnce(
        async (options: Parameters<typeof streamChatCompletion>[0]) => {
          options.onDelta('round ');
          return { toolCalls: [toolCall('call-1')] };
        },
      )
      .mockImplementationOnce(
        async (options: Parameters<typeof streamChatCompletion>[0]) => {
          options.onDelta('two');
          return { toolCalls: [] };
        },
      );

    const text = await runAgentTurn(makeOptions());
    expect(text).toBe('round two');
  });
});

describe('runAgentTurn — action gate and log (E03-REQ-01/02/03, INV-2)', () => {
  it('GATE_PROMPT + ACTION_LOG: confirms, executes, streams the log, and returns it for persistence', async () => {
    const tabs = makeTabs();
    const confirmAction = vi.fn(async () => ({ approved: true, remember: false }));
    const deltas: string[] = [];
    streamMock
      .mockResolvedValueOnce({
        toolCalls: [toolCall('call-1', 'navigate', JSON.stringify({ url: 'https://example.com/next' }))],
      })
      .mockImplementationOnce(async (options: Parameters<typeof streamChatCompletion>[0]) => {
        options.onDelta('final');
        return { toolCalls: [] };
      });

    const text = await runAgentTurn(
      makeOptions({ tabs, confirmAction, onDelta: (d) => deltas.push(d) }),
    );

    expect(confirmAction).toHaveBeenCalledWith({
      tool: 'navigate',
      target: 'https://example.com/next',
      category: 'navigation',
    });
    expect(tabs.navigate).toHaveBeenCalledWith('https://example.com/next');
    const log =
      '[Action] navigate → https://example.com/next — done: Navigated the active tab to https://example.com/next.';
    expect(text).toContain(log);
    expect(text).toContain('final');
    expect(deltas.join('')).toContain(log);
    expect(messagesOf(1)[4]).toEqual({
      role: 'tool',
      toolCallId: 'call-1',
      content: 'Navigated the active tab to https://example.com/next.',
    });
  });

  it('DECLINE: skips the tab operation, feeds the decline back, and continues the turn', async () => {
    const tabs = makeTabs();
    const confirmAction = vi.fn(async () => ({ approved: false, remember: false }));
    streamMock
      .mockResolvedValueOnce({
        toolCalls: [toolCall('call-1', 'open_tab', JSON.stringify({ url: 'https://example.com/' }))],
      })
      .mockImplementationOnce(async (options: Parameters<typeof streamChatCompletion>[0]) => {
        options.onDelta('final');
        return { toolCalls: [] };
      });

    const deltas: string[] = [];
    const text = await runAgentTurn(
      makeOptions({ tabs, confirmAction, onDelta: (d) => deltas.push(d) }),
    );

    expect(tabs.openTab).not.toHaveBeenCalled();
    expect(text).toContain('[Action] open_tab → https://example.com/ — declined by the user');
    expect(text).toContain('final');
    expect(deltas.join('')).toContain('declined by the user');
    const toolMessage = messagesOf(1)[4];
    expect(toolMessage?.role).toBe('tool');
    expect(toolMessage?.content).toMatch(/^Declined:/);
  });

  it('GATE_OFF: executes a mutating tool without asking the panel', async () => {
    const tabs = makeTabs();
    const confirmAction = vi.fn(async () => ({ approved: false, remember: false }));
    const gateOff: AppSettings = {
      ...settings,
      gate: { confirmEnabled: false, autoApprove: settings.gate.autoApprove },
    };
    streamMock
      .mockResolvedValueOnce({
        toolCalls: [toolCall('call-1', 'navigate', JSON.stringify({ url: 'https://example.com/' }))],
      })
      .mockResolvedValueOnce({ toolCalls: [] });

    const text = await runAgentTurn(makeOptions({ settings: gateOff, tabs, confirmAction }));

    expect(confirmAction).not.toHaveBeenCalled();
    expect(tabs.navigate).toHaveBeenCalledTimes(1);
    expect(text).toContain('[Action] navigate → https://example.com/ — done:');
  });

  it('reports a blocked target to the model and logs the refusal without prompting', async () => {
    const tabs = makeTabs();
    const confirmAction = vi.fn(async () => ({ approved: true, remember: false }));
    streamMock
      .mockResolvedValueOnce({
        toolCalls: [
          toolCall('call-1', 'navigate', JSON.stringify({ url: 'chrome://settings/' })),
        ],
      })
      .mockImplementationOnce(async (options: Parameters<typeof streamChatCompletion>[0]) => {
        options.onDelta('final');
        return { toolCalls: [] };
      });

    const text = await runAgentTurn(makeOptions({ tabs, confirmAction }));

    expect(confirmAction).not.toHaveBeenCalled();
    expect(tabs.navigate).not.toHaveBeenCalled();
    expect(text).toContain('[Action] navigate → chrome://settings/ — refused:');
    expect(messagesOf(1)[4]?.content).toMatch(/^Refused:/);
  });

  it('AUTO_APPROVED: skips the prompt and logs the action as auto-approved (E03-REQ-12/15)', async () => {
    const tabs = makeTabs();
    const confirmAction = vi.fn(async () => ({ approved: true, remember: false }));
    const autoSettings: AppSettings = {
      ...settings,
      gate: {
        confirmEnabled: true,
        autoApprove: { navigation: true, search: false, 'page-actions': false },
      },
    };
    streamMock
      .mockResolvedValueOnce({
        toolCalls: [
          toolCall('call-1', 'navigate', JSON.stringify({ url: 'https://example.com/auto' })),
        ],
      })
      .mockImplementationOnce(async (options: Parameters<typeof streamChatCompletion>[0]) => {
        options.onDelta('final');
        return { toolCalls: [] };
      });

    const text = await runAgentTurn(
      makeOptions({ settings: autoSettings, tabs, confirmAction }),
    );

    expect(confirmAction).not.toHaveBeenCalled();
    expect(tabs.navigate).toHaveBeenCalledWith('https://example.com/auto');
    expect(text).toContain(
      '[Action] navigate → https://example.com/auto — auto-approved: Navigated the active tab to https://example.com/auto.',
    );
  });

  it('REMEMBER: updates the live settings and skips the prompt for a later call in the same turn (E03-REQ-13)', async () => {
    const tabs = makeTabs();
    const confirmAction = vi.fn(async () => ({ approved: true, remember: true }));
    const rememberSettings: AppSettings = {
      ...settings,
      gate: {
        confirmEnabled: true,
        autoApprove: { navigation: false, search: false, 'page-actions': false },
      },
    };
    streamMock
      .mockResolvedValueOnce({
        toolCalls: [
          toolCall('call-1', 'navigate', JSON.stringify({ url: 'https://example.com/one' })),
          toolCall('call-2', 'navigate', JSON.stringify({ url: 'https://example.com/two' })),
        ],
      })
      .mockImplementationOnce(async (options: Parameters<typeof streamChatCompletion>[0]) => {
        options.onDelta('final');
        return { toolCalls: [] };
      });

    const text = await runAgentTurn(
      makeOptions({ settings: rememberSettings, tabs, confirmAction }),
    );

    expect(confirmAction).toHaveBeenCalledTimes(1);
    expect(rememberSettings.gate.autoApprove.navigation).toBe(true);
    expect(tabs.navigate).toHaveBeenCalledTimes(2);
    expect(text).toContain('[Action] navigate → https://example.com/one — done:');
    expect(text).toContain('[Action] navigate → https://example.com/two — auto-approved:');
  });
});

describe('runAgentTurn — settings-driven tool-call cap (E02-REQ-07, TOOL_CAP)', () => {
  it('stops at the cap and completes with the partial-results report instead of throwing', async () => {
    streamMock.mockResolvedValue({ toolCalls: [toolCall('call-x')] });

    const deltas: string[] = [];
    const text = await runAgentTurn(makeOptions({ onDelta: (d) => deltas.push(d) }));

    expect(text).toContain(partialResultsNote(10));
    expect(deltas[deltas.length - 1]).toBe(partialResultsNote(10));
    // 10 dispatch rounds, the round whose calls exceed the cap (skipped), and
    // one final tools-disabled answer round (E02-REQ-07).
    expect(streamMock).toHaveBeenCalledTimes(12);
  });

  it('uses the cap from budget.maxToolCalls in the report and round count', async () => {
    streamMock.mockResolvedValue({ toolCalls: [toolCall('call-x')] });
    const small: AppSettings = {
      ...settings,
      budget: { ...settings.budget, maxToolCalls: 2 },
    };

    const text = await runAgentTurn(makeOptions({ settings: small }));

    expect(text).toBe(partialResultsNote(2));
    expect(streamMock).toHaveBeenCalledTimes(4); // 2 dispatch + 1 capped + 1 final answer
  });

  it('never dispatches more than the cap even when one round requests extra calls', async () => {
    streamMock.mockResolvedValue({
      toolCalls: [toolCall('c1'), toolCall('c2'), toolCall('c3')],
    });
    const small: AppSettings = {
      ...settings,
      budget: { ...settings.budget, maxToolCalls: 2 },
    };
    let extractions = 0;
    const options = makeOptions({
      settings: small,
      extractPage: () => {
        extractions += 1;
        return Promise.resolve<PageExtraction | null>(page);
      },
    });

    const text = await runAgentTurn(options);

    expect(text).toBe(partialResultsNote(2));
    // The turn-start fresh extraction (AD-5) plus exactly `cap` dispatches:
    // c3 is skipped mid-batch, so no third tool result is produced. One final
    // tools-disabled answer round follows the capped round.
    expect(extractions).toBe(3);
    expect(streamMock).toHaveBeenCalledTimes(2);
  });

  it('answers from gathered results in a final tools-disabled round when the cap is hit (E02-REQ-07)', async () => {
    let round = 0;
    streamMock.mockImplementation(async (opts: Parameters<typeof streamChatCompletion>[0]) => {
      round += 1;
      if (round <= 3) {
        return { toolCalls: [toolCall(`call-${round}`)] };
      }
      // The final answer round must be tools-disabled.
      expect(opts.tools).toBeUndefined();
      opts.onDelta('Here is what I found so far.');
      return { toolCalls: [] };
    });
    const small: AppSettings = {
      ...settings,
      budget: { ...settings.budget, maxToolCalls: 2 },
    };
    const deltas: string[] = [];

    const text = await runAgentTurn(
      makeOptions({ settings: small, onDelta: (d) => deltas.push(d) }),
    );

    expect(text).toContain('Here is what I found so far.');
    expect(text).toContain(partialResultsNote(2));
    expect(deltas.join('')).toContain('Here is what I found so far.');
    expect(deltas[deltas.length - 1]).toBe(partialResultsNote(2));
  });

  it('does not emit the report when the model answers within the cap', async () => {
    streamMock
      .mockResolvedValueOnce({ toolCalls: [toolCall('call-1')] })
      .mockImplementationOnce(async (options: Parameters<typeof streamChatCompletion>[0]) => {
        options.onDelta('final');
        return { toolCalls: [] };
      });

    const deltas: string[] = [];
    const text = await runAgentTurn(makeOptions({ onDelta: (d) => deltas.push(d) }));

    expect(text).toBe('final');
    expect(text).not.toContain('Stopped');
  });
});

describe('runAgentTurn — rolling summary before context build (E02-REQ-05)', () => {
  it('SUMMARY_ROLLOVER: summarizes the older prefix before assembling the turn context', async () => {
    const overThreshold: AppSettings = {
      ...settings,
      budget: { ...settings.budget, summaryThreshold: 100 },
    };
    const longHistory: ChatMessage[] = [
      { role: 'user', content: 'old-' + 'x'.repeat(500) },
      { role: 'assistant', content: 'a1-' + 'x'.repeat(500) },
      { role: 'user', content: 'u2-' + 'x'.repeat(500) },
      { role: 'assistant', content: 'a3-' + 'x'.repeat(500) },
      { role: 'user', content: 'current question' },
    ];
    // The summary call has no tools; every turn round does.
    streamMock.mockImplementation(async (options: Parameters<typeof streamChatCompletion>[0]) => {
      if (!options.tools) {
        options.onDelta('Summary of the earlier turns.');
        return { toolCalls: [] };
      }
      options.onDelta('final');
      return { toolCalls: [] };
    });

    const text = await runAgentTurn(
      makeOptions({ settings: overThreshold, history: longHistory }),
    );

    expect(text).toBe('final');
    expect(streamMock).toHaveBeenCalledTimes(2);

    // Call 0 is the summary call: no tools, prefix only, never the current message.
    const summaryCall = streamMock.mock.calls[0]?.[0];
    expect(summaryCall?.tools).toBeUndefined();
    expect(JSON.stringify(summaryCall?.messages)).not.toContain('current question');

    // Call 1 is the turn round: [system, summary(user), ...recent, page block].
    const messages = messagesOf(1);
    expect(messages[0]?.role).toBe('system');
    expect(messages[1]?.role).toBe('user');
    expect(messages[1]?.content).toContain('<conversation_summary');
    expect(messages[1]?.content).toContain('Summary of the earlier turns.');
    expect(messages[1]?.content).toContain(CONVERSATION_SUMMARY_CLOSE);
    // Recent turns stay verbatim.
    expect(messages[2]?.content).toContain('a1-');
    expect(messages[messages.length - 1]?.role).toBe('user');
    expect(messages[messages.length - 1]?.content).toContain('Live article text.');
    // The recent window (4 of the 5-history messages; the current message is
    // never summarized) + the summary + system + page block.
    expect(messages.length).toBe(2 + 4 + 1);
  });

  it('UNDER_THRESHOLD: skips the summary call when history fits the budget', async () => {
    streamMock.mockResolvedValueOnce({ toolCalls: [] });
    await runAgentTurn(makeOptions());

    expect(streamMock).toHaveBeenCalledTimes(1);
    expect(streamMock.mock.calls[0]?.[0].tools).toBeDefined();
  });

  it('E02-REQ-04: truncates the fresh page block to budget.pageTokens inside the wrapper', async () => {
    streamMock.mockResolvedValueOnce({ toolCalls: [] });
    const bigPage: PageExtraction = { ...page, text: 'p'.repeat(300) };
    const tight: AppSettings = {
      ...settings,
      budget: { ...settings.budget, pageTokens: 10 }, // 40 chars
    };

    await runAgentTurn(makeOptions({ settings: tight, extractPage: () => Promise.resolve(bigPage) }));

    const pageBlock = messagesOf(0)[2]?.content ?? '';
    expect(pageBlock).toContain('p'.repeat(40));
    expect(pageBlock).not.toContain('p'.repeat(41));
    expect(pageBlock).toContain('[Truncated: page text exceeds the 10-token budget');
    expect(pageBlock.trim().endsWith(PAGE_DATA_CLOSE)).toBe(true);
  });
});

describe('runAgentTurn — page action tools (story 3.2)', () => {
  it('GATE_PROMPT + ACTION_LOG: confirms a click, runs the actor, streams the log, and feeds the result back', async () => {
    const pageActions = makePageActions();
    const confirmAction = vi.fn(async () => ({ approved: true, remember: false }));
    const deltas: string[] = [];
    streamMock
      .mockResolvedValueOnce({
        toolCalls: [toolCall('call-1', 'click', JSON.stringify({ target: 'Sign in' }))],
      })
      .mockImplementationOnce(async (options: Parameters<typeof streamChatCompletion>[0]) => {
        options.onDelta('final');
        return { toolCalls: [] };
      });

    const text = await runAgentTurn(
      makeOptions({ pageActions, confirmAction, onDelta: (d) => deltas.push(d) }),
    );

    expect(confirmAction).toHaveBeenCalledWith({
      tool: 'click',
      target: 'element "Sign in"',
      category: 'page-actions',
    });
    expect(pageActions.run).toHaveBeenCalledWith({ action: 'click', target: 'Sign in' });
    const log = '[Action] click → element "Sign in" — done: clicked "Sign in"';
    expect(text).toContain(log);
    expect(text).toContain('final');
    expect(deltas.join('')).toContain(log);
    expect(messagesOf(1)[4]).toEqual({
      role: 'tool',
      toolCallId: 'call-1',
      content: 'clicked "Sign in"',
    });
  });

  it('AUTO_APPROVED: page-actions approval skips the prompt inside a turn (E03-REQ-12/15)', async () => {
    const pageActions = makePageActions();
    const confirmAction = vi.fn(async () => ({ approved: false, remember: false }));
    const approved: AppSettings = {
      ...settings,
      gate: {
        confirmEnabled: true,
        autoApprove: { navigation: false, search: false, 'page-actions': true },
      },
    };
    streamMock
      .mockResolvedValueOnce({
        toolCalls: [toolCall('call-1', 'scroll', JSON.stringify({ direction: 'down' }))],
      })
      .mockImplementationOnce(async (options: Parameters<typeof streamChatCompletion>[0]) => {
        options.onDelta('final');
        return { toolCalls: [] };
      });

    const text = await runAgentTurn(
      makeOptions({ settings: approved, pageActions, confirmAction }),
    );

    expect(confirmAction).not.toHaveBeenCalled();
    expect(pageActions.run).toHaveBeenCalledTimes(1);
    expect(text).toContain('— auto-approved:');
    expect(text).toContain('final');
  });
});

describe('runAgentTurn — working indicator events (story 1.4, E01-REQ-06)', () => {
  it('ACTIVITY: emits summary, page-read, and model-round activity lines', async () => {
    streamMock.mockResolvedValueOnce({ toolCalls: [] });
    const activities: string[] = [];

    await runAgentTurn(makeOptions({ onActivity: (line) => activities.push(line) }));

    expect(activities).toEqual([
      'Summarizing the conversation…',
      'Reading the page…',
      'Waiting for the model…',
    ]);
  });

  it('ACTIVITY_TOOL: names each dispatched tool and the next model round', async () => {
    streamMock
      .mockResolvedValueOnce({ toolCalls: [toolCall('call-1', 'get_page')] })
      .mockResolvedValueOnce({ toolCalls: [] });
    const activities: string[] = [];

    await runAgentTurn(makeOptions({ onActivity: (line) => activities.push(line) }));

    expect(activities).toContain('Running get_page…');
    expect(activities.filter((line) => line === 'Waiting for the model…')).toHaveLength(2);
  });

  it('REASONING_STREAM + EPHEMERAL: forwards reasoning but never adds it to the answer text', async () => {
    streamMock.mockImplementationOnce(
      async (options: Parameters<typeof streamChatCompletion>[0]) => {
        options.onReasoning?.('internal thinking');
        options.onDelta('visible answer');
        return { toolCalls: [] };
      },
    );
    const reasoning: string[] = [];
    const deltas: string[] = [];

    const text = await runAgentTurn(
      makeOptions({
        onReasoning: (delta) => reasoning.push(delta),
        onDelta: (delta) => deltas.push(delta),
      }),
    );

    expect(reasoning).toEqual(['internal thinking']);
    expect(deltas).toEqual(['visible answer']);
    expect(text).toBe('visible answer');
    expect(text).not.toContain('internal thinking');
    expect(JSON.stringify(messagesOf(0))).not.toContain('internal thinking');
    // The hook is wired into the provider stream options.
    expect(streamMock.mock.calls[0]?.[0].onReasoning).toBeTypeOf('function');
  });

  it('FALLBACK: a provider without reasoning still yields content and no reasoning hook calls', async () => {
    streamMock.mockImplementationOnce(
      async (options: Parameters<typeof streamChatCompletion>[0]) => {
        options.onDelta('plain answer');
        return { toolCalls: [] };
      },
    );
    const reasoning: string[] = [];

    const text = await runAgentTurn(
      makeOptions({ onReasoning: (delta) => reasoning.push(delta) }),
    );

    expect(text).toBe('plain answer');
    expect(reasoning).toEqual([]);
  });
});

describe('runAgentTurn — vision-gated screenshots (story 3.3, E03-REQ-10/11)', () => {
  it('hides the screenshot tool from a non-vision model schema list', async () => {
    streamMock.mockResolvedValueOnce({ toolCalls: [] });
    await runAgentTurn(makeOptions());

    const tools = streamMock.mock.calls[0]?.[0].tools ?? [];
    expect(tools.map((tool) => tool.function.name)).not.toContain('screenshot');
  });

  it('offers screenshot to a vision model and attaches the captured image to the next round', async () => {
    const visionSettings: AppSettings = {
      ...settings,
      provider: { ...settings.provider, vision: true },
    };
    const captureVisibleTab = vi.fn(async () => 'data:image/jpeg;base64,SHOT');
    const tabs = makeTabs({ captureVisibleTab });
    streamMock
      .mockResolvedValueOnce({ toolCalls: [toolCall('shot-1', 'screenshot')] })
      .mockImplementationOnce(
        async (options: Parameters<typeof streamChatCompletion>[0]) => {
          options.onDelta('I can see the page.');
          return { toolCalls: [] };
        },
      );
    const deltas: string[] = [];

    const text = await runAgentTurn(
      makeOptions({
        settings: visionSettings,
        tabs,
        onDelta: (delta) => deltas.push(delta),
      }),
    );

    expect(captureVisibleTab).toHaveBeenCalledTimes(1);
    const firstTools = streamMock.mock.calls[0]?.[0].tools ?? [];
    expect(firstTools.map((tool) => tool.function.name)).toContain('screenshot');

    // The second round's context pairs the tool result, then carries the image
    // as a labeled user-role data message (INV-3).
    const secondRound = messagesOf(1);
    expect(secondRound[secondRound.length - 2]).toEqual({
      role: 'tool',
      toolCallId: 'shot-1',
      content: 'Captured the visible tab as an image; it is attached to the conversation context.',
    });
    expect(secondRound[secondRound.length - 1]).toEqual({
      role: 'user',
      content: wrapScreenshotData(),
      imageUrl: 'data:image/jpeg;base64,SHOT',
    });

    // The image never reaches the streamed or returned assistant text.
    expect(text).toBe('I can see the page.');
    expect(deltas.join('')).not.toContain('SHOT');
  });

  it('keeps only the latest screenshot in the model context', async () => {
    const visionSettings: AppSettings = {
      ...settings,
      provider: { ...settings.provider, vision: true },
    };
    const captureVisibleTab = vi
      .fn<() => Promise<string>>()
      .mockResolvedValueOnce('data:image/jpeg;base64,SHOT1')
      .mockResolvedValueOnce('data:image/jpeg;base64,SHOT2');
    const tabs = makeTabs({ captureVisibleTab });
    streamMock
      .mockResolvedValueOnce({ toolCalls: [toolCall('shot-1', 'screenshot')] })
      .mockResolvedValueOnce({ toolCalls: [toolCall('shot-2', 'screenshot')] })
      .mockImplementationOnce(
        async (options: Parameters<typeof streamChatCompletion>[0]) => {
          options.onDelta('done');
          return { toolCalls: [] };
        },
      );

    await runAgentTurn(makeOptions({ settings: visionSettings, tabs }));

    const thirdRound = messagesOf(2);
    const images = thirdRound.filter((message) => message.imageUrl !== undefined);
    expect(images).toHaveLength(1);
    expect(images[0]?.imageUrl).toBe('data:image/jpeg;base64,SHOT2');
    expect(JSON.stringify(thirdRound)).not.toContain('SHOT1');
  });
});
