import { describe, it, expect, vi, beforeEach, beforeAll, afterAll } from 'vitest';
import { Server } from 'http';
import type { AddressInfo } from 'net';

vi.hoisted(() => {
  process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
  process.env.RATE_LIMIT_WINDOW_MS = '60000';
  process.env.RATE_LIMIT_MAX = '10';
  process.env.JWT_SECRET = 'test-secret-for-auth-tests';
  process.env.JWT_EXPIRES_IN = '24h';
  process.env.FRONTEND_URL = 'http://localhost:3001';
  process.env.NODE_ENV = 'development';
});

vi.mock('../src/lib/prisma', () => ({
  default: {
    user: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
    job: {
      findMany: vi.fn().mockResolvedValue([]),
      findUnique: vi.fn(),
      create: vi.fn().mockResolvedValue({ id: 'j-1', title: 'Test Job', description: 'A test', clientName: 'Co', source: 'mock' }),
      update: vi.fn(),
      delete: vi.fn(),
    },
    analysis: {
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    skill: { findMany: vi.fn().mockResolvedValue([]), findFirst: vi.fn(), create: vi.fn(), delete: vi.fn() },
    portfolioProject: { findMany: vi.fn().mockResolvedValue([]), findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
    userMemory: { findMany: vi.fn().mockResolvedValue([]), upsert: vi.fn(), deleteMany: vi.fn() },
    research: { create: vi.fn() },
    analysisPortfolioMatch: { createMany: vi.fn() },
    fitAssessment: { create: vi.fn() },
    proposal: { create: vi.fn() },
  },
}));

vi.mock('../src/composition/proposalPilot', () => ({
  runProposalPilot: vi.fn(),
}));

import app from '../src/app';
import prisma from '../src/lib/prisma';

const mockPrisma = vi.mocked(prisma);

let server: Server;
let baseUrl: string;

async function request(path: string, init?: RequestInit) {
  const res = await fetch(`${baseUrl}${path}`, init);
  const setCookies = res.headers.getSetCookie?.() || [];
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: res.status, body, headers: res.headers, setCookies };
}

function extractCookie(setCookies: string[], name: string): string | undefined {
  if (!setCookies.length) {
    // Fall back to the raw set-cookie header if getSetCookie not available
    const raw = request as any;
    return undefined;
  }
  for (const cookie of setCookies) {
    if (cookie.startsWith(`${name}=`)) {
      return cookie;
    }
  }
  return undefined;
}

const TEST_USER = {
  id: '550e8400-e29b-41d4-a716-446655440000',
  name: 'Test User',
  email: 'test@example.com',
  passwordHash: '$2b$12$no0RNOOZm3P6zwOHCBIAAOzNoJZl.dkUetqLRSBDLmz4yhGZdfWAy',
  role: 'USER' as const,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const TEST_ADMIN = {
  ...TEST_USER,
  id: '660e8400-e29b-41d4-a716-446655440001',
  email: 'admin@example.com',
  role: 'ADMIN' as const,
};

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

describe('POST /auth/register', () => {
  beforeEach(() => {
    mockPrisma.user.findUnique.mockResolvedValue(null as any);
    mockPrisma.user.create.mockResolvedValue(TEST_USER as any);
  });

  it('registers a new user and returns safe user data', async () => {
    const { status, body, setCookies } = await request('/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Test User', email: 'test@example.com', password: 'securePass1!' }),
    });
    expect(status).toBe(201);
    expect(body).toHaveProperty('id');
    expect(body).toHaveProperty('name', 'Test User');
    expect(body).toHaveProperty('email', 'test@example.com');
    expect(body).toHaveProperty('role', 'USER');
    expect(body).not.toHaveProperty('password');
    expect(body).not.toHaveProperty('passwordHash');
    expect(extractCookie(setCookies, 'auth_token')).toBeDefined();
  });

  it('password is not stored as plaintext', async () => {
    await request('/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Test', email: 'test@example.com', password: 'securePass1!' }),
    });
    const createCall = mockPrisma.user.create.mock.calls[0][0];
    expect(createCall.data.passwordHash).not.toBe('securePass1!');
    expect(createCall.data.passwordHash).toMatch(/^\$2[aby]?\$/);
  });

  it('rejects duplicate email', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(TEST_USER as any);
    const { status, body } = await request('/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Test', email: 'test@example.com', password: 'securePass1!' }),
    });
    expect(status).toBe(409);
    expect(body).toHaveProperty('error', 'An account with this email already exists');
  });

  it('normalizes email to lowercase', async () => {
    await request('/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Test', email: 'TEST@Example.COM', password: 'securePass1!' }),
    });
    const createCall = mockPrisma.user.create.mock.calls[0][0];
    expect(createCall.data.email).toBe('test@example.com');
  });

  it('public registration cannot create ADMIN', async () => {
    await request('/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Admin', email: 'admin@test.com', password: 'securePass1!' }),
    });
    const createCall = mockPrisma.user.create.mock.calls[0][0];
    expect(createCall.data.role).toBe('USER');
  });

  it('rejects short password', async () => {
    const { status } = await request('/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Test', email: 'test@example.com', password: 'short' }),
    });
    expect(status).toBe(400);
  });

  it('rejects invalid email', async () => {
    const { status } = await request('/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Test', email: 'not-an-email', password: 'securePass1!' }),
    });
    expect(status).toBe(400);
  });

  it('rejects missing fields', async () => {
    const { status } = await request('/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(status).toBe(400);
  });
});

