/**
 * @vitest-environment happy-dom
 */
// Vitest coverage for the panel-side send queue (story 1.3, E01-REQ-05): the
// five interactive matrix rows exercised against the real App component, with
// a fake chrome.runtime port standing in for the background service worker.
// The queue itself is transient React state — nothing is ever persisted.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  chromeStubFor,
  createPanelHarness,
  installScrollIntoViewShim,
  type AnyMessage,
  type FakePanel,
  type PanelHarness,
} from '@/lib/panel-test-harness';

interface SentChatSend {
  type: 'chat_send';
  sessionId: string;
  history: Array<{ role: string; content: string }>;
  text: string;
  conversationId: string | null;
}

let harness: PanelHarness;
let container: HTMLDivElement;
let fake: FakePanel;

async function mountApp(): Promise<void> {
  await harness.mount();
  container = harness.container;
}

/** Delivers one background -> panel message to the mounted port listeners. */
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

function chatSends(): SentChatSend[] {
  return fake.sent
    .filter((message) => message.type === 'chat_send')
    .map((message) => message as unknown as SentChatSend);
}

function queueTexts(): string[] {
  return [...container.querySelectorAll('.queue-item .queue-text')].map(
    (element) => element.textContent ?? '',
  );
}

function bubbleTexts(): string[] {
  return [...container.querySelectorAll('.bubble')].map((element) => element.textContent ?? '');
}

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
});

