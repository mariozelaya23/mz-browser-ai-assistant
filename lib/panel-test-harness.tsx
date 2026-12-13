/**
 * Shared happy-dom harness for component tests that mount the real side panel
 * against a fake chrome.runtime port (stories 1.3, 1.4, 1.5, 3.3). Keeping the
 * port shape, mount, and composer helpers in one place prevents the test
 * harness from drifting away from the real message envelope.
 */

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import App from '@/entrypoints/sidepanel/App';

export type AnyMessage = { type: string; [key: string]: unknown };

export interface FakePort {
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

export interface FakePanel {
  port: FakePort;
  sent: AnyMessage[];
  messageListeners: Array<(message: unknown) => void>;
  disconnectListeners: Array<() => void>;
}

export function createFakePanel(): FakePanel {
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

/**
 * The chrome global shape the panel touches under test (runtime + settings).
 * `stored` seeds `chrome.storage.local.get` for settings-dependent UI.
 */
export function chromeStubFor(
  panel: FakePanel,
  stored: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    runtime: { connect: () => panel.port },
    storage: {
      local: {
        get: async () => stored,
        set: async () => undefined,
      },
    },
  };
}

/** happy-dom has no scroll layout; the transcript's auto-scroll becomes a no-op. */
export function installScrollIntoViewShim(): void {
  Object.assign(Element.prototype, { scrollIntoView: () => undefined });
}

const nativeTextAreaSetter = Object.getOwnPropertyDescriptor(
  window.HTMLTextAreaElement.prototype,
  'value',
)?.set;

export interface PanelHarness {
  fake: FakePanel;
  container: HTMLDivElement;
  root: Root | undefined;
  sessionId: string;
  mount(): Promise<void>;
  unmount(): void;
  deliver(message: AnyMessage): Promise<void>;
  typeDraft(text: string): Promise<void>;
  buttonByLabel(label: string): HTMLButtonElement;
  click(element: HTMLElement): Promise<void>;
}

export function createPanelHarness(): PanelHarness {
  const fake = createFakePanel();
  const container = document.createElement('div');
  const harness: PanelHarness = {
    fake,
    container,
    root: undefined,
    sessionId: '',
    async mount() {
      document.body.appendChild(container);
      await act(async () => {
        harness.root = createRoot(container);
        harness.root.render(<App />);
      });
      for (let i = fake.sent.length - 1; i >= 0; i -= 1) {
        const candidate = fake.sent[i];
        if (candidate && typeof candidate.sessionId === 'string') {
          harness.sessionId = candidate.sessionId;
          return;
        }
      }
      throw new Error('test setup: the panel never posted a sessionId');
    },
    unmount() {
      if (harness.root) {
        act(() => {
          harness.root?.unmount();
        });
        harness.root = undefined;
      }
      container.remove();
    },
    async deliver(message) {
      await act(async () => {
        for (const listener of [...fake.messageListeners]) {
          listener({ ...message, sessionId: harness.sessionId });
        }
      });
    },
    async typeDraft(text) {
      const textarea = container.querySelector('textarea');
      if (!textarea || !nativeTextAreaSetter) {
        throw new Error('test setup: no composer textarea');
      }
      await act(async () => {
        nativeTextAreaSetter.call(textarea, text);
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
      });
    },
    buttonByLabel(label) {
      const found = [...container.querySelectorAll('button')].find(
        (button) => button.textContent === label,
      );
      if (!found) {
        throw new Error(`test setup: no button labeled ${label}`);
      }
      return found;
    },
    async click(element) {
      await act(async () => {
        element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
    },
  };
  return harness;
}
