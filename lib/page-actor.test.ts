/**
 * @vitest-environment happy-dom
 */
// Vitest coverage for the page actor (story 3.2, E03-REQ-07/08): text-first
// target resolution, visibility skipping, click/type/scroll dispatch, and the
// not-found negative path (no event dispatched, nothing mutated).

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { performPageAction } from './page-actor';

function setBody(html: string): void {
  document.body.innerHTML = html;
}

function firstElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) {
    throw new Error(`test setup: no element matches ${selector}`);
  }
  return element;
}

/** Replaces the window scroll methods with spies regardless of the DOM double. */
function stubWindowScroll(): { scrollBy: ReturnType<typeof vi.fn>; scrollTo: ReturnType<typeof vi.fn> } {
  const scrollBy = vi.fn();
  const scrollTo = vi.fn();
  Object.assign(window, { scrollBy, scrollTo });
  return { scrollBy, scrollTo };
}

function stubScrollIntoView(): ReturnType<typeof vi.fn> {
  const scrollIntoView = vi.fn();
  Object.assign(Element.prototype, { scrollIntoView });
  return scrollIntoView;
}

beforeEach(() => {
  setBody('');
});

describe('performPageAction — click (E03-REQ-07)', () => {
  it('resolves a link by its visible text and dispatches a click event', async () => {
    setBody('<nav><a href="/signin">Sign in</a></nav>');
    const link = firstElement<HTMLAnchorElement>('a');
    const onClick = vi.fn();
    link.addEventListener('click', onClick);

    const result = await performPageAction(document, { action: 'click', target: 'Sign in' });

    expect(result).toEqual({ ok: true, message: 'clicked "Sign in"' });
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('matches case-insensitively and ignores whitespace differences', async () => {
    setBody('<a href="/x">  Sign   In  </a>');
    const link = firstElement<HTMLAnchorElement>('a');
    const onClick = vi.fn();
    link.addEventListener('click', onClick);

    const result = await performPageAction(document, { action: 'click', target: 'sign in' });

    expect(result.ok).toBe(true);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('resolves an input by placeholder and a field by its associated label', async () => {
    setBody(
      '<form><input type="text" placeholder="Search jobs"><label for="email">Email</label><input id="email" type="email"></form>',
    );
    const search = firstElement<HTMLInputElement>('input[placeholder]');
    const email = firstElement<HTMLInputElement>('#email');
    const onSearch = vi.fn();
    const onEmail = vi.fn();
    search.addEventListener('input', onSearch);
    email.addEventListener('input', onEmail);

    await performPageAction(document, { action: 'type', target: 'Search jobs', value: 'hello' });
    await performPageAction(document, { action: 'type', target: 'Email', value: 'm@example.com' });

    expect(search.value).toBe('hello');
    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(email.value).toBe('m@example.com');
    expect(onEmail).toHaveBeenCalledTimes(1);
  });

  it('follows a wrapping label to the field it contains', async () => {
    setBody('<label>Notes <textarea></textarea></label>');
    const area = firstElement<HTMLTextAreaElement>('textarea');
    const onInput = vi.fn();
    area.addEventListener('input', onInput);

    const result = await performPageAction(document, {
      action: 'type',
      target: 'Notes',
      value: 'written',
    });

    expect(result.ok).toBe(true);
    expect(area.value).toBe('written');
    expect(onInput).toHaveBeenCalledTimes(1);
  });

  it('refuses to type into a hidden field behind a visible label', async () => {
    setBody('<label for="email">Email</label><input id="email" type="email" hidden>');
    const input = firstElement<HTMLInputElement>('#email');

    const result = await performPageAction(document, {
      action: 'type',
      target: 'Email',
      value: 'm@example.com',
    });

    expect(result.ok).toBe(false);
    expect(result.message).toContain('no visible element matches');
    expect(input.value).toBe('');
  });

  it('resolves a button by aria-label', async () => {
    setBody('<button aria-label="Accept cookies">OK</button>');
    const button = firstElement<HTMLButtonElement>('button');
    const onClick = vi.fn();
    button.addEventListener('click', onClick);

    const result = await performPageAction(document, { action: 'click', target: 'Accept cookies' });

    expect(result.ok).toBe(true);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('prefers an exact match over a prefix or contains match', async () => {
    setBody(
      '<a href="/now">Sign in now</a><a href="/exact">Sign in</a><a href="/please">please sign in</a>',
    );
    const exact = document.querySelectorAll<HTMLAnchorElement>('a')[1] as HTMLAnchorElement;
    const clicks: number[] = [];
    document.querySelectorAll('a').forEach((link, index) => {
      link.addEventListener('click', () => clicks.push(index));
    });

    const result = await performPageAction(document, { action: 'click', target: 'Sign in' });

    expect(result.ok).toBe(true);
    expect(clicks).toEqual([1]);
    expect(exact.textContent).toBe('Sign in');
  });

  it('prefers a prefix match over a contains match that comes first', async () => {
    setBody('<a href="/please">please sign in</a><a href="/prefix">Sign in now</a>');
    const clicks: number[] = [];
    document.querySelectorAll('a').forEach((link, index) => {
      link.addEventListener('click', () => clicks.push(index));
    });

    await performPageAction(document, { action: 'click', target: 'Sign in' });

    expect(clicks).toEqual([1]);
  });

  it('skips hidden, aria-hidden, and display/visibility-hidden elements', async () => {
    setBody(
      '<a href="#" hidden>Secret</a><a href="#" aria-hidden="true">Covered</a>' +
        '<a href="#" style="display:none">Gone</a><a href="#" style="visibility:hidden">Faint</a>' +
        '<a href="/real">Sign in</a>',
    );
    const real = document.querySelectorAll<HTMLAnchorElement>('a')[4] as HTMLAnchorElement;
    const onClick = vi.fn();
    real.addEventListener('click', onClick);

    for (const target of ['Secret', 'Covered', 'Gone', 'Faint']) {
      const result = await performPageAction(document, { action: 'click', target });
      expect(result.ok).toBe(false);
      expect(result.message).toContain('no visible element matches');
    }
    expect(onClick).not.toHaveBeenCalled();

    const visible = await performPageAction(document, { action: 'click', target: 'Sign in' });
    expect(visible.ok).toBe(true);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('skips elements inside hidden, aria-hidden, or collapsed ancestors', async () => {
    setBody(
      '<div hidden><a href="/a">Hidden nav</a></div>' +
        '<div aria-hidden="true"><a href="/b">Covered nav</a></div>' +
        '<div style="display:none"><a href="/c">Collapsed menu</a></div>' +
        '<div style="visibility:hidden"><a href="/d">Faint menu</a></div>' +
        '<a href="/real">Sign in</a>',
    );

    for (const target of ['Hidden nav', 'Covered nav', 'Collapsed menu', 'Faint menu']) {
      const result = await performPageAction(document, { action: 'click', target });
      expect(result.ok).toBe(false);
      expect(result.message).toContain('no visible element matches');
    }

    const visible = await performPageAction(document, { action: 'click', target: 'Sign in' });
    expect(visible.ok).toBe(true);
  });

  it('dispatches on the control, not a role-bearing wrapper, when both match exactly', async () => {
    setBody('<div role="navigation"><a href="/signin">Sign in</a></div>');
    const link = firstElement<HTMLAnchorElement>('a');
    let clicked: EventTarget | null = null;
    link.addEventListener('click', (event) => {
      clicked = event.target;
    });

    const result = await performPageAction(document, { action: 'click', target: 'Sign in' });

    expect(result.ok).toBe(true);
    expect(clicked).toBe(link);
  });

  it('TARGET_NOT_FOUND: dispatches nothing and names only the model-supplied target', async () => {
    setBody('<a href="/signin">Sign in</a>');
    const link = firstElement<HTMLAnchorElement>('a');
    const onClick = vi.fn();
    link.addEventListener('click', onClick);

    const result = await performPageAction(document, { action: 'click', target: 'Ghost link' });

    expect(result.ok).toBe(false);
    expect(result.message).toBe('no visible element matches "Ghost link"');
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe('performPageAction — type (E03-REQ-07)', () => {
  it('sets the value through the native setter and fires input and change events', async () => {
    setBody('<input type="text" placeholder="Search jobs">');
    const input = firstElement<HTMLInputElement>('input');
    const onInput = vi.fn();
    const onChange = vi.fn();
    input.addEventListener('input', onInput);
    input.addEventListener('change', onChange);

    const result = await performPageAction(document, {
      action: 'type',
      target: 'Search jobs',
      value: 'hello',
    });

    expect(result).toEqual({ ok: true, message: 'typed into "Search jobs"' });
    expect(input.value).toBe('hello');
    expect(onInput).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('replaces an existing value', async () => {
    setBody('<textarea placeholder="Notes">old text</textarea>');
    const area = firstElement<HTMLTextAreaElement>('textarea');

    await performPageAction(document, { action: 'type', target: 'Notes', value: 'new text' });

    expect(area.value).toBe('new text');
  });

  it('types into a contenteditable region', async () => {
    setBody('<div contenteditable="true">draft</div>');
    const editor = firstElement<HTMLDivElement>('div');
    const onInput = vi.fn();
    editor.addEventListener('input', onInput);

    const result = await performPageAction(document, {
      action: 'type',
      target: 'draft',
      value: 'final',
    });

    expect(result.ok).toBe(true);
    expect(editor.textContent).toBe('final');
    expect(onInput).toHaveBeenCalledTimes(1);
  });

  it('refuses a non-typeable element without changing it', async () => {
    setBody('<button>Send</button>');
    firstElement<HTMLButtonElement>('button');

    const result = await performPageAction(document, {
      action: 'type',
      target: 'Send',
      value: 'hello',
    });

    expect(result.ok).toBe(false);
    expect(result.message).toBe('"Send" is not a typeable element');
  });

  it('TARGET_NOT_FOUND: sets no value anywhere', async () => {
    setBody('<input type="text" placeholder="Search jobs">');
    const input = firstElement<HTMLInputElement>('input');

    const result = await performPageAction(document, {
      action: 'type',
      target: 'Missing field',
      value: 'hello',
    });

    expect(result.ok).toBe(false);
    expect(result.message).toBe('no visible element matches "Missing field"');
    expect(input.value).toBe('');
  });
});

describe('performPageAction — scroll (E03-REQ-08)', () => {
  it('scrolls the page down by the default amount', async () => {
    const { scrollBy } = stubWindowScroll();
    setBody('<p>page</p>');

    const result = await performPageAction(document, { action: 'scroll', direction: 'down' });

    expect(scrollBy).toHaveBeenCalledWith(0, 600);
    expect(result).toEqual({ ok: true, message: 'scrolled down by 600px' });
  });

  it('scrolls up by a negative delta and honors the requested amount', async () => {
    const { scrollBy } = stubWindowScroll();
    setBody('<p>page</p>');

    await performPageAction(document, { action: 'scroll', direction: 'up', amount: 300 });

    expect(scrollBy).toHaveBeenCalledWith(0, -300);
  });

  it('clamps the amount to 100-5000 pixels', async () => {
    const { scrollBy } = stubWindowScroll();
    setBody('<p>page</p>');

    await performPageAction(document, { action: 'scroll', direction: 'down', amount: 50 });
    expect(scrollBy).toHaveBeenLastCalledWith(0, 100);

    await performPageAction(document, { action: 'scroll', direction: 'down', amount: 99999 });
    expect(scrollBy).toHaveBeenLastCalledWith(0, 5000);
  });

  it('jumps to the top and the bottom', async () => {
    const { scrollTo } = stubWindowScroll();
    setBody('<p>page</p>');

    const top = await performPageAction(document, { action: 'scroll', direction: 'top' });
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    expect(top.ok).toBe(true);

    const bottom = await performPageAction(document, { action: 'scroll', direction: 'bottom' });
    expect(scrollTo).toHaveBeenCalledWith(0, expect.any(Number));
    expect(bottom.ok).toBe(true);
  });

  it('scrolls a named element into view when a target is given', async () => {
    const scrollIntoView = stubScrollIntoView();
    setBody('<div role="contentinfo">Footer</div>');
    const footer = firstElement<HTMLDivElement>('div[role]');

    const result = await performPageAction(document, {
      action: 'scroll',
      direction: 'down',
      target: 'Footer',
    });

    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center' });
    expect(footer.getAttribute('role')).toBe('contentinfo');
    expect(result).toEqual({ ok: true, message: 'scrolled "Footer" into view' });
  });

  it('TARGET_NOT_FOUND: scrolls nothing when the element is missing', async () => {
    const { scrollBy } = stubWindowScroll();
    const scrollIntoView = stubScrollIntoView();
    setBody('<p>page</p>');

    const result = await performPageAction(document, {
      action: 'scroll',
      direction: 'down',
      target: 'Missing footer',
    });

    expect(result.ok).toBe(false);
    expect(result.message).toBe('no visible element matches "Missing footer"');
    expect(scrollBy).not.toHaveBeenCalled();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });
});