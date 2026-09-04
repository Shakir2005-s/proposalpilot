import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createProposalPilot } from '../src/agents/supervisor';
import prisma from '../src/lib/prisma';

vi.mock('../src/lib/prisma', () => {
  const mock = {
    user: { findUnique: vi.fn() },
    job: { findUnique: vi.fn() },
    portfolioProject: { findMany: vi.fn() },
    skill: { findMany: vi.fn() },
    analysis: { create: vi.fn(), update: vi.fn() },
    research: { create: vi.fn() },
    analysisPortfolioMatch: { createMany: vi.fn() },
    fitAssessment: { create: vi.fn() },
    proposal: { create: vi.fn() },
  };
  return { default: mock };
});

vi.mock('../src/agents/researchAgent', () => ({
  createResearchAgent: vi.fn(() => ({
    runResearch: vi.fn().mockResolvedValue({
      agent: 'researchAgent',
      data: { summary: 'Research summary', sources: ['https://example.com'] },
    }),
  })),
}));

vi.mock('../src/agents/portfolioAgent', () => ({
  createPortfolioAgent: vi.fn(() => ({
    runPortfolio: vi.fn().mockResolvedValue({
      agent: 'portfolioAgent',
      data: { matches: [{ portfolioProjectId: 'pp-1', relevanceReason: 'Relevant experience' }] },
    }),
  })),
}));

vi.mock('../src/agents/fitScoreAgent', () => ({
  createFitScoreAgent: vi.fn(() => ({
    runFitScore: vi.fn().mockResolvedValue({
      agent: 'fitScoreAgent',
      data: { score: 85, recommendation: 'Strong fit', strengths: ['React'], gaps: [] },
    }),
  })),
}));

const mockPrisma = vi.mocked(prisma);

beforeEach(() => {
  vi.clearAllMocks();

  mockPrisma.user.findUnique.mockResolvedValue({ id: 'u-1', name: 'Tester', email: 't@test.com' } as any);
  mockPrisma.job.findUnique.mockResolvedValue({
    id: 'j-1',
    title: 'Senior React Developer',
    description: 'Build React app',
    clientName: 'Acme',
    source: 'mock',
  } as any);
  mockPrisma.portfolioProject.findMany.mockResolvedValue([
    { id: 'pp-1', userId: 'u-1', title: 'Dashboard', description: 'React app', url: 'https://example.com' },
  ] as any);
  mockPrisma.skill.findMany.mockResolvedValue([
    { id: 's-1', userId: 'u-1', name: 'React' },
  ] as any);
  mockPrisma.analysis.create.mockResolvedValue({ id: 'a-1' } as any);
  mockPrisma.analysis.update.mockResolvedValue({} as any);
  mockPrisma.research.create.mockResolvedValue({} as any);
  mockPrisma.analysisPortfolioMatch.createMany.mockResolvedValue({ count: 1 } as any);
  mockPrisma.fitAssessment.create.mockResolvedValue({} as any);
  mockPrisma.proposal.create.mockResolvedValue({} as any);
});

describe('Model comparison flow', () => {
  it('persists both Groq and Gemini proposals under the same analysis when both providers are configured', async () => {
    const groq = {
      getProviderName: () => 'groq',
      getModelName: () => 'llama-3.3-70b-versatile',
      generate: vi.fn().mockResolvedValue({ success: true, output: JSON.stringify({ proposalText: 'Groq proposal' }) }),
    };
    const gemini = {
      getProviderName: () => 'gemini',
      getModelName: () => 'gemini-2.5-flash',
      generate: vi.fn().mockResolvedValue({ success: true, output: JSON.stringify({ proposalText: 'Gemini proposal' }) }),
    };

    const pilot = createProposalPilot({ llm: groq as any, secondaryLlm: gemini as any });
    const result = await pilot.runProposalPilot('j-1', 'u-1');

    expect(result).toEqual({ analysisId: 'a-1', status: 'completed' });
    expect(mockPrisma.proposal.create).toHaveBeenCalledTimes(2);
    expect(mockPrisma.proposal.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ analysisId: 'a-1', provider: 'groq', model: 'llama-3.3-70b-versatile', content: 'Groq proposal' }),
    });
    expect(mockPrisma.proposal.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ analysisId: 'a-1', provider: 'gemini', model: 'gemini-2.5-flash', content: 'Gemini proposal' }),
    });
  });
});
