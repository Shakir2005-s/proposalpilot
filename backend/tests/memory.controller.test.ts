import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../src/lib/prisma', () => ({
  default: {
    user: { findUnique: vi.fn() },
    userMemory: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn().mockResolvedValue(null),
      upsert: vi.fn().mockResolvedValue({
        id: 'm-1', userId: 'u', key: 'tone', value: 'friendly',
        createdAt: new Date(), updatedAt: new Date(),
      }),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  },
}));

import prisma from '../src/lib/prisma';
import {
  getUserMemory,
  upsertUserMemory,
  deleteUserMemory,
} from '../src/controllers/memory.controller';

const mockPrisma = vi.mocked(prisma);

function mockReq(overrides: { params?: Record<string, string>; body?: any; user?: { userId: string; role: string } } = {}) {
  return {
    params: overrides.params || {},
    body: overrides.body || {},
    user: overrides.user || undefined,
  } as any;
}

function mockRes() {
  const res: any = {};
  res.status = vi.fn(() => res);
  res.json = vi.fn(() => res);
  res.end = vi.fn(() => res);
  return res;
}

const UUID = '550e8400-e29b-41d4-a716-446655440000';
const UUID_B = '660e8400-e29b-41d4-a716-446655440001';

beforeEach(() => {
  vi.clearAllMocks();
  mockPrisma.user.findUnique.mockResolvedValue({ id: UUID, name: 'A', email: 'a@a.com' } as any);
});

describe('GET /users/:id/memory', () => {
  it('returns memory for the user', async () => {
    const res = mockRes();
    await getUserMemory(mockReq({ params: { id: UUID }, user: { userId: UUID, role: 'USER' } }), res, vi.fn());

    expect(res.json).toHaveBeenCalled();
    expect(mockPrisma.user.findUnique).toHaveBeenCalledWith({ where: { id: UUID } });
  });

  it('returns 404 when user missing', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null as any);
    const res = mockRes();
    await getUserMemory(mockReq({ params: { id: UUID }, user: { userId: UUID, role: 'USER' } }), res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(404);
  });

  it('returns 403 when accessing another user memory', async () => {
    const res = mockRes();
    await getUserMemory(mockReq({ params: { id: UUID_B }, user: { userId: UUID, role: 'USER' } }), res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it('returns 400 when no auth and invalid id', async () => {
    const res = mockRes();
    await getUserMemory(mockReq({ params: { id: 'not-a-uuid' } }), res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(400);
  });
});

describe('PUT /users/:id/memory/:key', () => {
  it('upserts a preference', async () => {
    const res = mockRes();
    await upsertUserMemory(
      mockReq({ params: { id: UUID, key: 'tone' }, body: { value: 'friendly' }, user: { userId: UUID, role: 'USER' } }),
      res,
      vi.fn(),
    );
    expect(res.json).toHaveBeenCalled();
  });

  it('rejects missing value', async () => {
    const res = mockRes();
    await upsertUserMemory(
      mockReq({ params: { id: UUID, key: 'tone' }, body: {}, user: { userId: UUID, role: 'USER' } }),
      res,
      vi.fn(),
    );
    expect(res.status).toHaveBeenCalledWith(400);
  });

  it('rejects non-string value', async () => {
    const res = mockRes();
    await upsertUserMemory(
      mockReq({ params: { id: UUID, key: 'tone' }, body: { value: 42 }, user: { userId: UUID, role: 'USER' } }),
      res,
      vi.fn(),
    );
    expect(res.status).toHaveBeenCalledWith(400);
  });
});

describe('DELETE /users/:id/memory/:key', () => {
  it('deletes a preference', async () => {
    const res = mockRes();
    await deleteUserMemory(mockReq({ params: { id: UUID, key: 'tone' }, user: { userId: UUID, role: 'USER' } }), res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(204);
  });

  it('returns 404 when user missing', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null as any);
    const res = mockRes();
    await deleteUserMemory(mockReq({ params: { id: UUID_B, key: 'tone' }, user: { userId: UUID_B, role: 'USER' } }), res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(404);
  });
});
