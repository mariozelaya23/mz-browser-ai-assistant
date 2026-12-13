// Vitest coverage for the Dexie persistence layer (story 1.2). fake-indexeddb
// provides the IndexedDB implementation in the Node test environment; it must be
// imported before ./db so the Dexie singleton sees a working indexedDB global.
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  db,
  deleteConversation,
  deriveTitle,
  listConversations,
  loadMessages,
  persistTurn,
} from './db';

beforeEach(async () => {
  await db.conversations.clear();
  await db.messages.clear();
});

describe('deriveTitle', () => {
  it('collapses whitespace and trims', () => {
    expect(deriveTitle('  hello   world  ')).toBe('hello world');
  });

  it('caps at 60 characters with an ellipsis', () => {
    const title = deriveTitle('a'.repeat(80));
    expect(title).toBe(`${'a'.repeat(60)}…`);
    expect(title).toHaveLength(61);
  });

  it('falls back for blank text', () => {
    expect(deriveTitle('   ')).toBe('New conversation');
  });
});

describe('persistTurn', () => {
  it('creates a conversation and stores the turn on a null id', async () => {
    const result = await persistTurn(null, 'first message', 'first reply');

    expect(result.conversationCreated).toBe(true);
    expect(result.conversationId).toBeTruthy();
    expect(result.title).toBe('first message');

    const messages = await loadMessages(result.conversationId);
    expect(messages).toHaveLength(2);
    expect(messages[0]).toMatchObject({ role: 'user', content: 'first message' });
    expect(messages[1]).toMatchObject({ role: 'assistant', content: 'first reply' });
  });

  it('appends to an existing conversation without recreating it', async () => {
    const first = await persistTurn(null, 'hello', 'hi');
    const second = await persistTurn(first.conversationId, 'again', 'once more');

    expect(second.conversationCreated).toBe(false);
    expect(second.conversationId).toBe(first.conversationId);

    const messages = await loadMessages(first.conversationId);
    expect(messages).toHaveLength(4);
    expect(messages.map((message) => message.role)).toEqual([
      'user',
      'assistant',
      'user',
      'assistant',
    ]);
  });

  it('bumps updatedAt when a later turn extends the conversation', async () => {
    const created = await persistTurn(null, 'hello', 'hi');
    await db.conversations.update(created.conversationId, {
      updatedAt: '2020-01-01T00:00:00.000Z',
    });

    await persistTurn(created.conversationId, 'again', 'once more');

    const row = await db.conversations.get(created.conversationId);
    expect(row?.updatedAt).not.toBe('2020-01-01T00:00:00.000Z');
  });
});

describe('listConversations', () => {
  it('lists conversations most recently updated first', async () => {
    const older = await persistTurn(null, 'older talk', 'reply');
    const newer = await persistTurn(null, 'newer talk', 'reply');
    await db.conversations.update(older.conversationId, {
      updatedAt: '2026-12-09T00:00:00.000Z',
    });
    await db.conversations.update(newer.conversationId, {
      updatedAt: '2026-12-09T00:00:01.000Z',
    });

    const listed = await listConversations();
    expect(listed.map((conversation) => conversation.id)).toEqual([
      newer.conversationId,
      older.conversationId,
    ]);
  });
});

describe('deleteConversation', () => {
  it('removes the conversation and all of its messages', async () => {
    const keep = await persistTurn(null, 'keep me', 'reply');
    const gone = await persistTurn(null, 'delete me', 'reply');

    await deleteConversation(gone.conversationId);

    expect(await db.conversations.get(gone.conversationId)).toBeUndefined();
    expect(await loadMessages(gone.conversationId)).toEqual([]);
    // Other conversations are untouched.
    expect(await db.conversations.get(keep.conversationId)).toBeDefined();
    expect(await loadMessages(keep.conversationId)).toHaveLength(2);
  });

  it('is a no-op for an unknown id', async () => {
    const kept = await persistTurn(null, 'hello', 'hi');
    await deleteConversation('missing');
    expect(await db.conversations.get(kept.conversationId)).toBeDefined();
  });
});

describe('loadMessages', () => {
  it('returns an empty list for an unknown conversation', async () => {
    await expect(loadMessages('missing')).resolves.toEqual([]);
  });

  it('keeps conversations isolated', async () => {
    const a = await persistTurn(null, 'topic a', 'reply a');
    const b = await persistTurn(null, 'topic b', 'reply b');

    expect(await loadMessages(a.conversationId)).toHaveLength(2);
    expect(await loadMessages(b.conversationId)).toHaveLength(2);
    expect((await loadMessages(a.conversationId))[0]?.content).toBe('topic a');
    expect((await loadMessages(b.conversationId))[0]?.content).toBe('topic b');
  });
});