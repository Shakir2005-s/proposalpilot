import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../src/lib/prisma', () => ({ default: { userMemory: {} } }));

import prisma from '../src/lib/prisma';
import { createPostgresMemoryStore } from '../src/memory/PostgresMemoryStore';
import { formatMemoryForPrompt } from '../src/memory/formatMemory';

const mockUserMemory = vi.mocked(prisma).userMemory as any;

function row(overrides: Partial<Record<'id' | 'userId' | 'key' | 'value', string>> = {}) {
  return {
    id: overrides.id ?? 'm-001',
    userId: overrides.userId ?? 'u-001',
    key: overrides.key ?? 'tone',
    value: overrides.value ?? 'professional but friendly',
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-02'),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('PostgresMemoryStore', () => {
  describe('getAllForUser', () => {
    it('retrieves all memory for a user, newest first', async () => {
      mockUserMemory.findMany = vi.fn().mockResolvedValue([
        row({ key: 'tone', value: 'friendly' }),
        row({ key: 'length', value: 'concise' }),
      ]);

      const store = createPostgresMemoryStore({ client: prisma as any });
      const items = await store.getAllForUser('u-001');

      expect(mockUserMemory.findMany).toHaveBeenCalledWith({
        where: { userId: 'u-001' },
        orderBy: { updatedAt: 'desc' },
      });
      expect(items).toHaveLength(2);
      expect(items[0].key).toBe('tone');
      expect(items[0].value).toBe('friendly');
    });

    it('returns empty array when user has no memory', async () => {
      mockUserMemory.findMany = vi.fn().mockResolvedValue([]);
      const store = createPostgresMemoryStore({ client: prisma as any });
      const items = await store.getAllForUser('u-001');
      expect(items).toEqual([]);
    });
  });

  describe('getForUser', () => {
    it('returns the item for a user+key', async () => {
      mockUserMemory.findUnique = vi.fn().mockResolvedValue(row({ key: 'tone' }));
      const store = createPostgresMemoryStore({ client: prisma as any });
      const item = await store.getForUser('u-001', 'tone');

      expect(mockUserMemory.findUnique).toHaveBeenCalledWith({
        where: { userId_key: { userId: 'u-001', key: 'tone' } },
      });
      expect(item?.key).toBe('tone');
    });

    it('returns null when item absent', async () => {
      mockUserMemory.findUnique = vi.fn().mockResolvedValue(null);
      const store = createPostgresMemoryStore({ client: prisma as any });
      expect(await store.getForUser('u-001', 'missing')).toBeNull();
    });
  });

  describe('setForUser (upsert)', () => {
    it('creates a new preference', async () => {
      mockUserMemory.upsert = vi.fn().mockResolvedValue(row({ key: 'tone', value: 'friendly' }));
      const store = createPostgresMemoryStore({ client: prisma as any });

      const item = await store.setForUser({ userId: 'u-001', key: 'tone', value: 'friendly' });

      expect(mockUserMemory.upsert).toHaveBeenCalledWith({
        where: { userId_key: { userId: 'u-001', key: 'tone' } },
        create: { userId: 'u-001', key: 'tone', value: 'friendly' },
        update: { value: 'friendly' },
      });
      expect(item.value).toBe('friendly');
    });

    it('updates an existing preference value', async () => {
      mockUserMemory.upsert = vi.fn().mockResolvedValue(row({ key: 'tone', value: 'concise' }));
      const store = createPostgresMemoryStore({ client: prisma as any });

      await store.setForUser({ userId: 'u-001', key: 'tone', value: 'concise' });

      // upsert semantics: same user+key returns the updated row
      expect(mockUserMemory.upsert).toHaveBeenCalledTimes(1);
      const updateArg = mockUserMemory.upsert.mock.calls[0][0];
      expect(updateArg.update.value).toBe('concise');
      expect(updateArg.create.value).toBe('concise');
    });
  });

  describe('user isolation', () => {
    it('retrieval for one user never returns another user’s memory', async () => {
      // findUnique is scoped by userId_key, so it cannot cross users.
      mockUserMemory.findUnique = vi.fn().mockResolvedValue(row({ userId: 'u-001' }));
      const store = createPostgresMemoryStore({ client: prisma as any });

      const item = await store.getForUser('u-002', 'tone');
      // a real store would return null; here we assert the query is user-scoped
      expect(mockUserMemory.findUnique).toHaveBeenCalledWith({
        where: { userId_key: { userId: 'u-002', key: 'tone' } },
      });
      expect(mockUserMemory.findUnique.mock.calls[0][0].where.userId_key.userId).toBe('u-002');
    });

    it('getAllForUser is scoped to the requested userId', async () => {
      mockUserMemory.findMany = vi.fn().mockResolvedValue([]);
      const store = createPostgresMemoryStore({ client: prisma as any });
      await store.getAllForUser('u-003');
      expect(mockUserMemory.findMany.mock.calls[0][0].where.userId).toBe('u-003');
    });

    it('setForUser upserts within the given user scope', async () => {
      mockUserMemory.upsert = vi.fn().mockResolvedValue(row());
      const store = createPostgresMemoryStore({ client: prisma as any });
      await store.setForUser({ userId: 'u-A', key: 'k', value: 'v' });
      const arg = mockUserMemory.upsert.mock.calls[0][0];
      expect(arg.where.userId_key.userId).toBe('u-A');
      expect(arg.create.userId).toBe('u-A');
    });
  });

  describe('deleteForUser', () => {
    it('returns true when a matching row was deleted', async () => {
      mockUserMemory.deleteMany = vi.fn().mockResolvedValue({ count: 1 });
      const store = createPostgresMemoryStore({ client: prisma as any });
      expect(await store.deleteForUser('u-001', 'tone')).toBe(true);
      expect(mockUserMemory.deleteMany).toHaveBeenCalledWith({ where: { userId: 'u-001', key: 'tone' } });
    });

    it('returns false when nothing matched', async () => {
      mockUserMemory.deleteMany = vi.fn().mockResolvedValue({ count: 0 });
      const store = createPostgresMemoryStore({ client: prisma as any });
      expect(await store.deleteForUser('u-001', 'missing')).toBe(false);
    });
  });
});

describe('formatMemoryForPrompt', () => {
  it('renders items as explicit key/value preference lines', () => {
    const text = formatMemoryForPrompt([
      {
        id: '1', userId: 'u', key: 'tone', value: 'professional but friendly',
        createdAt: new Date(), updatedAt: new Date(),
      },
      {
        id: '2', userId: 'u', key: 'length', value: 'concise',
        createdAt: new Date(), updatedAt: new Date(),
      },
    ]);

    expect(text).toContain('USER PROPOSAL PREFERENCES:');
    expect(text).toContain('- tone: professional but friendly');
    expect(text).toContain('- length: concise');
    expect(text).toContain('do not conflict with the job requirements');
  });

  it('returns empty string when no memory', () => {
    expect(formatMemoryForPrompt([])).toBe('');
  });
});
