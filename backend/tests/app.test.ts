import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import { Server } from 'http';
import type { AddressInfo } from 'net';

// Resolve the DATABASE_URL and rate-limit env vars BEFORE app.ts (and the
// rateLimiter/errorHandler chain) is imported, since those read env at load.
vi.hoisted(() => {
  process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
  process.env.RATE_LIMIT_WINDOW_MS = '60000';
  process.env.RATE_LIMIT_MAX = '10';
  process.env.JWT_SECRET = 'test-secret-for-app-tests';
  process.env.JWT_EXPIRES_IN = '24h';
  process.env.FRONTEND_URL = 'http://localhost:3001';
  process.env.NODE_ENV = 'development';
});

vi.mock('../src/lib/prisma', () => {
  return {
    default: {
      job: {
        findMany: vi.fn(),
        findUnique: vi.fn(),
        count: vi.fn(),
      },
      $transaction: vi.fn((queries: Promise<unknown>[]) => Promise.all(queries)),
      analysis: {
        findFirst: vi.fn(),
      },
      user: { findUnique: vi.fn() },
      userMemory: {
        findMany: vi.fn(),
        upsert: vi.fn(),
        deleteMany: vi.fn(),
      },
    },
  };
});

vi.mock('../src/composition/proposalPilot', () => ({
  runProposalPilot: vi.fn(),
}));

// Mock auth middleware to auto-attach a user for integration tests
vi.mock('../src/auth/auth.middleware', () => ({
  authenticate: vi.fn((req: any, _res: any, next: any) => {
    req.user = { userId: '660e8400-e29b-41d4-a716-446655440001', role: 'USER' };
    next();
  }),
  authorizeRoles: vi.fn(() => (_req: any, _res: any, next: any) => next()),
}));

import app from '../src/app';
import prisma from '../src/lib/prisma';
import { runProposalPilot } from '../src/composition/proposalPilot';

const mockPrisma = vi.mocked(prisma);
const mockRunProposalPilot = vi.mocked(runProposalPilot);

const UUID = '550e8400-e29b-41d4-a716-446655440000';
const UUID_B = '660e8400-e29b-41d4-a716-446655440001';

let server: Server;
let baseUrl: string;

async function request(path: string, init?: RequestInit) {
  const res = await fetch(`${baseUrl}${path}`, init);
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: res.status, body, headers: res.headers };
}

