import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../src/lib/prisma', () => {
  const mock = {
    user: { findUnique: vi.fn().mockResolvedValue({ id: 'u-001', name: 'Test User', email: 't@t.com' }) },
    job: { findUnique: vi.fn().mockResolvedValue({ id: 'j-001', title: 'Dev', description: 'desc', clientName: 'Co', source: 'mock' }) },
    portfolioProject: { findMany: vi.fn().mockResolvedValue([
      { id: 'pp-001', userId: 'u-001', title: 'Proj1', description: 'd', url: 'http://1' },
      { id: 'pp-002', userId: 'u-001', title: 'Proj2', description: 'd', url: 'http://2' },
    ]) },
    skill: { findMany: vi.fn().mockResolvedValue([
      { id: 's-001', userId: 'u-001', name: 'TypeScript' },
      { id: 's-002', userId: 'u-001', name: 'React' },
    ]) },
    analysis: {
      create: vi.fn().mockResolvedValue({ id: 'a-001' }),
      update: vi.fn().mockResolvedValue({}),
    },
    research: { create: vi.fn().mockResolvedValue({}) },
    analysisPortfolioMatch: { createMany: vi.fn().mockResolvedValue({}) },
    fitAssessment: { create: vi.fn().mockResolvedValue({}) },
    proposal: { create: vi.fn().mockResolvedValue({}) },
  };
  return { default: mock };
});

vi.mock('../src/agents/researchAgent', () => ({
  createResearchAgent: vi.fn(() => ({
    runResearch: vi.fn().mockResolvedValue({
      agent: 'researchAgent',
      data: { summary: 'Research summary', sources: ['src1'] },
    }),
  })),
}));

vi.mock('../src/agents/portfolioAgent', () => ({
  createPortfolioAgent: vi.fn(() => ({
    runPortfolio: vi.fn().mockResolvedValue({
      agent: 'portfolioAgent',
      data: {
        matches: [
          { portfolioProjectId: 'pp-001', relevanceReason: 'Relevant to job' },
          { portfolioProjectId: 'pp-002', relevanceReason: 'Also relevant' },
        ],
      },
    }),
  })),
}));

vi.mock('../src/agents/fitScoreAgent', () => ({
  createFitScoreAgent: vi.fn(() => ({
    runFitScore: vi.fn().mockResolvedValue({
      agent: 'fitScoreAgent',
      data: { score: 85, recommendation: 'Recommend applying', strengths: ['Good'], gaps: ['Minor'] },
    }),
  })),
}));

vi.mock('../src/agents/writerAgent', () => ({
  createWriterAgent: vi.fn(() => ({
    runWriter: vi.fn().mockResolvedValue({
      agent: 'writerAgent',
      data: { proposalText: 'Dear hiring manager...' },
    }),
  })),
}));

import { createProposalPilot } from '../src/agents/supervisor';
import prisma from '../src/lib/prisma';
import { createResearchAgent } from '../src/agents/researchAgent';
import { createPortfolioAgent } from '../src/agents/portfolioAgent';
import { createFitScoreAgent } from '../src/agents/fitScoreAgent';
import { createWriterAgent } from '../src/agents/writerAgent';

const mockPrisma = vi.mocked(prisma);

function makeLlm(delayMs = 0) {
  return {
    generate: vi.fn(async () => {
      if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
      return { success: true, output: null };
    }),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockPrisma.user.findUnique.mockResolvedValue({ id: 'u-001', name: 'Test User', email: 't@t.com' } as any);
  mockPrisma.job.findUnique.mockResolvedValue({ id: 'j-001', title: 'Dev', description: 'desc', clientName: 'Co', source: 'mock' } as any);
  mockPrisma.portfolioProject.findMany.mockResolvedValue([
    { id: 'pp-001', userId: 'u-001', title: 'Proj1', description: 'd', url: 'http://1' },
    { id: 'pp-002', userId: 'u-001', title: 'Proj2', description: 'd', url: 'http://2' },
  ] as any);
  mockPrisma.skill.findMany.mockResolvedValue([
    { id: 's-001', userId: 'u-001', name: 'TypeScript' },
    { id: 's-002', userId: 'u-001', name: 'React' },
  ] as any);
  mockPrisma.analysis.create.mockResolvedValue({ id: 'a-001' } as any);
  mockPrisma.analysis.update.mockResolvedValue({} as any);
  mockPrisma.research.create.mockResolvedValue({} as any);
  mockPrisma.analysisPortfolioMatch.createMany.mockResolvedValue({} as any);
  mockPrisma.fitAssessment.create.mockResolvedValue({} as any);
  mockPrisma.proposal.create.mockResolvedValue({} as any);
});

