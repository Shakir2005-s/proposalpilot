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

  it('executes both providers and passes the identical shared context/prompt to each', async () => {
    const groqPrompts: string[] = [];
    const geminiPrompts: string[] = [];
    const groq = {
      getProviderName: () => 'groq',
      getModelName: () => 'llama-3.3-70b-versatile',
      generate: vi.fn(async (prompt: string) => {
        groqPrompts.push(prompt);
        return { success: true, output: JSON.stringify({ proposalText: 'Groq proposal' }) };
      }),
    };
    const gemini = {
      getProviderName: () => 'gemini',
      getModelName: () => 'gemini-2.5-flash',
      generate: vi.fn(async (prompt: string) => {
        geminiPrompts.push(prompt);
        return { success: true, output: JSON.stringify({ proposalText: 'Gemini proposal' }) };
      }),
    };

    const pilot = createProposalPilot({ llm: groq as any, secondaryLlm: gemini as any });
    const result = await pilot.runProposalPilot('j-1', 'u-1');

    expect(result.status).toBe('completed');
    expect(groq.generate).toHaveBeenCalledTimes(1);
    expect(gemini.generate).toHaveBeenCalledTimes(1);
    // Both providers must receive the exact same instructions/context.
    expect(geminiPrompts).toHaveLength(1);
    expect(groqPrompts[0]).toBe(geminiPrompts[0]);
    // The shared context contains the job, research, portfolio and fit score.
    expect(groqPrompts[0]).toContain('Senior React Developer');
    expect(groqPrompts[0]).toContain('Research summary');
    expect(groqPrompts[0]).toContain('Relevant experience');
    expect(groqPrompts[0]).toContain('85');
  });

  it('persists both provider outcomes with status when both succeed', async () => {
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

    expect(result.status).toBe('completed');
    expect(mockPrisma.proposal.create).toHaveBeenCalledTimes(2);
    expect(mockPrisma.proposal.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ analysisId: 'a-1', provider: 'groq', status: 'COMPLETED' }),
    });
    expect(mockPrisma.proposal.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ analysisId: 'a-1', provider: 'gemini', status: 'COMPLETED' }),
    });
  });

  it('partial failure: one provider succeeds, the other FAILED, analysis stays COMPLETED', async () => {
    const groq = {
      getProviderName: () => 'groq',
      getModelName: () => 'llama-3.3-70b-versatile',
      generate: vi.fn().mockResolvedValue({ success: true, output: JSON.stringify({ proposalText: 'Groq proposal' }) }),
    };
    const gemini = {
      getProviderName: () => 'gemini',
      getModelName: () => 'gemini-2.5-flash',
      generate: vi.fn().mockRejectedValue(new Error('Gemini provider is temporarily unavailable')),
    };

    const pilot = createProposalPilot({ llm: groq as any, secondaryLlm: gemini as any });
    const result = await pilot.runProposalPilot('j-1', 'u-1');

    // Analysis is COMPLETED because at least one provider produced a proposal.
    expect(result).toEqual({ analysisId: 'a-1', status: 'completed' });
    expect(mockPrisma.analysis.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'COMPLETED' }) }),
    );

    // Both providers persisted: groq COMPLETED, gemini FAILED.
    expect(mockPrisma.proposal.create).toHaveBeenCalledTimes(2);
    expect(mockPrisma.proposal.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ analysisId: 'a-1', provider: 'groq', status: 'COMPLETED', content: 'Groq proposal' }),
    });
    expect(mockPrisma.proposal.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ analysisId: 'a-1', provider: 'gemini', status: 'FAILED', content: '' }),
    });
  });

  it('both providers fail: both FAILED persisted and analysis becomes FAILED', async () => {
    const groq = {
      getProviderName: () => 'groq',
      getModelName: () => 'llama-3.3-70b-versatile',
      generate: vi.fn().mockRejectedValue(new Error('Groq is down')),
    };
    const gemini = {
      getProviderName: () => 'gemini',
      getModelName: () => 'gemini-2.5-flash',
      generate: vi.fn().mockRejectedValue(new Error('Gemini is down')),
    };

    const pilot = createProposalPilot({ llm: groq as any, secondaryLlm: gemini as any });
    const result = await pilot.runProposalPilot('j-1', 'u-1');

    expect(result.status).toBe('failed');
    expect(result.errorMessage).toBe('Proposal generation failed');
    // Both failed outcomes are still persisted as FAILED records.
    expect(mockPrisma.proposal.create).toHaveBeenCalledTimes(2);
    expect(mockPrisma.proposal.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ analysisId: 'a-1', provider: 'groq', status: 'FAILED', errorMessage: 'Groq is down' }),
    });
    expect(mockPrisma.proposal.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ analysisId: 'a-1', provider: 'gemini', status: 'FAILED', errorMessage: 'Gemini is down' }),
    });
    expect(mockPrisma.analysis.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'FAILED' }) }),
    );
  });
});
