// One assistant turn (Phase 6, 2026-12-13): action-log lines render as their
// own square cards while the reply text renders as sanitized Markdown bubbles,
// Kilo Code-style. While streaming the turn stays one plain-text bubble so the
// growing string is never re-parsed as Markdown per delta. The footer under the
// turn (2026-12-13 follow-up) copies ONLY the reply prose — action lines are
// tool logs, not report content — and shows the completion time, duration, and
// approximate output rate.

import { useEffect, useState } from 'react';
import { copyText } from '@/lib/clipboard';
import { formatClockTime, formatDuration } from '@/lib/time';
import { splitAssistantContent } from '@/lib/transcript';
import type { TurnMeta } from '@/types';
import MarkdownContent from './MarkdownContent';

interface AssistantTurnProps {
  /** Raw assistant content (stored form). */
  content: string;
  /** True while this turn is the in-flight stream. */
  streaming: boolean;
  /** Ephemeral reasoning kept for finished turns (never persisted). */
  reasoning?: string;
  /** Display-only completion stats (never persisted). */
  meta?: TurnMeta;
  onOpenLink: (url: string) => void;
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) {
      return;
    }
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <button
      className="ghost copy-button"
      type="button"
      aria-label="Copy response"
      title="Copy response"
      onClick={() => {
        void copyText(text).then((ok) => setCopied(ok));
      }}
    >
      {copied ? 'Copied' : 'Copy'}
    </button>
  );
}

export default function AssistantTurn({
  content,
  streaming,
  reasoning,
  meta,
  onOpenLink,
}: AssistantTurnProps) {
  const blocks = streaming
    ? [{ kind: 'text' as const, text: content }]
    : splitAssistantContent(content);
  // Copy the final report block only: action cards are tool logs and earlier
  // text segments are progress narration ("I'll search…"), so the last text
  // segment is the assistant's deliverable. Normal turns (no actions) have one
  // text segment, so this still copies the whole answer.
  const textBlocks = blocks.filter((block) => block.kind === 'text');
  const replyText = (textBlocks[textBlocks.length - 1]?.text ?? '').trim();
  const metaParts = meta
    ? [
        formatClockTime(meta.completedAt),
        formatDuration(meta.durationMs),
        meta.tokensPerSecond > 0 ? `≈${meta.tokensPerSecond} t/s` : '',
      ].filter((part) => part.length > 0)
    : [];

  return (
    <div className="assistant-turn">
      {!streaming && reasoning && (
        <details className="reasoning-card finished-reasoning">
          <summary className="reasoning-summary">Reasoning</summary>
          <pre>{reasoning}</pre>
        </details>
      )}
      {blocks.map((block, index) =>
        block.kind === 'action' ? (
          <div className="action-card" key={index}>
            <div className="action-card-label">Action</div>
            <div className="action-line">{block.text}</div>
          </div>
        ) : (
          <div className="bubble assistant" key={index}>
            <div className="bubble-role">Assistant</div>
            <div className="bubble-content">
              {streaming ? (
                block.text
              ) : (
                <MarkdownContent content={block.text} onOpenLink={onOpenLink} />
              )}
            </div>
          </div>
        ),
      )}
      {!streaming && (replyText || metaParts.length > 0) && (
        <div className="assistant-footer">
          {replyText && <CopyButton text={replyText} />}
          {metaParts.length > 0 && (
            <span className="assistant-meta">{metaParts.join(' · ')}</span>
          )}
        </div>
      )}
    </div>
  );
}
