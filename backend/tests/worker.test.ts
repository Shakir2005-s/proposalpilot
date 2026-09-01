import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('dotenv/config', () => ({}));

vi.mock('../src/lib/prisma', () => ({
  default: {
    job: {
      create: vi.fn(),
    },
    $disconnect: vi.fn(),
  },
}));

vi.mock('../src/workers/mockJobsApi', () => {
  return {
    fetchMockJobs: vi.fn(),
  };
});

import prisma from '../src/lib/prisma';
import { runJobIngestion } from '../src/workers/jobIngestionWorker';
import { fetchMockJobs } from '../src/workers/mockJobsApi';

const mockPrisma = vi.mocked(prisma);
const mockFetchMockJobs = vi.mocked(fetchMockJobs);

beforeEach(() => {
  vi.clearAllMocks();
});

describe('runJobIngestion', () => {
  it('inserts all valid records and reports stats', async () => {
    mockFetchMockJobs.mockReturnValue([
      { title: '  Frontend Engineer  ', description: ' Build apps ', clientName: ' Acme ', source: ' JobBoardA ' },
      { title: 'Backend Engineer', description: 'APIs', clientName: 'Beta', source: 'JobBoardB' },
    ]);
    mockPrisma.job.create
      .mockResolvedValueOnce({ id: 'j1', title: 'Frontend Engineer' } as any)
      .mockResolvedValueOnce({ id: 'j2', title: 'Backend Engineer' } as any);

    const { inserted, stats } = await runJobIngestion();

    expect(inserted).toHaveLength(2);
    expect(stats).toMatchObject({ fetched: 2, valid: 2, invalid: 0, duplicates: 0, inserted: 2, errors: 0 });

    // normalize() trims and lowercases source.
    expect(mockPrisma.job.create).toHaveBeenNthCalledWith(1, {
      data: { title: 'Frontend Engineer', description: 'Build apps', clientName: 'Acme', source: 'jobboarda' },
    });
  });

  it('skips invalid records and counts them', async () => {
    mockFetchMockJobs.mockReturnValue([
      { title: '', description: 'x', clientName: 'C', source: 'S' },
      { title: 'Good', description: 'ok', clientName: 'C', source: 'S' },
    ]);
    mockPrisma.job.create.mockResolvedValue({ id: 'j1', title: 'Good' } as any);

    const { stats } = await runJobIngestion();

    expect(stats).toMatchObject({ fetched: 2, valid: 1, invalid: 1, inserted: 1, errors: 0 });
  });

  it('treats a unique-constraint error (P2002) as a duplicate and does not abort', async () => {
    mockFetchMockJobs.mockReturnValue([
      { title: 'Dup', description: 'x', clientName: 'C', source: 'S' },
      { title: 'Other', description: 'y', clientName: 'D', source: 'S' },
    ]);
    mockPrisma.job.create
      .mockRejectedValueOnce({ code: 'P2002' } as any)
      .mockResolvedValueOnce({ id: 'j2', title: 'Other' } as any);

    const { inserted, stats } = await runJobIngestion();

    expect(inserted).toHaveLength(1);
    expect(stats).toMatchObject({ fetched: 2, valid: 2, duplicates: 1, inserted: 1, errors: 0 });
  });

  it('re-throws unexpected DB errors and aborts ingestion', async () => {
    mockFetchMockJobs.mockReturnValue([
      { title: 'Boom', description: 'x', clientName: 'C', source: 'S' },
      { title: 'Next', description: 'y', clientName: 'D', source: 'S' },
    ]);
    mockPrisma.job.create.mockRejectedValue(new Error('connection lost'));

    await expect(runJobIngestion()).rejects.toThrow('connection lost');
  });
});
