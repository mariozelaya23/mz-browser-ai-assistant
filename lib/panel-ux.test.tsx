/**
 * @vitest-environment happy-dom
 */
// Vitest coverage for the Phase 6 panel UX: the stop button, copy-response
// button, conversation history page (open/delete), the composer model chip,
// and segmented action/reply rendering. Rendered against the real App with a
// fake chrome.runtime port, like the queue and working-indicator suites.

import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  chromeStubFor,
  createPanelHarness,
  installScrollIntoViewShim,
  type AnyMessage,
  type FakePanel,
  type PanelHarness,
} from '@/lib/panel-test-harness';

let harness: PanelHarness;
let container: HTMLDivElement;
let fake: FakePanel;

async function mountApp(): Promise<void> {
  await harness.mount();
  container = harness.container;
}

async function fromBackground(message: AnyMessage): Promise<void> {
  await harness.deliver(message);
}

async function typeDraft(text: string): Promise<void> {
  await harness.typeDraft(text);
}

function buttonByLabel(label: string): HTMLButtonElement {
  return harness.buttonByLabel(label);
}

async function click(element: HTMLElement): Promise<void> {
  await harness.click(element);
}

function sentOf(type: string): AnyMessage[] {
  return fake.sent.filter((message) => message.type === type);
}

const CONVERSATIONS = [
  {
    id: 'c1',
    title: 'First conversation',
    createdAt: '2026-12-11T00:00:00Z',
    updatedAt: '2026-12-12T00:00:00Z',
  },
  {
    id: 'c2',
    title: 'Second conversation',
    createdAt: '2026-12-11T00:00:00Z',
    updatedAt: '2026-12-11T00:00:00Z',
  },
];

beforeEach(() => {
  harness = createPanelHarness();
  fake = harness.fake;
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  installScrollIntoViewShim();
  vi.stubGlobal('chrome', chromeStubFor(fake));
});

afterEach(() => {
  harness.unmount();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, 'clipboard');
});

describe('stop button (Phase 6)', () => {
  it('STOP: posts chat_cancel and keeps the partial reply after stream_cancelled', async () => {
    await mountApp();
    await typeDraft('slow question');
    await click(buttonByLabel('Send'));
    await fromBackground({ type: 'stream_chunk', delta: 'partial answer' });

    const stop = container.querySelector<HTMLButtonElement>('.stop-button');
    expect(stop).not.toBeNull();
    await click(stop as HTMLButtonElement);
    expect(sentOf('chat_cancel')).toEqual([
      { type: 'chat_cancel', sessionId: harness.sessionId },
    ]);
    expect(container.querySelector('.stop-button')?.textContent).toBe('Stopping…');

    await fromBackground({ type: 'stream_cancelled' });
    expect(container.querySelector('.working-indicator')).toBeNull();
    expect(container.querySelector('.stop-button')).toBeNull();
    expect(container.querySelector('.bubble.assistant')?.textContent).toContain(
      'partial answer',
    );

    await typeDraft('next question');
    expect(buttonByLabel('Send').disabled).toBe(false);
  });

  it('STOP_EARLY: shows the stopped note when no token arrived before the stop', async () => {
    await mountApp();
    await typeDraft('stop immediately');
    await click(buttonByLabel('Send'));
    await click(container.querySelector<HTMLButtonElement>('.stop-button') as HTMLButtonElement);
    await fromBackground({ type: 'stream_cancelled' });

    expect(container.querySelector('.bubble.assistant')?.textContent).toContain(
      'Stopped before a reply was received.',
    );
    expect(container.querySelector('.working-indicator')).toBeNull();
  });
});

describe('copy response button (Phase 6 follow-up)', () => {
  it('COPY: copies only the final report block at the bottom and confirms with Copied', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    await mountApp();
    await typeDraft('say something');
    await click(buttonByLabel('Send'));
    await fromBackground({
      type: 'stream_chunk',
      delta:
        'Let me search for that.\n[Action] navigate → https://example.com — done: ok\nThe answer.',
    });
    await fromBackground({ type: 'stream_end' });

    // The copy control lives under the turn, not above it.
    expect(container.querySelector('.assistant-toolbar')).toBeNull();
    const footer = container.querySelector('.assistant-footer');
    expect(footer).not.toBeNull();
    const copy = footer?.querySelector<HTMLButtonElement>('.copy-button');
    expect(copy?.textContent).toBe('Copy');
    await click(copy as HTMLButtonElement);

    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledWith('The answer.');
    expect(footer?.querySelector('.copy-button')?.textContent).toBe('Copied');

    // Completion time, duration, and approximate output rate sit beside it.
    const meta = footer?.querySelector('.assistant-meta')?.textContent ?? '';
    expect(meta).toMatch(/^\d{2}:\d{2} · /);
    expect(meta).toContain('t/s');
  });
});

