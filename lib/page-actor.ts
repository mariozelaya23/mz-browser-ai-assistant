// Page actor (CAP-3, story 3.2): pure DOM functions that resolve text-described
// targets and dispatch synthetic click/type/scroll events. The model only sees
// page innerText, so resolution matches visible text, labels, and placeholders —
// exact match > prefix > contains, first visible match in document order.
// Visibility is attribute/style-based so a DOM test double can exercise it;
// geometry checks are deferred. Imported by the content script and unit-tested
// under happy-dom (dev-only; the runtime bundle is unchanged).

import type { PageActionRequest, PageActionResult } from '@/types';

/** Interactive-ish elements a text target may resolve to (design note). */
const CANDIDATE_SELECTOR =
  'a, button, input, select, textarea, summary, label, [role], [onclick], [contenteditable]';

/** Default and clamped range for window scroll amounts in pixels (E03-REQ-08). */
const SCROLL_DEFAULT_PX = 600;
const SCROLL_MIN_PX = 100;
const SCROLL_MAX_PX = 5000;

/** Match quality: exact > prefix > contains; lower is better. */
type MatchPriority = 0 | 1 | 2;

/**
 * Performs one page action against the given document and returns its outcome.
 * Resolves nothing and dispatches nothing when no visible element matches the
 * target: the caller receives `ok: false` with a not-found message naming only
 * the model-supplied target text (AD-3).
 */
export async function performPageAction(
  root: Document,
  action: PageActionRequest,
): Promise<PageActionResult> {
  switch (action.action) {
    case 'click':
      return clickElement(root, action.target);
    case 'type':
      return typeIntoElement(root, action.target, action.value);
    case 'scroll':
      return scrollPage(root, action);
  }
}

function clickElement(root: Document, target: string): PageActionResult {
  const element = resolveTarget(root, target);
  if (!element) {
    return { ok: false, message: `no visible element matches "${target}"` };
  }
  focusElement(element);
  element.dispatchEvent(
    new MouseEvent('click', { bubbles: true, cancelable: true, view: root.defaultView ?? undefined }),
  );
  return { ok: true, message: `clicked "${target}"` };
}

function typeIntoElement(root: Document, target: string, value: string): PageActionResult {
  const resolved = resolveTarget(root, target);
  if (!resolved) {
    return { ok: false, message: `no visible element matches "${target}"` };
  }
  const element = resolveTypeControl(root, resolved);
  if (!isVisibleElement(element)) {
    return { ok: false, message: `no visible element matches "${target}"` };
  }
  if (isContentEditable(element)) {
    focusElement(element);
    element.textContent = value;
    element.dispatchEvent(new Event('input', { bubbles: true }));
    return { ok: true, message: `typed into "${target}"` };
  }
  if (!(element instanceof HTMLInputElement) && !(element instanceof HTMLTextAreaElement)) {
    return { ok: false, message: `"${target}" is not a typeable element` };
  }
  focusElement(element);
  // The prototype value setter keeps framework value trackers (React) in sync.
  const proto = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (setter) {
    setter.call(element, value);
  } else {
    element.value = value;
  }
  element.dispatchEvent(new Event('input', { bubbles: true }));
  element.dispatchEvent(new Event('change', { bubbles: true }));
  return { ok: true, message: `typed into "${target}"` };
}

function scrollPage(
  root: Document,
  action: Extract<PageActionRequest, { action: 'scroll' }>,
): PageActionResult {
  if (action.target) {
    const element = resolveTarget(root, action.target);
    if (!element) {
      return { ok: false, message: `no visible element matches "${action.target}"` };
    }
    element.scrollIntoView({ block: 'center' });
    return { ok: true, message: `scrolled "${action.target}" into view` };
  }

  const view = root.defaultView;
  if (!view) {
    return { ok: false, message: 'the page cannot be scrolled in this context' };
  }
  if (action.direction === 'top') {
    view.scrollTo(0, 0);
    return { ok: true, message: 'scrolled to the top of the page' };
  }
  if (action.direction === 'bottom') {
    const documentHeight = (root.documentElement?.scrollHeight ?? 0) || (root.body?.scrollHeight ?? 0);
    view.scrollTo(0, Math.max(0, documentHeight - view.innerHeight));
    return { ok: true, message: 'scrolled to the bottom of the page' };
  }
  const amount = clampScrollAmount(action.amount);
  view.scrollBy(0, action.direction === 'up' ? -amount : amount);
  return { ok: true, message: `scrolled ${action.direction} by ${amount}px` };
}

/** Clamps a requested scroll amount to the 100-5000px range (default 600). */
export function clampScrollAmount(amount: number | undefined): number {
  const requested = typeof amount === 'number' && Number.isFinite(amount) ? amount : SCROLL_DEFAULT_PX;
  return Math.min(SCROLL_MAX_PX, Math.max(SCROLL_MIN_PX, requested));
}

function focusElement(element: Element): void {
  if (element instanceof HTMLElement) {
    try {
      element.focus();
    } catch {
      // Focus failure must not block the action.
    }
  }
}