describe('Supervisor workflow', () => {
  it('successful workflow creates Analysis, runs all stages, persists results, marks COMPLETED', async () => {
    const pilot = createProposalPilot({ llm: makeLlm() });
    const result = await pilot.runProposalPilot('j-001', 'u-001');

    expect(result).toEqual({ analysisId: 'a-001', status: 'completed' });

    expect(mockPrisma.user.findUnique).toHaveBeenCalledWith({ where: { id: 'u-001' } });
    expect(mockPrisma.job.findUnique).toHaveBeenCalledWith({ where: { id: 'j-001' } });
    expect(mockPrisma.portfolioProject.findMany).toHaveBeenCalledWith({ where: { userId: 'u-001' } });

    expect(mockPrisma.analysis.create).toHaveBeenCalledWith({
      data: { userId: 'u-001', jobId: 'j-001', status: 'RUNNING', errorMessage: null },
    });

    expect(mockPrisma.research.create).toHaveBeenCalledWith({
      data: { analysisId: 'a-001', summary: 'Research summary', sources: ['src1'] },
    });

    expect(mockPrisma.analysisPortfolioMatch.createMany).toHaveBeenCalledWith({
      data: [
        { analysisId: 'a-001', portfolioProjectId: 'pp-001', relevanceReason: 'Relevant to job' },
        { analysisId: 'a-001', portfolioProjectId: 'pp-002', relevanceReason: 'Also relevant' },
      ],
    });

    expect(mockPrisma.fitAssessment.create).toHaveBeenCalledWith({
      data: { analysisId: 'a-001', score: 85, recommendation: 'Recommend applying', strengths: ['Good'], gaps: ['Minor'] },
    });

    expect(mockPrisma.proposal.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        analysisId: 'a-001',
        provider: 'groq',
        model: 'default',
        status: 'COMPLETED',
        content: 'Dear hiring manager...',
      }),
    });

    expect(mockPrisma.analysis.update).toHaveBeenLastCalledWith({
      where: { id: 'a-001' },
      data: { status: 'COMPLETED', errorMessage: null },
    });
  });

  it('returns failed status when user not found', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);
    const pilot = createProposalPilot({ llm: makeLlm() });
    const result = await pilot.runProposalPilot('j-001', 'missing-user');

    expect(result.status).toBe('failed');
    expect(result.errorMessage).toBe('User not found');
    expect(mockPrisma.analysis.create).not.toHaveBeenCalled();
  });

  it('passes userId to the Writer so memory retrieval is user-scoped', async () => {
    const pilot = createProposalPilot({ llm: makeLlm() });
    await pilot.runProposalPilot('j-001', 'u-001');

    const writerMock = vi.mocked(createWriterAgent).mock.results[0].value.runWriter;
    const writerCall = writerMock.mock.calls[0];
    const payload = writerCall[0].payload as any;
    expect(payload.userId).toBe('u-001');
  });

  it('returns failed status when job not found', async () => {
    mockPrisma.job.findUnique.mockResolvedValue(null);
    const pilot = createProposalPilot({ llm: makeLlm() });
    const result = await pilot.runProposalPilot('missing-job', 'u-001');

    expect(result.status).toBe('failed');
    expect(result.errorMessage).toBe('Job not found');
    expect(mockPrisma.analysis.create).not.toHaveBeenCalled();
  });

  it('all four persistence operations are called in successful workflow', async () => {
    const pilot = createProposalPilot({ llm: makeLlm() });
    await pilot.runProposalPilot('j-001', 'u-001');

    expect(mockPrisma.research.create).toHaveBeenCalledTimes(1);
    expect(mockPrisma.analysisPortfolioMatch.createMany).toHaveBeenCalledTimes(1);
    expect(mockPrisma.fitAssessment.create).toHaveBeenCalledTimes(1);
    expect(mockPrisma.proposal.create).toHaveBeenCalledTimes(1);
  });

  it('Analysis starts as RUNNING', async () => {
    const pilot = createProposalPilot({ llm: makeLlm() });
    await pilot.runProposalPilot('j-001', 'u-001');

    expect(mockPrisma.analysis.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ status: 'RUNNING' }),
    });
  });

  it('successful workflow leaves errorMessage null', async () => {
    const pilot = createProposalPilot({ llm: makeLlm() });
    const result = await pilot.runProposalPilot('j-001', 'u-001');

    expect(result.status).toBe('completed');
    expect(result.errorMessage).toBeUndefined();
    const completedUpdate = mockPrisma.analysis.update.mock.calls.find(
      (c) => c[0]?.data?.status === 'COMPLETED'
    );
    expect(completedUpdate).toBeDefined();
    expect(completedUpdate![0].data.errorMessage).toBeNull();
  });
});

