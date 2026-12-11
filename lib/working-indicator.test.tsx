/**
 * @vitest-environment happy-dom
 */
// Vitest coverage for the working indicator (story 1.4, E01-REQ-06): elapsed
// time, activity lines, streamed reasoning, the no-reasoning fallback, and the
// ephemeral hand-off at turn end. Rendered against the real App with a fake
// chrome.runtime port, modeled on lib/message-queue.test.tsx.

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/entrypoints/sidepanel/App';

type AnyMessage = { type: string; [key: string]: unknown };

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
let root: Root | undefined;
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

async function startTurn(): Promise<void> {
  await typeDraft('what is this page?');
  await click(buttonByLabel('Send'));
}

function workingIndicator(): Element | null {
  return container.querySelector('.working-indicator');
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
  vi.useRealTimers();
  if (root) {
    act(() => {
      root?.unmount();
    });
  }
  container.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('working indicator while a turn runs (E01-REQ-06)', () => {
  it('ELAPSED: shows whole seconds that count up until the turn ends', async () => {
    vi.useFakeTimers();
    await mountApp();
    await startTurn();

    expect(container.querySelector('.working-elapsed')?.textContent).toBe('0s');
    await act(async () => {
      vi.advanceTimersByTime(3000);
    });
    expect(container.querySelector('.working-elapsed')?.textContent).toBe('3s');
    await act(async () => {
      vi.advanceTimersByTime(2000);
    });
    expect(container.querySelector('.working-elapsed')?.textContent).toBe('5s');

    await fromBackground({ type: 'stream_end' });
    expect(workingIndicator()).toBeNull();
  });

  it('ACTIVITY: names tool runs and a pending confirmation', async () => {
    await mountApp();
    await startTurn();
    expect(container.querySelector('.working-activity')).toBeNull();

    await fromBackground({
      type: 'stream_activity',
      activity: 'Waiting for confirmation (navigate)…',
    });
    expect(container.querySelector('.working-activity')?.textContent).toBe(
      'Waiting for confirmation (navigate)…',
    );

    await fromBackground({ type: 'stream_activity', activity: 'Running get_page…' });
    expect(container.querySelector('.working-activity')?.textContent).toBe('Running get_page…');
  });

  it('REASONING_STREAM + EPHEMERAL: streams reasoning into the working area only', async () => {
    await mountApp();
    await startTurn();
    expect(container.querySelector('.working-reasoning')).toBeNull();

    await fromBackground({ type: 'stream_reasoning', delta: 'I should ' });
    await fromBackground({ type: 'stream_reasoning', delta: 'read the page.' });
    expect(container.querySelector('.working-reasoning pre')?.textContent).toBe(
      'I should read the page.',
    );

    await fromBackground({ type: 'stream_chunk', delta: 'The answer.' });
    const assistant = container.querySelector('.bubble.assistant');
    expect(assistant?.textContent).toContain('The answer.');
    expect(assistant?.textContent).not.toContain('read the page.');

    await fromBackground({ type: 'stream_end' });
    expect(workingIndicator()).toBeNull();
    expect(container.querySelector('.working-reasoning')).toBeNull();
  });

  it('FALLBACK: no reasoning deltas still shows elapsed time and activity', async () => {
    await mountApp();
    await startTurn();
    await fromBackground({ type: 'stream_activity', activity: 'Reading the page…' });

    expect(container.querySelector('.working-elapsed')).not.toBeNull();
    expect(container.querySelector('.working-activity')?.textContent).toBe('Reading the page…');
    expect(container.querySelector('.working-reasoning')).toBeNull();
  });

  it('TEARDOWN: a stream error clears the working area', async () => {
    await mountApp();
    await startTurn();
    await fromBackground({ type: 'stream_reasoning', delta: 'thinking' });
    expect(workingIndicator()).not.toBeNull();

    await fromBackground({
      type: 'stream_error',
      error: { step: 'stream', message: 'provider blew up' },
    });

    expect(workingIndicator()).toBeNull();
    expect(container.querySelector('.working-reasoning')).toBeNull();
  });

  it('TEARDOWN: a port disconnect clears the working area', async () => {
    await mountApp();
    await startTurn();
    await fromBackground({ type: 'stream_reasoning', delta: 'thinking' });
    expect(workingIndicator()).not.toBeNull();

    await act(async () => {
      for (const listener of [...fake.disconnectListeners]) {
        listener();
      }
    });

    expect(workingIndicator()).toBeNull();
    expect(container.querySelector('.working-reasoning')).toBeNull();
  });
});
