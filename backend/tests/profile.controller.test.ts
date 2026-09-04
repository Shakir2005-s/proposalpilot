import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../src/lib/prisma', () => ({
  default: {
    user: { findUnique: vi.fn() },
    skill: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      delete: vi.fn(),
    },
    portfolioProject: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
  },
}));

import prisma from '../src/lib/prisma';
import {
  getUserSkills,
  createUserSkill,
  deleteUserSkill,
  getUserPortfolioProjects,
  createUserPortfolioProject,
  updateUserPortfolioProject,
  deleteUserPortfolioProject,
} from '../src/controllers/profile.controller';

const mockPrisma = vi.mocked(prisma);

function mockReq(overrides: { params?: Record<string, string>; body?: any; user?: { userId: string; role: string } } = {}) {
  return { params: overrides.params || {}, body: overrides.body || {}, user: overrides.user || undefined } as any;
}

function mockRes() {
  const res: any = {};
  res.status = vi.fn(() => res);
  res.json = vi.fn(() => res);
  res.end = vi.fn(() => res);
  return res;
}

const UUID = '550e8400-e29b-41d4-a716-446655440000';

beforeEach(() => {
  vi.clearAllMocks();
  mockPrisma.user.findUnique.mockResolvedValue({ id: UUID, name: 'A', email: 'a@a.com' } as any);
});

describe('profile skill endpoints', () => {
  it('lists skills for a user using the Skill table', async () => {
    mockPrisma.skill.findMany.mockResolvedValue([
      { id: 's-1', userId: UUID, name: 'TypeScript' },
    ] as any);

    const res = mockRes();
    await getUserSkills(mockReq({ params: { id: UUID }, user: { userId: UUID, role: 'USER' } }), res, vi.fn());

    expect(res.json).toHaveBeenCalledWith([
      { id: 's-1', userId: UUID, name: 'TypeScript' },
    ]);
  });

  it('creates a skill and rejects duplicates', async () => {
    mockPrisma.skill.findFirst.mockResolvedValue({ id: '11111111-1111-4111-8111-111111111111', userId: UUID, name: 'React' } as any);
    const res = mockRes();

    await createUserSkill(mockReq({ params: { id: UUID }, body: { name: 'React' }, user: { userId: UUID, role: 'USER' } }), res, vi.fn());

    expect(res.status).toHaveBeenCalledWith(409);
  });

  it('returns 403 when accessing another user skills', async () => {
    const OTHER = '660e8400-e29b-41d4-a716-446655440001';
    const res = mockRes();
    await getUserSkills(mockReq({ params: { id: OTHER }, user: { userId: UUID, role: 'USER' } }), res, vi.fn());
    expect(res.status).toHaveBeenCalledWith(403);
  });
});

describe('profile portfolio endpoints', () => {
  it('lists portfolio projects for a user using PortfolioProject table', async () => {
    mockPrisma.portfolioProject.findMany.mockResolvedValue([
      { id: '22222222-2222-4222-8222-222222222222', userId: UUID, title: 'ProposalPilot', description: 'AI workflow', url: 'https://example.com' },
    ] as any);

    const res = mockRes();
    await getUserPortfolioProjects(mockReq({ params: { id: UUID }, user: { userId: UUID, role: 'USER' } }), res, vi.fn());

    expect(res.json).toHaveBeenCalledWith([
      { id: '22222222-2222-4222-8222-222222222222', userId: UUID, title: 'ProposalPilot', description: 'AI workflow', url: 'https://example.com' },
    ]);
  });

  it('updates a portfolio project by id', async () => {
    const projectId = '33333333-3333-4333-8333-333333333333';
    mockPrisma.portfolioProject.findUnique.mockResolvedValue({
      id: projectId, userId: UUID, title: 'Old', description: 'old', url: 'https://old.example.com',
    } as any);
    mockPrisma.portfolioProject.update.mockResolvedValue({
      id: projectId, userId: UUID, title: 'New', description: 'new', url: 'https://new.example.com',
    } as any);

    const res = mockRes();
    await updateUserPortfolioProject(
      mockReq({ params: { id: UUID, projectId }, body: { title: 'New', description: 'new', url: 'https://new.example.com' }, user: { userId: UUID, role: 'USER' } }),
      res,
      vi.fn(),
    );

    expect(res.json).toHaveBeenCalledWith({
      id: projectId, userId: UUID, title: 'New', description: 'new', url: 'https://new.example.com',
    });
  });
});