describe('conversation history page (Phase 6)', () => {
  beforeEach(async () => {
    await mountApp();
    await fromBackground({ type: 'conversations_result', conversations: CONVERSATIONS });
    await fromBackground({ type: 'conversation_loaded', conversationId: 'c1', messages: [] });
  });

  it('HISTORY: lists stored conversations with titles and dates', async () => {
    await click(buttonByLabel('History'));
    const titles = [...container.querySelectorAll('.history-title')].map(
      (element) => element.textContent,
    );
    expect(titles).toEqual(['First conversation', 'Second conversation']);
    expect(container.querySelectorAll('.history-date')).toHaveLength(2);
  });

  it('OPEN: choosing a conversation posts the load and returns to the chat', async () => {
    await click(buttonByLabel('History'));
    const rows = [...container.querySelectorAll<HTMLElement>('.history-item')];
    const second = rows.find((row) => row.textContent?.includes('Second conversation'));
    const open = second?.querySelector<HTMLButtonElement>('.history-open');
    await click(open as HTMLButtonElement);

    expect(
      sentOf('conversation_load').some((message) => message.conversationId === 'c2'),
    ).toBe(true);
    expect(container.querySelector('.message-list')).not.toBeNull();
    expect(container.querySelector('.history-list')).toBeNull();
  });

  it('DELETE: asks for confirmation, posts conversation_delete, and refreshes the list', async () => {
    await click(buttonByLabel('History'));
    await click(
      container.querySelector<HTMLButtonElement>(
        'button[aria-label="Delete conversation First conversation"]',
      ) as HTMLButtonElement,
    );

    const row = [...container.querySelectorAll<HTMLElement>('.history-item')].find((item) =>
      item.textContent?.includes('First conversation'),
    );
    const confirm = [...(row?.querySelectorAll<HTMLButtonElement>('button') ?? [])].find(
      (button) => button.textContent === 'Delete' && !button.getAttribute('aria-label'),
    );
    await click(confirm as HTMLButtonElement);

    expect(sentOf('conversation_delete')).toEqual([
      {
        type: 'conversation_delete',
        sessionId: harness.sessionId,
        conversationId: 'c1',
      },
    ]);

    await fromBackground({ type: 'conversation_deleted', conversationId: 'c1' });
    await fromBackground({ type: 'conversations_result', conversations: [CONVERSATIONS[1]] });
    expect(container.querySelectorAll('.history-item')).toHaveLength(1);
    // The deleted conversation was the open one: the panel reset to a new chat.
    expect(
      sentOf('conversations_list').length,
    ).toBeGreaterThan(1);
  });
});

describe('composer model chip (Phase 6)', () => {
  it('MODEL: shows the provider and selected model under the composer', async () => {
    vi.stubGlobal(
      'chrome',
      chromeStubFor(fake, {
        'provider.preset': 'openrouter',
        'provider.model': 'gpt-test-model',
      }),
    );
    await mountApp();
    await act(async () => {
      await Promise.resolve();
    });
    expect(container.querySelector('.model-chip')?.textContent).toBe(
      'OpenRouter · gpt-test-model',
    );
  });
});

describe('segmented assistant rendering (Phase 6)', () => {
  it('REASONING: keeps the finished turn reasoning in a separate card', async () => {
    await mountApp();
    await typeDraft('think first');
    await click(buttonByLabel('Send'));
    await fromBackground({ type: 'stream_reasoning', delta: 'Considering the page. ' });
    await fromBackground({ type: 'stream_reasoning', delta: 'Found the answer.' });
    await fromBackground({ type: 'stream_chunk', delta: 'The answer.' });
    await fromBackground({ type: 'stream_end' });

    const card = container.querySelector('.finished-reasoning');
    expect(card?.textContent).toContain('Considering the page. Found the answer.');
    expect(container.querySelector('.bubble.assistant')?.textContent).not.toContain(
      'Considering the page',
    );
  });

  it('SEGMENTS: renders action lines as cards and the reply as a separate bubble', async () => {
    await mountApp();
    await typeDraft('navigate then answer');
    await click(buttonByLabel('Send'));
    await fromBackground({
      type: 'stream_chunk',
      delta: '[Action] navigate → https://example.com — done: ok\nHere is the reply.',
    });
    await fromBackground({ type: 'stream_end' });

    expect(container.querySelectorAll('.action-card')).toHaveLength(1);
    expect(container.querySelector('.action-line')?.textContent).toContain('navigate');
    const reply = container.querySelector('.bubble.assistant');
    expect(reply?.textContent).toContain('Here is the reply.');
    expect(reply?.textContent).not.toContain('[Action]');
  });
});