describe('POST /auth/login', () => {
  it('logs in with valid credentials', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(TEST_USER as any);

    const { status, body, setCookies } = await request('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'test@example.com', password: 'securePass1!' }),
    });
    expect(status).toBe(200);
    expect(body).toHaveProperty('id');
    expect(body).toHaveProperty('email');
    expect(body).not.toHaveProperty('passwordHash');
    expect(extractCookie(setCookies, 'auth_token')).toBeDefined();
  });

  it('rejects invalid email with 401', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null as any);
    const { status, body } = await request('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'nonexistent@example.com', password: 'securePass1!' }),
    });
    expect(status).toBe(401);
    expect(body).toHaveProperty('error', 'Invalid email or password');
  });

  it('rejects wrong password with 401', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(TEST_USER as any);
    const { status, body } = await request('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'test@example.com', password: 'wrongpassword' }),
    });
    expect(status).toBe(401);
    expect(body).toHaveProperty('error', 'Invalid email or password');
  });

  it('password hash is never returned', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(TEST_USER as any);
    const { body } = await request('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'test@example.com', password: 'securePass1!' }),
    });
    expect(JSON.stringify(body)).not.toContain('passwordHash');
  });
});

describe('POST /auth/logout', () => {
  it('clears the auth cookie', async () => {
    const { status, body, setCookies } = await request('/auth/logout', {
      method: 'POST',
    });
    expect(status).toBe(200);
    expect(body).toHaveProperty('message', 'Logged out successfully');
    const authCookie = extractCookie(setCookies, 'auth_token');
    expect(authCookie).toBeDefined();
    expect(authCookie).toContain('auth_token=;');
  });
});

describe('GET /auth/me', () => {
  it('returns user data when authenticated', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(TEST_USER as any);

    const loginRes = await request('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'test@example.com', password: 'securePass1!' }),
    });
    const authCookie = extractCookie(loginRes.setCookies, 'auth_token');
    expect(authCookie).toBeDefined();

    const { status, body } = await request('/auth/me', {
      headers: { Cookie: authCookie! },
    });
    expect(status).toBe(200);
    expect(body).toHaveProperty('id');
    expect(body).toHaveProperty('email');
    expect(body).not.toHaveProperty('passwordHash');
  });

  it('returns 401 without auth cookie', async () => {
    const { status } = await request('/auth/me');
    expect(status).toBe(401);
  });

  it('returns 401 with invalid token', async () => {
    const { status } = await request('/auth/me', {
      headers: { Cookie: 'auth_token=invalid-token' },
    });
    expect(status).toBe(401);
  });
});

describe('auth middleware', () => {
  it('missing token returns 401', async () => {
    mockPrisma.job.findUnique.mockResolvedValue({
      id: '550e8400-e29b-41d4-a716-446655440000', title: 'Test', description: 'd', clientName: 'Co', source: 'mock',
    } as any);
    const { status } = await request('/jobs/550e8400-e29b-41d4-a716-446655440000/analysis');
    expect(status).toBe(401);
  });

  it('invalid token returns 401', async () => {
    const { status } = await request('/jobs/550e8400-e29b-41d4-a716-446655440000/analysis', {
      headers: { Cookie: 'auth_token=garbage' },
    });
    expect(status).toBe(401);
  });
});

describe('authorization', () => {
  it('USER blocked from ADMIN-only route', async () => {
    const loginRes = await request('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'test@example.com', password: 'securePass1!' }),
    });
    mockPrisma.user.findUnique.mockResolvedValue(TEST_USER as any);
    const authCookie = extractCookie(loginRes.setCookies, 'auth_token');

    const { status } = await request('/admin/jobs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: authCookie! },
      body: JSON.stringify({ title: 'Test', description: 'd', clientName: 'Co', source: 'mock' }),
    });
    expect(status).toBe(403);
  });

  it('ADMIN allowed on ADMIN-only route', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(TEST_ADMIN as any);
    const loginRes = await request('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@example.com', password: 'securePass1!' }),
    });
    const authCookie = extractCookie(loginRes.setCookies, 'auth_token');

    mockPrisma.user.findUnique.mockResolvedValue(TEST_ADMIN as any);

    const { status, body } = await request('/admin/jobs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: authCookie! },
      body: JSON.stringify({ title: 'Test Job', description: 'A test', clientName: 'Co', source: 'mock' }),
    });
    expect(status).toBe(201);
  });
});

