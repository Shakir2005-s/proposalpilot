import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createProposalPilot } from '../src/agents/supervisor';
import prisma from '../src/lib/prisma';
import type { LLMProvider } from '../src/llm/types';
import type { MemoryStore } from '../src/memory/types';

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

const mockPrisma = vi.mocked(prisma);

const UUID = '550e8400-e29b-41d4-a716-446655440000';
const JOB_UUID = '660e8400-e29b-41d4-a716-446655440001';

function runWorkflow({ score }: { score: number }) {
  let writerPrompt: string | null = null;
  const writerPrompts: string[] = [];

  const llm: LLMProvider = {
    async generate<T = unknown>(prompt: string) {
      if (prompt.includes('research agent analyzing a job opportunity')) {
        // Real research agent: choose FINISH so no web search is performed.
        return {
          success: true,
          output: JSON.stringify({ action: 'FINISH', reason: 'Job description is sufficient' }),
        } as any;
      }
      if (prompt.includes('RESEARCH OBSERVATIONS')) {
        return {
          success: true,
          output: JSON.stringify({
            summary: 'Acme is hiring for a React role requiring strong frontend skills.',
            sources: [{ title: 'Acme Careers', url: 'https://acme.example.com/careers' }],
          }),
        } as any;
      }
      if (prompt.includes('portfolio analyst evaluating')) {
        return {
          success: true,
          output: JSON.stringify({
            matches: [
              { portfolioProjectId: 'pp-001', relevanceReason: 'Direct React experience' },
            ],
          }),
        } as any;
      }
      if (prompt.includes('career fit analyst')) {
        return {
          success: true,
          output: JSON.stringify({
            score,
            recommendation: 'Strong candidate',
            strengths: ['React', 'TypeScript'],
            gaps: ['No Node.js evidence'],
          }),
        } as any;
      }
      if (prompt.includes('expert freelance proposal writer')) {
        writerPrompts.push(prompt);
        writerPrompt = prompt;
        return {
          success: true,
          output: JSON.stringify({ proposalText: 'Dear hiring manager, ...' }),
        } as any;
      }
      throw new Error('Unexpected prompt in integration test fake LLM');
    },
  };

  const memory: MemoryStore = {
    getAllForUser: vi.fn().mockResolvedValue([
      { id: 'm1', userId: UUID, key: 'tone', value: 'professional', createdAt: new Date(), updatedAt: new Date() },
      { id: 'm2', userId: UUID, key: 'length', value: 'concise', createdAt: new Date(), updatedAt: new Date() },
    ]),
    getForUser: vi.fn(),
    setForUser: vi.fn(),
    deleteForUser: vi.fn(),
  };

  return { llm, memory, writerPrompt, getWriterPrompts: () => writerPrompts };
}

function mockDbResolved() {
  mockPrisma.user.findUnique.mockResolvedValue({
    id: UUID, name: 'Tester', email: 't@t.com',
  } as any);
  mockPrisma.job.findUnique.mockResolvedValue({
    id: JOB_UUID, title: 'Senior React Developer', description: 'Build a web app with React + TypeScript', clientName: 'Acme Corp', source: 'mock',
  } as any);
  mockPrisma.portfolioProject.findMany.mockResolvedValue([
    { id: 'pp-001', userId: UUID, title: 'Dashboard', description: 'A React dashboard', url: 'https://p1.com' },
    { id: 'pp-002', userId: UUID, title: 'API', description: 'A Node API', url: 'https://p2.com' },
  ] as any);
  mockPrisma.skill.findMany.mockResolvedValue([
    { id: 's-001', userId: UUID, name: 'React' },
    { id: 's-002', userId: UUID, name: 'TypeScript' },
  ] as any);
  mockPrisma.analysis.create.mockResolvedValue({ id: 'a-001', status: 'RUNNING' } as any);
  mockPrisma.analysis.update.mockResolvedValue({} as any);
  mockPrisma.research.create.mockResolvedValue({} as any);
  mockPrisma.analysisPortfolioMatch.createMany.mockResolvedValue({ count: 1 } as any);
  mockPrisma.fitAssessment.create.mockResolvedValue({} as any);
  mockPrisma.proposal.create.mockResolvedValue({} as any);
}