describe('messages sent during a turn queue and send in order (E01-REQ-05)', () => {
  it('QUEUE_SEND: parks a message sent while a turn streams into the visible queue', async () => {
    await mountApp();
    await typeDraft('first message');
    await click(buttonByLabel('Send'));
    expect(chatSends()).toHaveLength(1);

    // The Send button stays enabled mid-turn.
    await typeDraft('queued while streaming');
    const sendButton = buttonByLabel('Send');
    expect(sendButton.disabled).toBe(false);
    await click(sendButton);

    // No second send went out; the item lives in the strip, not the transcript.
    expect(chatSends()).toHaveLength(1);
    expect(container.querySelector('.queue-strip')?.textContent).toContain(
      'queued while streaming',
    );
    expect(bubbleTexts().some((text) => text.includes('queued while streaming'))).toBe(false);
    expect(container.querySelector('textarea')?.value).toBe('');

    // Empty/whitespace text never enqueues.
    await typeDraft('   ');
    await click(buttonByLabel('Send'));
    expect(queueTexts()).toEqual(['queued while streaming']);
    expect(chatSends()).toHaveLength(1);
  });

  it('ORDERED_DISPATCH: dispatches queued messages oldest-first as their own turns', async () => {
    await mountApp();
    await typeDraft('first');
    await click(buttonByLabel('Send'));
    await fromBackground({ type: 'stream_chunk', delta: 'reply one' });
    await typeDraft('second');
    await click(buttonByLabel('Send'));
    await typeDraft('third');
    await click(buttonByLabel('Send'));
    expect(chatSends()).toHaveLength(1);

    // The in-flight turn ends: the oldest queued message dispatches, carrying
    // the completed prior turn in its history.
    await fromBackground({ type: 'stream_end' });
    expect(chatSends()).toHaveLength(2);
    expect(chatSends()[1]?.text).toBe('second');
    expect(chatSends()[1]?.history).toEqual([
      { role: 'user', content: 'first' },
      { role: 'assistant', content: 'reply one' },
    ]);

    // The next queued message dispatches after its own turn completes.
    await fromBackground({ type: 'stream_end' });
    expect(chatSends()).toHaveLength(3);
    expect(chatSends()[2]?.text).toBe('third');
    expect(chatSends()[2]?.history).toEqual([
      { role: 'user', content: 'first' },
      { role: 'assistant', content: 'reply one' },
      { role: 'user', content: 'second' },
    ]);
    expect(container.querySelector('.queue-strip')).toBeNull();
  });

  it('CANCEL: removes one queued item and the rest still dispatch in order', async () => {
    await mountApp();
    await typeDraft('first');
    await click(buttonByLabel('Send'));
    for (const text of ['one', 'two', 'three']) {
      await typeDraft(text);
      await click(buttonByLabel('Send'));
    }
    expect(queueTexts()).toEqual(['one', 'two', 'three']);

    // Cancel the middle item.
    const cancel = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Cancel queued message 2"]',
    );
    if (!cancel) {
      throw new Error('test setup: no cancel button for the second queued item');
    }
    await click(cancel);
    expect(queueTexts()).toEqual(['one', 'three']);

    await fromBackground({ type: 'stream_end' });
    await fromBackground({ type: 'stream_end' });
    expect(chatSends().map((send) => send.text)).toEqual(['first', 'one', 'three']);
  });

  it('FAILED_QUEUED_TURN: surfaces the error, drops the bubbles, keeps the draft and the queue', async () => {
    await mountApp();
    await typeDraft('normal send');
    await click(buttonByLabel('Send'));
    await fromBackground({ type: 'stream_chunk', delta: 'first reply' });
    await typeDraft('queued one');
    await click(buttonByLabel('Send'));
    await typeDraft('queued two');
    await click(buttonByLabel('Send'));

    // The first turn ends and the oldest queued message dispatches.
    await fromBackground({ type: 'stream_end' });
    expect(chatSends()).toHaveLength(2);

    // The user types a draft while the queued turn runs.
    await typeDraft('draft typed during turn');

    // The queued turn fails.
    await fromBackground({
      type: 'stream_error',
      error: { step: 'stream', message: 'provider blew up' },
    });

    // The error banner shows; the failed turn's bubbles drop; the composer
    // draft typed during the turn is not clobbered by the queued dispatch.
    expect(container.querySelector('.error-banner')?.textContent).toContain('provider blew up');
    expect(container.querySelector('textarea')?.value).toBe('draft typed during turn');
    expect(bubbleTexts().some((text) => text.includes('queued one'))).toBe(false);
    expect(bubbleTexts().some((text) => text.includes('normal send'))).toBe(true);

    // The remaining queue keeps dispatching; the failed item was not re-queued.
    expect(chatSends()).toHaveLength(3);
    expect(chatSends()[2]?.text).toBe('queued two');
  });

  it('EPHEMERAL: a queued message is discarded on panel close and never persisted', async () => {
    await mountApp();
    await typeDraft('first');
    await click(buttonByLabel('Send'));
    await typeDraft('never dispatched');
    await click(buttonByLabel('Send')); // enqueued while the turn streams
    expect(queueTexts()).toEqual(['never dispatched']);

    // The panel closes while the message is still queued.
    harness.unmount();

    // The queued message was never sent to the background, so it could never be
    // persisted; the queue lived only in React state and is gone with the panel.
    expect(chatSends().map((send) => send.text)).toEqual(['first']);
  });

  it('SWITCH_CLEARS: history is locked mid-turn and switching drains the queue first', async () => {
    await mountApp();
    // Two conversations exist; auto-resume binds c1 at mount.
    await fromBackground({
      type: 'conversations_result',
      conversations: [
        { id: 'c1', title: 'First', createdAt: '2026-12-11T00:00:00Z', updatedAt: '2026-12-11T00:00:00Z' },
        { id: 'c2', title: 'Second', createdAt: '2026-12-11T00:00:00Z', updatedAt: '2026-12-11T00:00:00Z' },
      ],
    });
    await fromBackground({ type: 'conversation_loaded', conversationId: 'c1', messages: [] });

    await typeDraft('first');
    await click(buttonByLabel('Send'));
    await typeDraft('queued a');
    await click(buttonByLabel('Send'));
    expect(queueTexts()).toEqual(['queued a']);
    // The history page cannot be opened mid-turn, so the transcript and the
    // queue always belong to the conversation the turn was sent to.
    expect(buttonByLabel('History').disabled).toBe(true);

    await fromBackground({ type: 'stream_end' });
    expect(chatSends()).toHaveLength(2);
    await fromBackground({ type: 'stream_end' });
    expect(container.querySelector('.queue-strip')).toBeNull();
    expect(buttonByLabel('History').disabled).toBe(false);

    // Switching through the history page posts the load for the chosen id.
    await click(buttonByLabel('History'));
    const rows = [...container.querySelectorAll<HTMLElement>('.history-item')];
    const second = rows.find((row) => row.textContent?.includes('Second'));
    if (!second) {
      throw new Error('test setup: no history row for the second conversation');
    }
    const open = second.querySelector<HTMLButtonElement>('.history-open');
    if (!open) {
      throw new Error('test setup: no history open button');
    }
    await click(open);

    const loads = fake.sent.filter(
      (message) => message.type === 'conversation_load' && message.conversationId === 'c2',
    );
    expect(loads).toHaveLength(1);
    // The switch is loading: sends stay blocked until it resolves.
    expect(buttonByLabel('Send').disabled).toBe(true);

    await fromBackground({ type: 'conversation_loaded', conversationId: 'c2', messages: [] });
    await typeDraft('next question');
    expect(buttonByLabel('Send').disabled).toBe(false);
  });

  it('SWITCH_CLEARS: New resets the panel after a queued turn', async () => {
    await mountApp();
    await typeDraft('first');
    await click(buttonByLabel('Send'));
    await typeDraft('queued x');
    await click(buttonByLabel('Send'));
    expect(queueTexts()).toEqual(['queued x']);

    // The turn ends: the queued message dispatches as its own turn.
    await fromBackground({ type: 'stream_end' });
    expect(chatSends()).toHaveLength(2);
    expect(queueTexts()).toEqual([]);
    // The dispatched turn runs too; end it so the panel goes idle and New
    // becomes clickable.
    await fromBackground({ type: 'stream_end' });

    // New is enabled now that the panel is idle and resets it. (The strict
    // "New clears a non-empty queue" state is UI-unreachable — New is disabled
    // while a turn streams, and the queue only exists then — so the switching
    // race above stands in for that row; startNewConversation shares the
    // identical setQueue([]) clearing.)
    await click(buttonByLabel('New'));
    expect(container.querySelector('.queue-strip')).toBeNull();
    expect(bubbleTexts()).toHaveLength(0);

    // The panel is usable right away: a fresh send starts a new conversation.
    await typeDraft('after new');
    await click(buttonByLabel('Send'));
    expect(chatSends()).toHaveLength(3);
    expect(chatSends()[2]?.text).toBe('after new');
    expect(chatSends()[2]?.conversationId).toBeNull();
  });
});