/**
 * A `<label>` matched by its text is not typeable itself: follow its
 * association (label[for] or a nested control) to the field it labels.
 */
function resolveTypeControl(root: Document, element: Element): Element {
  if (element instanceof HTMLLabelElement) {
    const forId = element.getAttribute('for');
    const control = forId ? root.getElementById(forId) : null;
    if (control) {
      return control;
    }
    const nested = element.querySelector('input, select, textarea, [contenteditable]');
    if (nested) {
      return nested;
    }
  }
  return element;
}

function isContentEditable(element: Element): boolean {
  if (element instanceof HTMLElement && element.isContentEditable === true) {
    return true;
  }
  const value = element.getAttribute('contenteditable');
  return value === '' || value === 'true';
}

/**
 * Visibility so the DOM test double can exercise it: the element or any
 * ancestor carrying hidden/aria-hidden or display:none / visibility:hidden
 * (inline style first, computed style as the real-DOM secondary). Geometry
 * checks are deferred.
 */
function isVisibleElement(element: Element): boolean {
  for (let node: Element | null = element; node !== null; node = node.parentElement) {
    if (node.hasAttribute('hidden') || node.getAttribute('aria-hidden') === 'true') {
      return false;
    }
    if (node instanceof HTMLElement) {
      const inline = node.style;
      if (inline.display === 'none' || inline.visibility === 'hidden') {
        return false;
      }
    }
    const view = node.ownerDocument?.defaultView;
    const computed =
      view && typeof view.getComputedStyle === 'function' ? view.getComputedStyle(node) : null;
    if (computed && (computed.display === 'none' || computed.visibility === 'hidden')) {
      return false;
    }
  }
  return true;
}

/** Normalizes visible text for matching: collapsed whitespace, lowercase. */
function normalizeText(value: string): string {
  return value.replace(/\s+/g, ' ').trim().toLowerCase();
}

/**
 * Candidate search texts: textContent, aria-label, placeholder, associated
 * label text, and title — all normalized.
 */
function candidateTexts(element: Element, labelFor: Map<string, string>): string[] {
  const texts: string[] = [];
  const textContent = normalizeText(element.textContent ?? '');
  if (textContent) {
    texts.push(textContent);
  }
  for (const attribute of ['aria-label', 'placeholder', 'title']) {
    const value = element.getAttribute(attribute);
    if (value && value.trim()) {
      texts.push(normalizeText(value));
    }
  }
  const id = element.id;
  if (id && labelFor.has(id)) {
    texts.push(labelFor.get(id) as string);
  }
  const wrappingLabel = element.closest('label');
  if (wrappingLabel) {
    const labelText = normalizeText(wrappingLabel.textContent ?? '');
    if (labelText) {
      texts.push(labelText);
    }
  }
  return texts;
}

/** Maps label[for] ids to their normalized label text. */
function collectLabelFor(root: Document): Map<string, string> {
  const labelFor = new Map<string, string>();
  for (const label of root.querySelectorAll('label[for]')) {
    const forId = label.getAttribute('for');
    const text = normalizeText(label.textContent ?? '');
    if (forId && text) {
      labelFor.set(forId, text);
    }
  }
  return labelFor;
}

/** Best match quality for the target across the candidate's texts, or null. */
function matchPriority(target: string, texts: string[]): MatchPriority | null {
  let best: MatchPriority | null = null;
  for (const text of texts) {
    if (text === target) {
      return 0;
    }
    if (text.startsWith(target)) {
      // A prefix match upgrades a contains match; exact matches return above.
      best = 1;
    } else if (text.includes(target) && best === null) {
      best = 2;
    }
  }
  return best;
}

/**
 * Resolves a text-described target to a visible candidate: exact matches win
 * over prefix and contains matches, and among exact matches the deepest one
 * wins, so a role-bearing wrapper never shadows the control inside it. Ties
 * and weaker matches fall back to document order.
 */
function resolveTarget(root: Document, target: string): Element | null {
  const normalized = normalizeText(target);
  if (!normalized) {
    return null;
  }
  const labelFor = collectLabelFor(root);
  let best: { element: Element; priority: MatchPriority } | null = null;
  let exact: { element: Element; depth: number } | null = null;
  for (const element of root.querySelectorAll(CANDIDATE_SELECTOR)) {
    if (!isVisibleElement(element)) {
      continue;
    }
    const priority = matchPriority(normalized, candidateTexts(element, labelFor));
    if (priority === null) {
      continue;
    }
    if (priority === 0) {
      const depth = elementDepth(element);
      if (!exact || depth > exact.depth) {
        exact = { element, depth };
      }
      continue;
    }
    if (!best || priority < best.priority) {
      best = { element, priority };
    }
  }
  return exact?.element ?? best?.element ?? null;
}

/** Distance from the document element; deeper means more specific. */
function elementDepth(element: Element): number {
  let depth = 0;
  let node: Element | null = element;
  while (node !== null) {
    depth += 1;
    node = node.parentElement;
  }
  return depth;
}
