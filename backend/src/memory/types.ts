// Application-level memory contract. AI stages (e.g. the Writer) depend on this
// interface, not on any concrete database implementation. The composition root
// wires a concrete (PostgreSQL-backed) store into the stages that need it.

export type UserMemoryItem = {
  id: string;
  userId: string;
  key: string;
  value: string;
  createdAt: Date;
  updatedAt: Date;
};

export type MemoryUpsert = {
  userId: string;
  key: string;
  value: string;
};

/**
 * MemoryStore is the provider-neutral persistence contract for reusable user
 * memory. It is intentionally minimal: only the operations ProposalPilot
 * actually needs (retrieve all/single, upsert a preference, delete one).
 */
export interface MemoryStore {
  /** Retrieve all memory items for a user, newest first. */
  getAllForUser(userId: string): Promise<UserMemoryItem[]>;

  /** Retrieve a single memory item by key for a user, or null if absent. */
  getForUser(userId: string, key: string): Promise<UserMemoryItem | null>;

  /** Create or update a memory item (keyed per user). */
  setForUser(input: MemoryUpsert): Promise<UserMemoryItem>;

  /** Delete a memory item by key for a user; returns whether it existed. */
  deleteForUser(userId: string, key: string): Promise<boolean>;
}
