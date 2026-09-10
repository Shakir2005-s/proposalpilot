import { Request, Response, NextFunction } from 'express';
import { validateUuid } from '../utils/validation';
import prisma from '../lib/prisma';
import { createMemoryService } from '../services/memory.service';
import { createPostgresMemoryStore } from '../memory/PostgresMemoryStore';

const MAX_KEY_LENGTH = 100;
const MAX_VALUE_LENGTH = 2000;

const memoryService = createMemoryService(createPostgresMemoryStore());

function getUserId(req: Request): string | null {
  if (req.params.id && validateUuid(req.params.id)) {
    return req.params.id;
  }
  if (req.user) {
    return req.user.userId;
  }
  return null;
}

// GET /users/me/memory or GET /users/:id/memory
export async function getUserMemory(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(400).json({ error: 'Invalid user id' });
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (req.user && req.user.userId !== userId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const items = await memoryService.listForUser(userId);
    res.json(items);
  } catch (err) {
    next(err);
  }
}

// PUT /users/me/memory/:key or PUT /users/:id/memory/:key
export async function upsertUserMemory(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = getUserId(req);
    const { key } = req.params;
    const { value } = req.body || {};

    if (!userId) {
      return res.status(400).json({ error: 'Invalid user id' });
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (req.user && req.user.userId !== userId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    if (!key || key.length > MAX_KEY_LENGTH) {
      return res.status(400).json({ error: `Invalid memory key (max ${MAX_KEY_LENGTH} chars)` });
    }
    if (typeof value !== 'string' || value.length === 0 || value.length > MAX_VALUE_LENGTH) {
      return res.status(400).json({ error: `Invalid memory value (1-${MAX_VALUE_LENGTH} chars)` });
    }

    const item = await memoryService.upsertForUser(userId, key, value.trim());
    res.json(item);
  } catch (err) {
    next(err);
  }
}

// DELETE /users/me/memory/:key or DELETE /users/:id/memory/:key
export async function deleteUserMemory(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = getUserId(req);
    const { key } = req.params;

    if (!userId) {
      return res.status(400).json({ error: 'Invalid user id' });
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (req.user && req.user.userId !== userId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const deleted = await memoryService.deleteForUser(userId, key);
    if (!deleted) {
      return res.status(404).json({ error: 'Memory not found' });
    }
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}