beforeEach(() => {
  vi.clearAllMocks();
  mockDbResolved();
});

describe('Real supervisor + real agents integration (fake LLM)', () => {
  it('runs the full pipeline end-to-end and persists every stage (score >= 70)', async () => {
    const { llm, memory, getWriterPrompts } = runWorkflow({ score: 85 });

    const pilot = createProposalPilot({ llm, memory });
    const result = await pilot.runProposalPilot(JOB_UUID, UUID);

    // Analysis created RUNNING, then marked COMPLETED.
    const createCalls = mockPrisma.analysis.create.mock.calls;
    expect(createCalls).toHaveLength(1);
    expect(createCalls[0][0]).toMatchObject({
      data: { userId: UUID, jobId: JOB_UUID, status: 'RUNNING', errorMessage: null },
    });

    const updateCalls = mockPrisma.analysis.update.mock.calls;
    const finalUpdate = updateCalls[updateCalls.length - 1][0] as { data?: unknown };
    expect(finalUpdate.data).toMatchObject({ status: 'COMPLETED', errorMessage: null });

    // Supervisor result.
    expect(result).toEqual({ analysisId: 'a-001', status: 'completed' });

    // Research persisted.
    expect(mockPrisma.research.create).toHaveBeenCalledTimes(1);
    const researchData = mockPrisma.research.create.mock.calls[0][0] as { data?: { summary?: string; sources?: unknown } };
    expect(researchData.data?.summary).toBeTruthy();
    expect(Array.isArray(researchData.data?.sources)).toBe(true);

    // Portfolio matches persisted (real agent matched pp-001).
    expect(mockPrisma.analysisPortfolioMatch.createMany).toHaveBeenCalledTimes(1);
    const matchData = mockPrisma.analysisPortfolioMatch.createMany.mock.calls[0][0] as { data?: { portfolioProjectId: string }[] };
    expect(matchData.data).toHaveLength(1);
    expect(matchData.data?.[0].portfolioProjectId).toBe('pp-001');

    // Fit assessment persisted.
    expect(mockPrisma.fitAssessment.create).toHaveBeenCalledTimes(1);
    const fitData = mockPrisma.fitAssessment.create.mock.calls[0][0] as { data?: { score?: number } };
    expect(fitData.data?.score).toBe(85);

    // Writer executed and proposal persisted (score >= 70).
    expect(mockPrisma.proposal.create).toHaveBeenCalledTimes(1);
    const proposalData = mockPrisma.proposal.create.mock.calls[0][0] as { data?: { analysisId?: string; content?: string } };
    expect(proposalData.data?.analysisId).toBe('a-001');
    expect(proposalData.data?.content).toBe('Dear hiring manager, ...');
  });

  it('injects saved user memory into the Writer prompt', async () => {
    const { llm, memory, getWriterPrompts } = runWorkflow({ score: 85 });

    const pilot = createProposalPilot({ llm, memory });
    await pilot.runProposalPilot(JOB_UUID, UUID);

    const writerPrompts = getWriterPrompts();
    expect(writerPrompts).toHaveLength(1);

    const prompt = writerPrompts[0];
    expect(prompt).toContain('USER PROPOSAL PREFERENCES:');
    expect(prompt).toContain('- tone: professional');
    expect(prompt).toContain('- length: concise');

    // Memory store was read for the user's memory.
    expect(memory.getAllForUser).toHaveBeenCalledWith(UUID);
  });

  it('skips the Writer when fit score is below the threshold (score < 70)', async () => {
    const { llm, memory, getWriterPrompts } = runWorkflow({ score: 45 });

    const pilot = createProposalPilot({ llm, memory });
    const result = await pilot.runProposalPilot(JOB_UUID, UUID);

    expect(result).toEqual({ analysisId: 'a-001', status: 'completed' });
    expect(mockPrisma.proposal.create).not.toHaveBeenCalled();
    expect(getWriterPrompts()).toHaveLength(0);
  });
});
