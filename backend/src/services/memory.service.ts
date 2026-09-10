import type { MemoryStore, UserMemoryItem } from '../memory/types';

/**
 * Service layer for user preference (memory) management. Keeps route
 * controllers thin and allows tests to swap the underlying store.
 */
export function createMemoryService(memory: MemoryStore) {
  async function listForUser(userId: string): Promise<UserMemoryItem[]> {
    return memory.getAllForUser(userId);
  }

  async function upsertForUser(
    userId: string,
    key: string,
    value: string,
  ): Promise<UserMemoryItem> {
    return memory.setForUser({ userId, key, value });
  }

  async function deleteForUser(userId: string, key: string): Promise<boolean> {
    return memory.deleteForUser(userId, key);
  }

  return { listForUser, upsertForUser, deleteForUser };
}

export type MemoryService = ReturnType<typeof createMemoryService>;
