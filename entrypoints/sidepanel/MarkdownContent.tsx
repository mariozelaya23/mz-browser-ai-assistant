// Safe Markdown renderer for assistant bubbles (story 1.5, E01-REQ-07). The
// react-markdown element tree replaces the innerHTML attack surface (INV-3):
// raw HTML is escaped and shown as inert text by default (no rehype-raw, no
// skipHtml). Links render as anchors only for http(s) targets — every click is
// preventDefault()ed and routed to `onOpenLink` so the background opens the
// tab — anything else renders as a plain span with no click action. Images
// render as their alt text only: no remote loads, no tracking pixels.

import { memo, type MouseEvent } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { isHttpUrl } from '@/lib/links';

interface MarkdownContentProps {
  /** Raw Markdown text (the persisted assistant content, unmodified). */
  content: string;
  /** Called with the href when the user clicks an http(s) link. */
  onOpenLink: (url: string) => void;
}

export default memo(function MarkdownContent({ content, onOpenLink }: MarkdownContentProps) {
  return (
    <div className="markdown-content">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children }) => {
            if (href !== undefined && href !== null && isHttpUrl(href)) {
              const target = href;
              const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
                event.preventDefault();
                onOpenLink(target);
              };
              return (
                <a href={target} onClick={handleClick}>
                  {children}
                </a>
              );
            }
            // Non-http(s) target: inert span — no anchor, no click action.
            return <span>{children}</span>;
          },
          img: ({ alt }) => <span>{alt}</span>,
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
});