describe('Research + Portfolio concurrency', () => {
  it('research and portfolio agents execute concurrently', async () => {
    let active = 0;
    let maxConcurrent = 0;

    const trackingLlm = {
      generate: vi.fn(async () => {
        active++;
        if (active > maxConcurrent) maxConcurrent = active;
        await new Promise((r) => setTimeout(r, 100));
        active--;
        return { success: true, output: null };
      }),
    };

    const researchRun = vi.fn(async () => {
      await trackingLlm.generate('research');
      return { agent: 'researchAgent', data: { summary: 'Research summary', sources: ['src1'] } };
    });
    const portfolioRun = vi.fn(async () => {
      await trackingLlm.generate('portfolio');
      return { agent: 'portfolioAgent', data: { matches: [] } };
    });

    vi.mocked(createResearchAgent).mockReturnValueOnce({ runResearch: researchRun } as any);
    vi.mocked(createPortfolioAgent).mockReturnValueOnce({ runPortfolio: portfolioRun } as any);

    const pilot = createProposalPilot({ llm: makeLlm() });
    const result = await pilot.runProposalPilot('j-001', 'u-001');

    expect(result.status).toBe('completed');
    expect(maxConcurrent).toBeGreaterThanOrEqual(2);
  });

  it('fit does not execute until both research and portfolio complete', async () => {
    const trace: string[] = [];
    const researchStart = { resolve: () => {} };
    const portfolioStart = { resolve: () => {} };
    const researchGate = new Promise<void>((r) => { (researchStart as any).resolve = r; });
    const portfolioGate = new Promise<void>((r) => { (portfolioStart as any).resolve = r; });

    vi.mocked(createResearchAgent).mockReturnValueOnce({
      runResearch: vi.fn(async () => {
        trace.push('research:start');
        await researchGate;
        trace.push('research:end');
        return { agent: 'researchAgent', data: { summary: 'r', sources: [] } };
      }),
    } as any);

    vi.mocked(createPortfolioAgent).mockReturnValueOnce({
      runPortfolio: vi.fn(async () => {
        trace.push('portfolio:start');
        await portfolioGate;
        trace.push('portfolio:end');
        return { agent: 'portfolioAgent', data: { matches: [] } };
      }),
    } as any);

    vi.mocked(createFitScoreAgent).mockReturnValueOnce({
      runFitScore: vi.fn(async () => {
        trace.push('fit:start');
        return { agent: 'fitScoreAgent', data: { score: 80, recommendation: 'Good', strengths: [], gaps: [] } };
      }),
    } as any);

    vi.mocked(createWriterAgent).mockReturnValueOnce({
      runWriter: vi.fn(async () => {
        trace.push('writer:start');
        return { agent: 'writerAgent', data: { proposalText: 'proposal' } };
      }),
    } as any);

    const pilot = createProposalPilot({ llm: makeLlm() });

    const pilotPromise = pilot.runProposalPilot('j-001', 'u-001');

    await new Promise((r) => setTimeout(r, 20));

    expect(trace).toContain('research:start');
    expect(trace).toContain('portfolio:start');
    expect(trace).not.toContain('research:end');
    expect(trace).not.toContain('portfolio:end');
    expect(trace).not.toContain('fit:start');

    researchStart.resolve();
    portfolioStart.resolve();

    await pilotPromise;

    expect(trace.indexOf('research:end')).toBeLessThan(trace.indexOf('fit:start'));
    expect(trace.indexOf('portfolio:end')).toBeLessThan(trace.indexOf('fit:start'));
    expect(trace.indexOf('fit:start')).toBeLessThan(trace.indexOf('writer:start'));
  });
});

