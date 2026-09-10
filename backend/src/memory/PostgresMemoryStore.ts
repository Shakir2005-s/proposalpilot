import type { PrismaClient } from '@prisma/client';
import type { MemoryStore, MemoryUpsert, UserMemoryItem } from './types';
import prisma from '../lib/prisma';

function mapRow(row: {
  id: string;
  userId: string;
  key: string;
  value: string;
  createdAt: Date;
  updatedAt: Date;
}): UserMemoryItem {
  return {
    id: row.id,
    userId: row.userId,
    key: row.key,
    value: row.value,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/**
 * PostgresMemoryStore persists stable user preferences as structured
 * key/value rows. A `@@unique([userId, key])` constraint guarantees a single
 * value per key per user, so `setForUser` is a genuine upsert rather than an
 * ever-growing history of values.
 */
export function createPostgresMemoryStore(deps?: { client?: PrismaClient }): MemoryStore {
  const db = deps?.client ?? prisma;

  return {
    async getAllForUser(userId: string): Promise<UserMemoryItem[]> {
      const rows = await db.userMemory.findMany({
        where: { userId },
        orderBy: { updatedAt: 'desc' },
      });
      return rows.map(mapRow);
    },

    async getForUser(userId: string, key: string): Promise<UserMemoryItem | null> {
      const row = await db.userMemory.findUnique({
        where: { userId_key: { userId, key } },
      });
      return row ? mapRow(row) : null;
    },

    async setForUser(input: MemoryUpsert): Promise<UserMemoryItem> {
      const row = await db.userMemory.upsert({
        where: { userId_key: { userId: input.userId, key: input.key } },
        create: { userId: input.userId, key: input.key, value: input.value },
        update: { value: input.value },
      });
      return mapRow(row);
    },

    async deleteForUser(userId: string, key: string): Promise<boolean> {
      const result = await db.userMemory.deleteMany({
        where: { userId, key },
      });
      return result.count > 0;
    },
  };
}
