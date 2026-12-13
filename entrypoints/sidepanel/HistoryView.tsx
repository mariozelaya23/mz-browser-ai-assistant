// Conversation history page (Phase 6, 2026-12-13): replaces the header select
// with a full history list, Kilo Code-style. Each row opens the conversation;
// delete asks for an inline confirmation and then asks the background (which
// owns IndexedDB, AD-6) to remove it.

import { useState } from 'react';
import { formatHistoryDate } from '@/lib/time';
import type { ConversationSummary, ProviderError } from '@/types';

interface HistoryViewProps {
  conversations: ConversationSummary[];
  activeId: string | null;
  /** Store/connect failures surface here too (the chat banner is not mounted). */
  error: ProviderError | null;
  onOpen: (conversationId: string) => void;
  onDelete: (conversationId: string) => void;
  onDismissError: () => void;
  onBack: () => void;
  onNew: () => void;
}

export default function HistoryView({
  conversations,
  activeId,
  error,
  onOpen,
  onDelete,
  onDismissError,
  onBack,
  onNew,
}: HistoryViewProps) {
  const [deletingId, setDeletingId] = useState<string | null>(null);

  return (
    <div className="app history-view">
      <header className="app-header">
        <button className="ghost" type="button" onClick={onBack}>
          ← Back
        </button>
        <span className="app-title">History</span>
        <button className="ghost" type="button" onClick={onNew}>
          New
        </button>
      </header>

      {error && (
        <div className="error-banner" role="alert">
          <strong>{`Step: ${error.step}`}</strong>
          <span>{error.message}</span>
          <button
            className="ghost"
            type="button"
            aria-label="Dismiss error"
            onClick={onDismissError}
          >
            ✕
          </button>
        </div>
      )}

      <main className="history-list">
        {conversations.length === 0 ? (
          <div className="empty-state">No conversations yet. Send a message to start one.</div>
        ) : (
          <ul className="history-items">
            {conversations.map((conversation) => (
              <li
                key={conversation.id}
                className={`history-item${conversation.id === activeId ? ' active' : ''}`}
              >
                <button
                  className="history-open"
                  type="button"
                  onClick={() => onOpen(conversation.id)}
                >
                  <span className="history-title">{conversation.title}</span>
                  <span className="history-date">
                    {formatHistoryDate(conversation.updatedAt)}
                  </span>
                </button>
                {deletingId === conversation.id ? (
                  <span className="history-delete-confirm">
                    <button
                      type="button"
                      onClick={() => {
                        setDeletingId(null);
                        onDelete(conversation.id);
                      }}
                    >
                      Delete
                    </button>
                    <button
                      className="ghost"
                      type="button"
                      onClick={() => setDeletingId(null)}
                    >
                      Cancel
                    </button>
                  </span>
                ) : (
                  <button
                    className="ghost history-delete"
                    type="button"
                    aria-label={`Delete conversation ${conversation.title}`}
                    onClick={() => setDeletingId(conversation.id)}
                  >
                    Delete
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
