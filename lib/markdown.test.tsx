/**
 * @vitest-environment happy-dom
 */
// Vitest coverage for the sanitized Markdown renderer (story 1.5, E01-REQ-07):
// direct MarkdownContent renders (heading/list/em/code/pre/table), raw-HTML
// inertness (INV-3), unsafe-link inertness, and App integration — an http(s)
// link posts one `open_link` message while user bubbles stay literal text.

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/entrypoints/sidepanel/App';
import MarkdownContent from '@/entrypoints/sidepanel/MarkdownContent';

const RICH_MARKDOWN = [
  '# Heading',
  '',
  '- item one',
  '- item two',
  '',
  'Some *emphasis* and `inline code`.',
  '',
  '```',
  'fenced code',
  '```',
  '',
  '[a link](https://example.com/page)',
  '',
  '| a | b |',
  '| --- | --- |',
  '| 1 | 2 |',
].join('\n');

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
let root: Root;

async function render(element: React.ReactNode): Promise<void> {
  container = document.createElement('div');
  document.body.appendChild(container);
  await act(async () => {
    root = createRoot(container);
    root.render(element);
  });
}

async function click(element: HTMLElement): Promise<MouseEvent> {
  const event = new MouseEvent('click', { bubbles: true, cancelable: true });
  await act(async () => {
    element.dispatchEvent(event);
  });
  return event;
}

describe('MarkdownContent rendering (E01-REQ-07 RENDER)', () => {
  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    vi.unstubAllGlobals();
  });

  it('renders headings, lists, emphasis, code, pre, links, and tables', async () => {
    await render(<MarkdownContent content={RICH_MARKDOWN} onOpenLink={() => undefined} />);
    expect(container.querySelector('h1')?.textContent).toBe('Heading');
    expect(container.querySelectorAll('ul > li')).toHaveLength(2);
    expect(container.querySelector('em')?.textContent).toBe('emphasis');
    expect(container.querySelector('p > code')?.textContent).toBe('inline code');
    expect(container.querySelector('pre > code')?.textContent?.trim()).toBe('fenced code');
    const link = container.querySelector('a');
    expect(link?.getAttribute('href')).toBe('https://example.com/page');
    expect(link?.textContent).toBe('a link');
    expect(container.querySelector('table')).not.toBeNull();
    expect(container.querySelectorAll('td')).toHaveLength(2);
    expect(container.querySelector('.markdown-content')).not.toBeNull();
  });

  it('shows raw HTML as inert text with no injected element (INV-3)', async () => {
    const hostile = 'Before <script>alert(1)</script> <img src=x onerror=alert(1)> after';
    await render(<MarkdownContent content={hostile} onOpenLink={() => undefined} />);
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    // The markup is escaped and visible as text, not silently dropped.
    expect(container.textContent).toContain('<script>alert(1)</script>');
    expect(container.textContent).toContain('onerror=alert(1)');
  });

  it('renders unsafe links as inert spans with no anchor and no click action', async () => {
    const onOpenLink = vi.fn();
    const unsafe = '[bad](javascript:alert(1)) [data](data:text/plain,hi) [file](file:///C:)';
    await render(<MarkdownContent content={unsafe} onOpenLink={onOpenLink} />);
    expect(container.querySelector('a')).toBeNull();
    // Clicking the inert text posts nothing.
    const span = container.querySelector<HTMLElement>('.markdown-content span');
    if (!span) {
      throw new Error('test setup: no inert span rendered');
    }
    await click(span);
    expect(onOpenLink).not.toHaveBeenCalled();
  });

  it('clicking an http(s) link preventDefaults and routes to onOpenLink', async () => {
    const onOpenLink = vi.fn();
    await render(
      <MarkdownContent content="[a link](https://example.com/page)" onOpenLink={onOpenLink} />,
    );
    const link = container.querySelector('a');
    if (!link) {
      throw new Error('test setup: no anchor rendered');
    }
    const event = await click(link);
    expect(event.defaultPrevented).toBe(true);
    expect(onOpenLink).toHaveBeenCalledTimes(1);
    expect(onOpenLink).toHaveBeenCalledWith('https://example.com/page');
    // The anchor keeps href for copy/accessibility, but no navigation happened.
    expect(link.getAttribute('href')).toBe('https://example.com/page');
  });

  it('renders markdown images as their alt text without loading anything', async () => {
    await render(
      <MarkdownContent content="![a tracked pixel](https://tracker.example/pixel.gif)" onOpenLink={() => undefined} />,
    );
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('a')?.getAttribute('href')).toBeUndefined();
    expect(container.textContent).toContain('a tracked pixel');
  });
});

describe('App integration (E01-REQ-07 OPEN_LINK / USER_PLAIN)', () => {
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

  function sentOf(type: string): AnyMessage[] {
    return fake.sent.filter((message) => message.type === type);
  }

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    Object.assign(Element.prototype, { scrollIntoView: () => undefined });
    fake = createFakePort();
    sessionId = '';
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

  it('OPEN_LINK: clicking an http link in an assistant bubble posts open_link', async () => {
    await mountApp();
    await typeDraft('show me markdown');
    await click(buttonByLabel('Send'));
    await fromBackground({
      type: 'stream_chunk',
      delta: 'See [the docs](https://example.com/docs) for more.',
    });
    await fromBackground({ type: 'stream_end' });

    const assistantBubble = container.querySelector('.bubble.assistant');
    const link = assistantBubble?.querySelector('a');
    expect(link?.getAttribute('href')).toBe('https://example.com/docs');

    const event = await click(link as HTMLAnchorElement);
    expect(event.defaultPrevented).toBe(true);
    const opens = sentOf('open_link');
    expect(opens).toHaveLength(1);
    expect(opens[0]).toEqual({
      type: 'open_link',
      sessionId,
      url: 'https://example.com/docs',
    });
  });

  it('UNSAFE_LINK: a javascript: link in an assistant bubble posts nothing', async () => {
    await mountApp();
    await typeDraft('try to inject');
    await click(buttonByLabel('Send'));
    await fromBackground({
      type: 'stream_chunk',
      delta: 'Sneaky [bad](javascript:alert(1)) link.',
    });
    await fromBackground({ type: 'stream_end' });

    expect(container.querySelector('.bubble.assistant a')).toBeNull();
    // No click target exists, so no open_link can be posted by the renderer.
    expect(sentOf('open_link')).toHaveLength(0);
  });

  it('USER_PLAIN: a user bubble renders Markdown syntax exactly as typed', async () => {
    await mountApp();
    await typeDraft('# Heading\n\n- list\n\n**bold** and `code`');
    await click(buttonByLabel('Send'));
    await fromBackground({ type: 'stream_end' });

    const userBubble = container.querySelector('.bubble.user');
    expect(userBubble).not.toBeNull();
    expect(userBubble?.querySelector('h1, ul, strong, code, .markdown-content')).toBeNull();
    expect(userBubble?.querySelector('.bubble-content')?.textContent).toBe(
      '# Heading\n\n- list\n\n**bold** and `code`',
    );
  });
});
