import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../src/lib/prisma', () => ({
  default: {
    job: { findMany: vi.fn(), findUnique: vi.fn() },
  },
}));

import prisma from '../src/lib/prisma';
import { getJobs, getJobById } from '../src/services/jobs.service';

const mockPrisma = vi.mocked(prisma);
const UUID = '550e8400-e29b-41d4-a716-446655440000';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('jobs.service', () => {
  it('getJobs returns all jobs', async () => {
    const rows = [{ id: UUID, title: 'Dev' }];
    mockPrisma.job.findMany.mockResolvedValue(rows as any);

    const result = await getJobs();
    expect(result).toEqual(rows);
    expect(mockPrisma.job.findMany).toHaveBeenCalledWith();
  });

  it('getJobById returns a single job or null', async () => {
    mockPrisma.job.findUnique.mockResolvedValue({ id: UUID, title: 'Dev' } as any);
    await expect(getJobById(UUID)).resolves.toMatchObject({ id: UUID });

    mockPrisma.job.findUnique.mockResolvedValue(null as any);
    await expect(getJobById(UUID)).resolves.toBeNull();
    expect(mockPrisma.job.findUnique).toHaveBeenCalledWith({ where: { id: UUID } });
  });
});
