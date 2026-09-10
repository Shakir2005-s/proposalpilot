import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../src/lib/prisma', () => ({
  default: {
    job: { findMany: vi.fn(), findUnique: vi.fn(), count: vi.fn() },
    $transaction: vi.fn((queries: Promise<unknown>[]) => Promise.all(queries)),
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
  it('getJobs returns the first page by default', async () => {
    const rows = [{ id: UUID, title: 'Dev' }];
    mockPrisma.job.findMany.mockResolvedValue(rows as any);
    mockPrisma.job.count.mockResolvedValue(25);

    const result = await getJobs();

    expect(result).toEqual({ jobs: rows, total: 25, page: 1, totalPages: 3 });
    expect(mockPrisma.job.findMany).toHaveBeenCalledWith({ skip: 0, take: 10 });
    expect(mockPrisma.job.count).toHaveBeenCalledWith();
  });

  it('getJobs supports a custom page and limit', async () => {
    const rows = [{ id: UUID, title: 'Dev' }];
    mockPrisma.job.findMany.mockResolvedValue(rows as any);
    mockPrisma.job.count.mockResolvedValue(30);

    const result = await getJobs(3, 5);

    expect(result).toEqual({ jobs: rows, total: 30, page: 3, totalPages: 6 });
    expect(mockPrisma.job.findMany).toHaveBeenCalledWith({ skip: 10, take: 5 });
    expect(mockPrisma.job.count).toHaveBeenCalledWith();
  });

  it('getJobs returns totalPages 0 for an empty job list', async () => {
    mockPrisma.job.findMany.mockResolvedValue([] as any);
    mockPrisma.job.count.mockResolvedValue(0);

    const result = await getJobs(1, 10);

    expect(result).toEqual({ jobs: [], total: 0, page: 1, totalPages: 0 });
  });

  it('getJobs returns an empty page when page is beyond available results', async () => {
    mockPrisma.job.findMany.mockResolvedValue([] as any);
    mockPrisma.job.count.mockResolvedValue(12);

    const result = await getJobs(9, 10);

    expect(result).toEqual({ jobs: [], total: 12, page: 9, totalPages: 2 });
    expect(mockPrisma.job.findMany).toHaveBeenCalledWith({ skip: 80, take: 10 });
  });

  it('getJobById returns a single job or null', async () => {
    mockPrisma.job.findUnique.mockResolvedValue({ id: UUID, title: 'Dev' } as any);
    await expect(getJobById(UUID)).resolves.toMatchObject({ id: UUID });

    mockPrisma.job.findUnique.mockResolvedValue(null as any);
    await expect(getJobById(UUID)).resolves.toBeNull();
    expect(mockPrisma.job.findUnique).toHaveBeenCalledWith({ where: { id: UUID } });
  });
});