beforeAll(async () => {
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const address = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${address.port}`;
      resolve();
    });
  });
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe('GET /health', () => {
  it('returns ok', async () => {
    const { status, body } = await request('/health');
    expect(status).toBe(200);
    expect(body).toEqual({ status: 'ok' });
  });
});

describe('GET /jobs', () => {
  it('returns the first page with default pagination', async () => {
    mockPrisma.job.findMany.mockResolvedValue([
      { id: UUID, title: 'Dev', description: 'd', clientName: 'Co', source: 'mock' },
    ] as any);
    mockPrisma.job.count.mockResolvedValue(12);
    const { status, body } = await request('/jobs');
    expect(status).toBe(200);
    expect(body).toEqual({
      jobs: [{ id: UUID, title: 'Dev', description: 'd', clientName: 'Co', source: 'mock' }],
      total: 12,
      page: 1,
      totalPages: 2,
    });
    expect(mockPrisma.job.findMany).toHaveBeenCalledWith({ skip: 0, take: 10 });
  });

  it('supports a custom page and limit', async () => {
    mockPrisma.job.findMany.mockResolvedValue([] as any);
    mockPrisma.job.count.mockResolvedValue(12);
    const { status, body } = await request('/jobs?page=2&limit=10');
    expect(status).toBe(200);
    expect(body).toEqual({ jobs: [], total: 12, page: 2, totalPages: 2 });
    expect(mockPrisma.job.findMany).toHaveBeenCalledWith({ skip: 10, take: 10 });
  });

  it('returns an empty page when the requested page is beyond available results', async () => {
    mockPrisma.job.findMany.mockResolvedValue([] as any);
    mockPrisma.job.count.mockResolvedValue(5);
    const { status, body } = await request('/jobs?page=9&limit=10');
    expect(status).toBe(200);
    expect(body).toEqual({ jobs: [], total: 5, page: 9, totalPages: 1 });
  });

  it('returns totalPages 0 for an empty job list', async () => {
    mockPrisma.job.findMany.mockResolvedValue([] as any);
    mockPrisma.job.count.mockResolvedValue(0);
    const { status, body } = await request('/jobs');
    expect(status).toBe(200);
    expect(body).toEqual({ jobs: [], total: 0, page: 1, totalPages: 0 });
  });

  it('rejects an invalid page with 400', async () => {
    for (const bad of ['abc', '0', '-1', '1.5', '']) {
      const { status, body } = await request(`/jobs?page=${encodeURIComponent(bad)}`);
      expect(status).toBe(400);
      expect((body as any).error).toBeDefined();
    }
  });

  it('rejects an invalid limit with 400', async () => {
    for (const bad of ['abc', '0', '-3', '2.5', '', '1000']) {
      const { status, body } = await request(`/jobs?limit=${encodeURIComponent(bad)}`);
      expect(status).toBe(400);
      expect((body as any).error).toBeDefined();
    }
  });

  it('rejects a page above the maximum as an invalid input', async () => {
    mockPrisma.job.findMany.mockResolvedValue([] as any);
    mockPrisma.job.count.mockResolvedValue(60);
    const { status, body } = await request('/jobs?page=2&limit=100');
    expect(status).toBe(400);
    expect((body as any).error).toBeDefined();
  });
});

describe('GET /jobs/:id', () => {
  it('returns a job by id', async () => {
    mockPrisma.job.findUnique.mockResolvedValue({
      id: UUID, title: 'Dev', description: 'd', clientName: 'Co', source: 'mock',
    } as any);
    const { status, body } = await request(`/jobs/${UUID}`);
    expect(status).toBe(200);
    expect((body as any).id).toBe(UUID);
  });

  it('rejects a non-UUID id with 400', async () => {
    const { status, body } = await request('/jobs/not-a-uuid');
    expect(status).toBe(400);
    expect(body).toEqual({ error: 'Invalid job id' });
  });

  it('returns 404 when job not found', async () => {
    mockPrisma.job.findUnique.mockResolvedValue(null as any);
    const { status } = await request(`/jobs/${UUID}`);
    expect(status).toBe(404);
  });
});

describe('GET /jobs/:id/analysis', () => {
  it('returns the latest analysis with related entities', async () => {
    mockPrisma.job.findUnique.mockResolvedValue({
      id: UUID, title: 'Dev', description: 'd', clientName: 'Co', source: 'mock',
    } as any);
    mockPrisma.analysis.findFirst.mockResolvedValue({
      id: 'a-1', userId: UUID_B, status: 'COMPLETED', research: null, fitAssessment: null, proposal: null, analysisMatches: [],
    } as any);
    const { status, body } = await request(`/jobs/${UUID}/analysis`);
    expect(status).toBe(200);
    expect((body as any).id).toBe('a-1');
    expect(mockPrisma.analysis.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { jobId: UUID, userId: UUID_B },
        orderBy: { createdAt: 'desc' },
      }),
    );
  });

  it('rejects a non-UUID job id with 400', async () => {
    const { status, body } = await request('/jobs/nope/analysis');
    expect(status).toBe(400);
    expect(body).toEqual({ error: 'Invalid job id' });
  });

  it('returns 404 when the job does not exist', async () => {
    mockPrisma.job.findUnique.mockResolvedValue(null as any);
    const { status } = await request(`/jobs/${UUID}/analysis`);
    expect(status).toBe(404);
  });

  it('returns 404 when no analysis exists for the job', async () => {
    mockPrisma.job.findUnique.mockResolvedValue({
      id: UUID, title: 'Dev', description: 'd', clientName: 'Co', source: 'mock',
    } as any);
    mockPrisma.analysis.findFirst.mockResolvedValue(null as any);
    const { status, body } = await request(`/jobs/${UUID}/analysis`);
    expect(status).toBe(404);
    expect(body).toEqual({ error: 'No analysis found for this job' });
  });

  it('returns all provider proposals for the analysis (Groq + Gemini)', async () => {
    mockPrisma.job.findUnique.mockResolvedValue({
      id: UUID, title: 'Dev', description: 'd', clientName: 'Co', source: 'mock',
    } as any);
    mockPrisma.analysis.findFirst.mockResolvedValue({
      id: 'a-1',
      userId: UUID_B,
      status: 'COMPLETED',
      research: null,
      fitAssessment: null,
      proposal: null,
      analysisMatches: [],
      proposals: [
        { id: 'p-1', provider: 'groq', model: 'llama-3.3-70b-versatile', status: 'COMPLETED', content: 'Groq proposal' },
        { id: 'p-2', provider: 'gemini', model: 'gemini-2.5-flash', status: 'COMPLETED', content: 'Gemini proposal' },
      ],
    } as any);
    const { status, body } = await request(`/jobs/${UUID}/analysis`);
    expect(status).toBe(200);
    expect((body as any).proposals).toHaveLength(2);
    const providers = ((body as any).proposals as { provider: string }[]).map((p) => p.provider);
    expect(providers).toEqual(['groq', 'gemini']);
    // The legacy single `proposal` field is derived from the leading proposal.
    expect((body as any).proposal?.provider).toBe('groq');
  });
});

describe('POST /jobs/:id/analyze', () => {
  it('runs the pipeline and returns COMPLETED using authenticated user', async () => {
    mockRunProposalPilot.mockResolvedValue({
      analysisId: 'a-1', status: 'completed',
    });
    const { status, body } = await request(`/jobs/${UUID}/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(status).toBe(200);
    expect(body).toEqual({ analysisId: 'a-1', status: 'COMPLETED' });
    expect(mockRunProposalPilot).toHaveBeenCalledWith(UUID, UUID_B);
  });

  it('returns 404 when the user is not found', async () => {
    mockRunProposalPilot.mockResolvedValue({
      analysisId: '', status: 'failed', errorMessage: 'User not found',
    });
    const { status, body } = await request(`/jobs/${UUID}/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(status).toBe(404);
    expect(body).toEqual({ error: 'User not found' });
  });
});

describe('memory endpoints', () => {
  it('GET /users/:id/memory returns stored preferences', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: UUID_B, name: 'A', email: 'a@a.com' } as any);
    mockPrisma.userMemory.findMany.mockResolvedValue([
      { id: 'm-1', userId: UUID_B, key: 'tone', value: 'professional', createdAt: new Date(), updatedAt: new Date() },
    ] as any);
    const { status, body } = await request(`/users/${UUID_B}/memory`);
    expect(status).toBe(200);
    expect(body).toHaveLength(1);
    expect((body as any)[0].key).toBe('tone');
  });

  it('PUT /users/:id/memory/:key upserts a preference', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: UUID_B, name: 'A', email: 'a@a.com' } as any);
    mockPrisma.userMemory.upsert.mockResolvedValue({
      id: 'm-1', userId: UUID_B, key: 'tone', value: 'professional', createdAt: new Date(), updatedAt: new Date(),
    } as any);
    const { status, body } = await request(`/users/${UUID_B}/memory/tone`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value: 'professional' }),
    });
    expect(status).toBe(200);
    expect((body as any).key).toBe('tone');
  });

  it('DELETE /users/:id/memory/:key deletes a preference (204)', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: UUID_B, name: 'A', email: 'a@a.com' } as any);
    mockPrisma.userMemory.deleteMany.mockResolvedValue({ count: 1 });
    const { status } = await request(`/users/${UUID_B}/memory/tone`, { method: 'DELETE' });
    expect(status).toBe(204);
  });

  it('GET /users/:id/memory returns 403 for another user', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: UUID, name: 'A', email: 'a@a.com' } as any);
    const { status } = await request(`/users/${UUID}/memory`);
    expect(status).toBe(403);
  });
});

describe('notFound + errorHandler wiring', () => {
  it('returns 404 for an unknown route', async () => {
    const { status, body } = await request('/does-not-exist');
    expect(status).toBe(404);
    expect(body).toEqual({ error: 'Not Found' });
  });

  it('returns 404 for an unknown nested path', async () => {
    const { status, body } = await request('/no/such/route');
    expect(status).toBe(404);
    expect(body).toEqual({ error: 'Not Found' });
  });

  it('returns 500 via the error handler when a controller throws asynchronously', async () => {
    mockPrisma.job.findMany.mockRejectedValue(new Error('db exploded'));
    const { status, body } = await request('/jobs');
    expect(status).toBe(500);
    expect(body).toEqual({ error: 'Internal Server Error' });
  });
});

describe('rate limiter on analyze', () => {
  it('applies after the configured limit is exceeded', async () => {
    mockRunProposalPilot.mockResolvedValue({ analysisId: 'a-1', status: 'completed' });

    // Consume the limit (default max 10) plus one.
    for (let i = 0; i < 11; i++) {
      await request(`/jobs/${UUID}/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
    }

    const { status } = await request(`/jobs/${UUID}/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });

    expect(status).toBe(429);
  });
});
