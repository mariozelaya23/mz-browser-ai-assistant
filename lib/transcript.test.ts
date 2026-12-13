import { describe, expect, it } from 'vitest';
import { splitAssistantContent } from './transcript';

describe('splitAssistantContent', () => {
  it('separates action-log lines from the reply text', () => {
    const blocks = splitAssistantContent(
      'Looking into it.\n[Action] web_search → https://duckduckgo.com/?q=x — done: opened\n[Action] get_page →  — done: read\nHere is the answer.',
    );
    expect(blocks).toEqual([
      { kind: 'text', text: 'Looking into it.' },
      { kind: 'action', text: 'web_search → https://duckduckgo.com/?q=x — done: opened' },
      { kind: 'action', text: 'get_page →  — done: read' },
      { kind: 'text', text: 'Here is the answer.' },
    ]);
  });

  it('keeps a single text block for a plain reply', () => {
    expect(splitAssistantContent('Just an answer.')).toEqual([
      { kind: 'text', text: 'Just an answer.' },
    ]);
  });

  it('returns only action cards when the turn made no prose answer', () => {
    expect(splitAssistantContent('[Action] navigate → https://example.com — done: ok\n')).toEqual([
      { kind: 'action', text: 'navigate → https://example.com — done: ok' },
    ]);
  });

  it('ignores an empty or prefix-only action line', () => {
    expect(splitAssistantContent('[Action] \n')).toEqual([]);
  });

  it('only treats the exact prefix at line start as an action', () => {
    expect(splitAssistantContent('See [Action] in the middle.')).toEqual([
      { kind: 'text', text: 'See [Action] in the middle.' },
    ]);
  });
});
