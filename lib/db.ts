// Conversation persistence (AD-6): Dexie over IndexedDB, written ONLY by the
// background service worker — the side panel never opens this module. A turn is
// persisted (user + assistant messages, one rw transaction) only after the
// stream succeeds, so failed turns and empty conversations cannot be stored.

import Dexie, { type Table } from 'dexie';
import type { ConversationSummary, StoredMessage } from '@/types';

export interface PersistedTurn {
  conversationId: string;
  conversationCreated: boolean;
  title: string;
}

class ConversationDb extends Dexie {
  conversations!: Table<ConversationSummary, string>;
  messages!: Table<StoredMessage, number>;

  constructor() {
    super('browser-ai-assistant');
    this.version(1).stores({
      conversations: 'id, updatedAt',
      messages: '++id, conversationId',
    });
  }
}

export const db = new ConversationDb();

/** First user message, whitespace-collapsed, capped at 60 chars + `…`. */
export function deriveTitle(text: string): string {
  const collapsed = text.replace(/\s+/g, ' ').trim();
  if (!collapsed) {
    return 'New conversation';
  }
  return collapsed.length > 60 ? `${collapsed.slice(0, 60)}…` : collapsed;
}

/**
 * Persist one successful streamed turn atomically: the conversation row is
 * created when unknown (first successful turn of a new conversation), then the
 * user and assistant messages are appended in a single rw transaction.
 */
export async function persistTurn(
  conversationId: string | null,
  userText: string,
  assistantText: string,
): Promise<PersistedTurn> {
  return db.transaction('rw', db.conversations, db.messages, async () => {
    const now = new Date().toISOString();
    let id = conversationId;
    let conversationCreated = false;
    let title: string;

    const existing = id ? await db.conversations.get(id) : undefined;
    if (!existing) {
      id = id ?? crypto.randomUUID();
      title = deriveTitle(userText);
      await db.conversations.put({ id, title, createdAt: now, updatedAt: now });
      conversationCreated = true;
    } else {
      title = existing.title;
    }

    const finalId = id as string;
    await db.messages.bulkAdd([
      { conversationId: finalId, role: 'user', content: userText, createdAt: now },
      { conversationId: finalId, role: 'assistant', content: assistantText, createdAt: now },
    ]);
    await db.conversations.update(finalId, { updatedAt: now });

    return { conversationId: finalId, conversationCreated, title };
  });
}

/** All conversations, most recently updated first. */
export async function listConversations(): Promise<ConversationSummary[]> {
  return db.conversations.orderBy('updatedAt').reverse().toArray();
}

/** Messages of one conversation in insertion (auto-increment id) order. */
export async function loadMessages(conversationId: string): Promise<StoredMessage[]> {
  return db.messages.where('conversationId').equals(conversationId).sortBy('id');
}

/**
 * Deletes one conversation and all of its messages in a single transaction
 * (Phase 6 conversation history). An unknown id is a no-op.
 */
export async function deleteConversation(conversationId: string): Promise<void> {
  await db.transaction('rw', db.conversations, db.messages, async () => {
    await db.messages.where('conversationId').equals(conversationId).delete();
    await db.conversations.delete(conversationId);
  });
}
