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

function mockReq(overrides: { params?: Record<string, string>; body?: any } = {}) {
  return {
    params: overrides.params || {},
    body: overrides.body || {},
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
    await getUserMemory(mockReq({ params: { id: UUID } }), res, vi.fn());

    expect(res.json).toHaveBeenCalled();
    expect(mockPrisma.user.findUnique).toHaveBeenCalledWith({ where: { id: UUID } });
  });

  it('rejects invalid user id with 400', async () => {
    const res = mockRes();
    await getUserMemory(mockReq({ params: { id: 'not-a-uuid' } }), res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(400);
  });

  it('returns 404 when user missing', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null as any);
    const res = mockRes();
    await getUserMemory(mockReq({ params: { id: UUID } }), res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(404);
  });
});

describe('PUT /users/:id/memory/:key', () => {
  it('upserts a preference', async () => {
    const res = mockRes();
    await upsertUserMemory(
      mockReq({ params: { id: UUID, key: 'tone' }, body: { value: 'friendly' } }),
      res,
      vi.fn(),
    );
    expect(res.json).toHaveBeenCalled();
  });

  it('rejects missing value', async () => {
    const res = mockRes();
    await upsertUserMemory(
      mockReq({ params: { id: UUID, key: 'tone' }, body: {} }),
      res,
      vi.fn(),
    );
    expect(res.status).toHaveBeenCalledWith(400);
  });

  it('rejects non-string value', async () => {
    const res = mockRes();
    await upsertUserMemory(
      mockReq({ params: { id: UUID, key: 'tone' }, body: { value: 42 } }),
      res,
      vi.fn(),
    );
    expect(res.status).toHaveBeenCalledWith(400);
  });
});

describe('DELETE /users/:id/memory/:key', () => {
  it('deletes a preference', async () => {
    const res = mockRes();
    await deleteUserMemory(mockReq({ params: { id: UUID, key: 'tone' } }), res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(204);
  });

  it('returns 404 when user missing', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null as any);
    const res = mockRes();
    await deleteUserMemory(mockReq({ params: { id: UUID_B, key: 'tone' } }), res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(404);
  });
});