describe('GET /jobs/:id/analysis returns persisted proposals', () => {
  it('returns both provider proposals for the authenticated user', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(TEST_USER as any);
    const loginRes = await request('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'test@example.com', password: 'securePass1!' }),
    });
    const authCookie = extractCookie(loginRes.setCookies, 'auth_token');
    expect(authCookie).toBeDefined();

    mockPrisma.job.findUnique.mockResolvedValue({
      id: '550e8400-e29b-41d4-a716-446655440000',
      title: 'Dev', description: 'd', clientName: 'Co', source: 'mock',
    } as any);
    mockPrisma.analysis.findFirst.mockResolvedValue({
      id: 'analysis-1',
      userId: TEST_USER.id,
      jobId: '550e8400-e29b-41d4-a716-446655440000',
      status: 'COMPLETED',
      errorMessage: null,
      research: null,
      fitAssessment: null,
      analysisMatches: [],
      proposals: [
        { id: 'p-groq', provider: 'groq', model: 'groq-model', content: 'Groq proposal body', createdAt: new Date().toISOString() },
        { id: 'p-gemini', provider: 'gemini', model: 'gemini-model', content: 'Gemini proposal body', createdAt: new Date().toISOString() },
      ],
    } as any);

    const { status, body } = await request('/jobs/550e8400-e29b-41d4-a716-446655440000/analysis', {
      headers: { Cookie: authCookie! },
    });
    expect(status).toBe(200);
    expect((body as any).proposals).toHaveLength(2);
    const providers = ((body as any).proposals as { provider: string }[]).map((p) => p.provider);
    expect(providers).toContain('groq');
    expect(providers).toContain('gemini');
    // The legacy single `proposal` field is derived from the leading proposal.
    expect((body as any).proposal?.provider).toBe('groq');
    expect(mockPrisma.analysis.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { jobId: '550e8400-e29b-41d4-a716-446655440000', userId: TEST_USER.id },
      }),
    );
  });

  it('excludes another user analysis via ownership filter', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(TEST_ADMIN as any);
    const loginRes = await request('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@example.com', password: 'securePass1!' }),
    });
    const authCookie = extractCookie(loginRes.setCookies, 'auth_token');
    expect(authCookie).toBeDefined();

    mockPrisma.job.findUnique.mockResolvedValue({
      id: '550e8400-e29b-41d4-a716-446655440000',
      title: 'Dev', description: 'd', clientName: 'Co', source: 'mock',
    } as any);
    // No analysis row belongs to the requesting user -> 404.
    mockPrisma.analysis.findFirst.mockResolvedValue(null as any);

    const { status } = await request('/jobs/550e8400-e29b-41d4-a716-446655440000/analysis', {
      headers: { Cookie: authCookie! },
    });
    expect(status).toBe(404);
    expect(mockPrisma.analysis.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { jobId: '550e8400-e29b-41d4-a716-446655440000', userId: TEST_ADMIN.id },
      }),
    );
  });

  it('rejects unauthenticated access to another user analysis', async () => {
    mockPrisma.job.findUnique.mockResolvedValue({
      id: '550e8400-e29b-41d4-a716-446655440000',
      title: 'Dev', description: 'd', clientName: 'Co', source: 'mock',
    } as any);
    const { status } = await request('/jobs/550e8400-e29b-41d4-a716-446655440000/analysis');
    expect(status).toBe(401);
    expect(mockPrisma.analysis.findFirst).not.toHaveBeenCalled();
  });
});

describe('ownership', () => {
  it('User A cannot access User B memory', async () => {
    const userA = { ...TEST_USER };
    const userB = { ...TEST_USER, id: '770e8400-e29b-41d4-a716-446655440002', email: 'other@example.com' };

    mockPrisma.user.findUnique.mockResolvedValue(userA as any);
    const loginRes = await request('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'test@example.com', password: 'securePass1!' }),
    });
    const authCookie = extractCookie(loginRes.setCookies, 'auth_token');

    mockPrisma.user.findUnique.mockResolvedValue(userB as any);
    const { status } = await request(`/users/${userB.id}/memory`, {
      headers: { Cookie: authCookie! },
    });
    expect(status).toBe(403);
  });

  it('User A cannot access User B profile', async () => {
    const userA = { ...TEST_USER };
    const userB = { ...TEST_USER, id: '770e8400-e29b-41d4-a716-446655440002' };

    mockPrisma.user.findUnique.mockResolvedValue(userA as any);
    const loginRes = await request('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'test@example.com', password: 'securePass1!' }),
    });
    const authCookie = extractCookie(loginRes.setCookies, 'auth_token');

    mockPrisma.user.findUnique.mockResolvedValue(userB as any);
    const { status } = await request(`/profile/${userB.id}/skills`, {
      headers: { Cookie: authCookie! },
    });
    expect(status).toBe(403);
  });
});
