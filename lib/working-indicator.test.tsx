/**
 * @vitest-environment happy-dom
 */
// Vitest coverage for the working indicator (story 1.4, E01-REQ-06): elapsed
// time, activity lines, streamed reasoning, the no-reasoning fallback, and the
// ephemeral hand-off at turn end. Rendered against the real App with a fake
// chrome.runtime port, modeled on lib/message-queue.test.tsx.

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

async function startTurn(): Promise<void> {
  await typeDraft('what is this page?');
  await click(buttonByLabel('Send'));
}

function workingIndicator(): Element | null {
  return container.querySelector('.working-indicator');
}

beforeEach(() => {
  harness = createPanelHarness();
  fake = harness.fake;
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  installScrollIntoViewShim();
  vi.stubGlobal('chrome', chromeStubFor(fake));
});

afterEach(() => {
  vi.useRealTimers();
  harness.unmount();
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