describe('Failure handling', () => {
  it('research failure marks analysis FAILED, fit does not execute', async () => {
    vi.mocked(createResearchAgent).mockReturnValueOnce({
      runResearch: vi.fn().mockRejectedValue(new Error('Research failed')),
    } as any);

    const pilot = createProposalPilot({ llm: makeLlm() });
    const result = await pilot.runProposalPilot('j-001', 'u-001');

    expect(result.status).toBe('failed');
    expect(result.errorMessage).toContain('Research stage failed');
    expect(mockPrisma.fitAssessment.create).not.toHaveBeenCalled();
    expect(mockPrisma.proposal.create).not.toHaveBeenCalled();
    expect(mockPrisma.analysis.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'FAILED' }) }),
    );
  });

  it('portfolio failure marks analysis FAILED, fit does not execute', async () => {
    vi.mocked(createPortfolioAgent).mockReturnValueOnce({
      runPortfolio: vi.fn().mockRejectedValue(new Error('Portfolio failed')),
    } as any);

    const pilot = createProposalPilot({ llm: makeLlm() });
    const result = await pilot.runProposalPilot('j-001', 'u-001');

    expect(result.status).toBe('failed');
    expect(result.errorMessage).toContain('Portfolio matching failed');
    expect(mockPrisma.fitAssessment.create).not.toHaveBeenCalled();
    expect(mockPrisma.proposal.create).not.toHaveBeenCalled();
  });

  it('both research and portfolio failure reports both in error', async () => {
    vi.mocked(createResearchAgent).mockReturnValueOnce({
      runResearch: vi.fn().mockRejectedValue(new Error('R failed')),
    } as any);
    vi.mocked(createPortfolioAgent).mockReturnValueOnce({
      runPortfolio: vi.fn().mockRejectedValue(new Error('P failed')),
    } as any);

    const pilot = createProposalPilot({ llm: makeLlm() });
    const result = await pilot.runProposalPilot('j-001', 'u-001');

    expect(result.status).toBe('failed');
    expect(result.errorMessage).toContain('Research stage failed');
    expect(result.errorMessage).toContain('Portfolio matching failed');
    expect(mockPrisma.fitAssessment.create).not.toHaveBeenCalled();
  });

  it('fit failure marks analysis FAILED, writer does not execute', async () => {
    vi.mocked(createFitScoreAgent).mockReturnValueOnce({
      runFitScore: vi.fn().mockRejectedValue(new Error('Fit failed')),
    } as any);

    const pilot = createProposalPilot({ llm: makeLlm() });
    const result = await pilot.runProposalPilot('j-001', 'u-001');

    expect(result.status).toBe('failed');
    expect(result.errorMessage).toBe('Fit assessment failed');
    expect(mockPrisma.proposal.create).not.toHaveBeenCalled();
    expect(mockPrisma.fitAssessment.create).not.toHaveBeenCalled();
  });

  it('writer failure marks analysis FAILED, analysis does not become COMPLETED', async () => {
    vi.mocked(createWriterAgent).mockReturnValueOnce({
      runWriter: vi.fn().mockRejectedValue(new Error('Writer failed')),
    } as any);

    const pilot = createProposalPilot({ llm: makeLlm() });
    const result = await pilot.runProposalPilot('j-001', 'u-001');

    expect(result.status).toBe('failed');
    expect(result.errorMessage).toBe('Proposal generation failed');
    // The failed provider's outcome is persisted as a FAILED Proposal record.
    expect(mockPrisma.proposal.create).toHaveBeenCalledTimes(1);
    expect(mockPrisma.proposal.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ status: 'FAILED', provider: 'groq', model: 'default' }),
    });
    expect(mockPrisma.research.create).toHaveBeenCalledTimes(1);
    expect(mockPrisma.fitAssessment.create).toHaveBeenCalledTimes(1);

    const updateCalls = mockPrisma.analysis.update.mock.calls;
    const completedCalls = updateCalls.filter(
      (c) => c[1]?.data?.status === 'COMPLETED'
    );
    expect(completedCalls).toHaveLength(0);
  });

  it('error message does not contain stack traces or sensitive info', async () => {
    const errorWithStack = new Error('secret-key-12345');
    errorWithStack.stack = 'Error: secret-key-12345\n    at /app/internal/secret.ts:42';

    vi.mocked(createResearchAgent).mockReturnValueOnce({
      runResearch: vi.fn().mockRejectedValue(errorWithStack),
    } as any);

    const pilot = createProposalPilot({ llm: makeLlm() });
    const result = await pilot.runProposalPilot('j-001', 'u-001');

    expect(result.errorMessage).not.toContain('stack');
    expect(result.errorMessage).not.toContain('/app/internal/secret.ts');
    expect(result.errorMessage).not.toContain('42');
  });

  it('database error in pipeline sets analysis FAILED safely', async () => {
    mockPrisma.research.create.mockRejectedValueOnce(new Error('ECONNREFUSED localhost:5432'));

    const pilot = createProposalPilot({ llm: makeLlm() });
    const result = await pilot.runProposalPilot('j-001', 'u-001');

    expect(result.status).toBe('failed');
    expect(result.errorMessage).not.toContain('ECONNREFUSED');
    expect(result.errorMessage).not.toContain('localhost:5432');
  });
});

