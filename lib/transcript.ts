// Assistant transcript segmentation (Phase 6, 2026-12-13): the agent loop
// streams action-log lines into the assistant text as `[Action] …` lines, so a
// finished turn is rendered as separate action cards and reply text blocks
// (Kilo Code-style). The stored content stays one raw string (AD-6), and the
// parser works on already-persisted messages too.

export interface AssistantBlock {
  kind: 'action' | 'text';
  /** Action line without the `[Action] ` prefix, or the trimmed text segment. */
  text: string;
}

export const ACTION_LOG_PREFIX = '[Action] ';

/** Splits one assistant message into action cards and reply text segments. */
export function splitAssistantContent(content: string): AssistantBlock[] {
  const blocks: AssistantBlock[] = [];
  let textLines: string[] = [];

  const flushText = () => {
    const text = textLines.join('\n').trim();
    if (text.length > 0) {
      blocks.push({ kind: 'text', text });
    }
    textLines = [];
  };

  for (const line of content.split('\n')) {
    if (line.startsWith(ACTION_LOG_PREFIX)) {
      flushText();
      const action = line.slice(ACTION_LOG_PREFIX.length).trim();
      if (action.length > 0) {
        blocks.push({ kind: 'action', text: action });
      }
    } else {
      textLines.push(line);
    }
  }
  flushText();
  return blocks;
}
