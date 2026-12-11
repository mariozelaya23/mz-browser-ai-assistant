/**
 * @vitest-environment happy-dom
 */
// Vitest coverage for the panel-side send queue (story 1.3, E01-REQ-05): the
// five interactive matrix rows exercised against the real App component, with
// a fake chrome.runtime port standing in for the background service worker.
// The queue itself is transient React state — nothing is ever persisted.

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/entrypoints/sidepanel/App';

type AnyMessage = { type: string; [key: string]: unknown };

interface SentChatSend {
  type: 'chat_send';
  sessionId: string;
  history: Array<{ role: string; content: string }>;
  text: string;
  conversationId: string | null;
}

interface FakePort {
  name: string;
  onMessage: {
    addListener(listener: (message: unknown) => void): void;
    removeListener(listener: (message: unknown) => void): void;
  };
  onDisconnect: {
    addListener(listener: () => void): void;
    removeListener(listener: () => void): void;
  };
  postMessage(message: unknown): void;
  disconnect(): void;
}

function createFakePort(): {
  port: FakePort;
  sent: AnyMessage[];
  messageListeners: Array<(message: unknown) => void>;
  disconnectListeners: Array<() => void>;
} {
  const messageListeners: Array<(message: unknown) => void> = [];
  const disconnectListeners: Array<() => void> = [];
  const sent: AnyMessage[] = [];
  const port: FakePort = {
    name: 'chat',
    onMessage: {
      addListener: (listener) => messageListeners.push(listener),
      removeListener: (listener) => {
        const at = messageListeners.indexOf(listener);
        if (at >= 0) {
          messageListeners.splice(at, 1);
        }
      },
    },
    onDisconnect: {
      addListener: (listener) => disconnectListeners.push(listener),
      removeListener: (listener) => {
        const at = disconnectListeners.indexOf(listener);
        if (at >= 0) {
          disconnectListeners.splice(at, 1);
        }
      },
    },
    postMessage: (message) => {
      sent.push(message as AnyMessage);
    },
    disconnect: () => undefined,
  };
  return { port, sent, messageListeners, disconnectListeners };
}

const nativeTextAreaSetter = Object.getOwnPropertyDescriptor(
  window.HTMLTextAreaElement.prototype,
  'value',
)?.set;

let container: HTMLDivElement;
let root: Root;
let fake: ReturnType<typeof createFakePort>;
let sessionId: string;

async function mountApp(): Promise<void> {
  container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => {
    root = createRoot(container);
    root.render(<App />);
  });
  for (let i = fake.sent.length - 1; i >= 0; i -= 1) {
    const candidate = fake.sent[i];
    if (candidate && typeof candidate.sessionId === 'string') {
      sessionId = candidate.sessionId;
      return;
    }
  }
  throw new Error('test setup: the panel never posted a sessionId');
}

/** Delivers one background -> panel message to the mounted port listeners. */
async function fromBackground(message: AnyMessage): Promise<void> {
  await act(async () => {
    for (const listener of [...fake.messageListeners]) {
      listener({ ...message, sessionId });
    }
  });
}

async function typeDraft(text: string): Promise<void> {
  const textarea = container.querySelector('textarea');
  if (!textarea || !nativeTextAreaSetter) {
    throw new Error('test setup: no composer textarea');
  }
  await act(async () => {
    nativeTextAreaSetter.call(textarea, text);
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function buttonByLabel(label: string): HTMLButtonElement {
  const found = [...container.querySelectorAll('button')].find(
    (button) => button.textContent === label,
  );
  if (!found) {
    throw new Error(`test setup: no button labeled ${label}`);
  }
  return found;
}

async function click(element: HTMLElement): Promise<void> {
  await act(async () => {
    element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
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
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  // happy-dom has no scroll layout; the transcript's auto-scroll is a no-op.
  Object.assign(Element.prototype, { scrollIntoView: () => undefined });
  fake = createFakePort();
  vi.stubGlobal('chrome', {
    runtime: { connect: vi.fn(() => fake.port) },
    storage: {
      local: {
        get: vi.fn(async () => ({})),
        set: vi.fn(async () => undefined),
      },
    },
  });
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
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
    act(() => {
      root.unmount();
    });

    // The queued message was never sent to the background, so it could never be
    // persisted; the queue lived only in React state and is gone with the panel.
    expect(chatSends().map((send) => send.text)).toEqual(['first']);
  });

  it('SWITCH_CLEARS: a conversation switch empties the queue before dispatch', async () => {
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
    await typeDraft('queued b');
    await click(buttonByLabel('Send'));
    expect(queueTexts()).toEqual(['queued a', 'queued b']);

    // Race: the switch lands in the same batch as the turn end, before the
    // dispatch effect can consume the queue — the queue must be emptied.
    const select = container.querySelector('select');
    if (!select) {
      throw new Error('test setup: no conversation switcher');
    }
    await act(async () => {
      for (const listener of [...fake.messageListeners]) {
        listener({ type: 'stream_end', sessionId });
      }
      select.value = 'c2';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });

    expect(container.querySelector('.queue-strip')).toBeNull();
    expect(chatSends()).toHaveLength(1);
    // The switch is loading: sends stay blocked until it resolves.
    expect(buttonByLabel('Send').disabled).toBe(true);

    // The load resolves; nothing queued was ever dispatched into c2.
    await fromBackground({ type: 'conversation_loaded', conversationId: 'c2', messages: [] });
    expect(chatSends()).toHaveLength(1);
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
