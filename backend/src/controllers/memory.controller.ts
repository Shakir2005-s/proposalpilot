import { Request, Response, NextFunction } from 'express';
import { validateUuid } from '../utils/validation';
import prisma from '../lib/prisma';
import { createMemoryService } from '../services/memory.service';
import { createPostgresMemoryStore } from '../memory/PostgresMemoryStore';

const MAX_KEY_LENGTH = 100;
const MAX_VALUE_LENGTH = 2000;

const memoryService = createMemoryService(createPostgresMemoryStore());

async function ensureUserExists(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  return Boolean(user);
}

// GET /users/:id/memory
export async function getUserMemory(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    if (!validateUuid(id)) {
      return res.status(400).json({ error: 'Invalid user id' });
    }
    if (!(await ensureUserExists(id))) {
      return res.status(404).json({ error: 'User not found' });
    }

    const items = await memoryService.listForUser(id);
    res.json(items);
  } catch (err) {
    next(err);
  }
}

// PUT /users/:id/memory/:key
export async function upsertUserMemory(req: Request, res: Response, next: NextFunction) {
  try {
    const { id, key } = req.params;
    const { value } = req.body || {};

    if (!validateUuid(id)) {
      return res.status(400).json({ error: 'Invalid user id' });
    }
    if (!(await ensureUserExists(id))) {
      return res.status(404).json({ error: 'User not found' });
    }
    if (!key || key.length > MAX_KEY_LENGTH) {
      return res.status(400).json({ error: `Invalid memory key (max ${MAX_KEY_LENGTH} chars)` });
    }
    if (typeof value !== 'string' || value.length === 0 || value.length > MAX_VALUE_LENGTH) {
      return res.status(400).json({ error: `Invalid memory value (1-${MAX_VALUE_LENGTH} chars)` });
    }

    const item = await memoryService.upsertForUser(id, key, value.trim());
    res.json(item);
  } catch (err) {
    next(err);
  }
}

// DELETE /users/:id/memory/:key
export async function deleteUserMemory(req: Request, res: Response, next: NextFunction) {
  try {
    const { id, key } = req.params;
    if (!validateUuid(id)) {
      return res.status(400).json({ error: 'Invalid user id' });
    }
    if (!(await ensureUserExists(id))) {
      return res.status(404).json({ error: 'User not found' });
    }

    const deleted = await memoryService.deleteForUser(id, key);
    if (!deleted) {
      return res.status(404).json({ error: 'Memory not found' });
    }
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}