describe('Portfolio validation', () => {
  it('valid user portfolio project IDs are persisted', async () => {
    vi.mocked(createPortfolioAgent).mockReturnValueOnce({
      runPortfolio: vi.fn().mockResolvedValue({
        agent: 'portfolioAgent',
        data: {
          matches: [
            { portfolioProjectId: 'pp-001', relevanceReason: 'Match 1' },
          ],
        },
      }),
    } as any);

    const pilot = createProposalPilot({ llm: makeLlm() });
    await pilot.runProposalPilot('j-001', 'u-001');

    expect(mockPrisma.analysisPortfolioMatch.createMany).toHaveBeenCalledWith({
      data: [
        { analysisId: 'a-001', portfolioProjectId: 'pp-001', relevanceReason: 'Match 1' },
      ],
    });
  });

  it('nonexistent portfolio project ID is rejected', async () => {
    vi.mocked(createPortfolioAgent).mockReturnValueOnce({
      runPortfolio: vi.fn().mockResolvedValue({
        agent: 'portfolioAgent',
        data: {
          matches: [
            { portfolioProjectId: 'fake-id', relevanceReason: 'Fake' },
          ],
        },
      }),
    } as any);

    const pilot = createProposalPilot({ llm: makeLlm() });
    const result = await pilot.runProposalPilot('j-001', 'u-001');

    expect(result.status).toBe('completed');
    expect(mockPrisma.analysisPortfolioMatch.createMany).not.toHaveBeenCalled();
  });

  it('another user portfolio project ID is rejected', async () => {
    vi.mocked(createPortfolioAgent).mockReturnValueOnce({
      runPortfolio: vi.fn().mockResolvedValue({
        agent: 'portfolioAgent',
        data: {
          matches: [
            { portfolioProjectId: 'pp-other-user', relevanceReason: 'Stolen' },
          ],
        },
      }),
    } as any);

    const pilot = createProposalPilot({ llm: makeLlm() });
    const result = await pilot.runProposalPilot('j-001', 'u-001');

    expect(result.status).toBe('completed');
    expect(mockPrisma.analysisPortfolioMatch.createMany).not.toHaveBeenCalled();
  });

  it('empty portfolio projects still completes workflow', async () => {
    mockPrisma.portfolioProject.findMany.mockResolvedValue([]);

    const pilot = createProposalPilot({ llm: makeLlm() });
    const result = await pilot.runProposalPilot('j-001', 'u-001');

    expect(result.status).toBe('completed');
  });
});

describe('Provider architecture', () => {
  it('agents are created through factory functions with LLM provider', async () => {
    const pilot = createProposalPilot({ llm: makeLlm() });
    await pilot.runProposalPilot('j-001', 'u-001');

    expect(createResearchAgent).toHaveBeenCalledTimes(1);
    expect(createPortfolioAgent).toHaveBeenCalledTimes(1);
    expect(createFitScoreAgent).toHaveBeenCalledTimes(1);
    expect(createWriterAgent).toHaveBeenCalledTimes(1);
  });
});
