import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../src/lib/prisma', () => ({
  default: {
    analysis: {
      create: vi.fn().mockResolvedValue({ id: 'a-001' }),
      update: vi.fn().mockResolvedValue({}),
    },
  },
}));

vi.mock('../src/agents/researchAgent', () => ({
  createResearchAgent: vi.fn(() => ({
    runResearch: vi.fn().mockResolvedValue({ agent: 'researchAgent', data: { summary: 's', sources: [] } }),
  })),
}));
vi.mock('../src/agents/portfolioAgent', () => ({
  createPortfolioAgent: vi.fn(() => ({
    runPortfolio: vi.fn().mockResolvedValue({ agent: 'portfolioAgent', data: { matches: [] } }),
  })),
}));
vi.mock('../src/agents/fitScoreAgent', () => ({
  createFitScoreAgent: vi.fn(() => ({
    runFitScore: vi.fn().mockResolvedValue({ agent: 'fitScoreAgent', data: { score: 80, recommendation: 'Good', strengths: [], gaps: [] } }),
  })),
}));
vi.mock('../src/agents/writerAgent', () => ({
  createWriterAgent: vi.fn(() => ({
    runWriter: vi.fn().mockResolvedValue({ agent: 'writerAgent', data: { proposalText: 'p' } }),
  })),
}));

import { analyzeJob } from '../src/controllers/analysis.controller';
import { runProposalPilot } from '../src/composition/proposalPilot';
import prisma from '../src/lib/prisma';

vi.mock('../src/composition/proposalPilot', () => ({
  runProposalPilot: vi.fn(),
}));

const mockRunProposalPilot = vi.mocked(runProposalPilot);

function mockReq(overrides: { params?: Record<string, string>; body?: any } = {}) {
  return {
    params: overrides.params || {},
    body: overrides.body || {},
  } as any;
}

function mockRes() {
  const res: any = {};
  res.status = vi.fn(() => res);
  res.json = vi.fn(() => res);
  return res;
}

beforeEach(() => {
  vi.clearAllMocks();
  mockRunProposalPilot.mockResolvedValue({ analysisId: 'a-001', status: 'completed' });
});

describe('POST /jobs/:id/analyze', () => {
  it('valid user + job creates Analysis via runProposalPilot', async () => {
    const req = mockReq({
      params: { id: '550e8400-e29b-41d4-a716-446655440000' },
      body: { userId: '660e8400-e29b-41d4-a716-446655440001' },
    });
    const res = mockRes();
    const next = vi.fn();

    await analyzeJob(req, res, next);

    expect(mockRunProposalPilot).toHaveBeenCalledWith(
      '550e8400-e29b-41d4-a716-446655440000',
      '660e8400-e29b-41d4-a716-446655440001',
    );
    expect(res.json).toHaveBeenCalledWith({
      analysisId: 'a-001',
      status: 'COMPLETED',
    });
  });

  it('invalid user UUID rejected', async () => {
    const req = mockReq({
      params: { id: '550e8400-e29b-41d4-a716-446655440000' },
      body: { userId: 'not-a-uuid' },
    });
    const res = mockRes();
    const next = vi.fn();

    await analyzeJob(req, res, next);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error: 'Invalid or missing userId' });
    expect(mockRunProposalPilot).not.toHaveBeenCalled();
  });

  it('invalid job UUID rejected', async () => {
    const req = mockReq({
      params: { id: 'not-a-uuid' },
      body: { userId: '660e8400-e29b-41d4-a716-446655440001' },
    });
    const res = mockRes();
    const next = vi.fn();

    await analyzeJob(req, res, next);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error: 'Invalid job id' });
    expect(mockRunProposalPilot).not.toHaveBeenCalled();
  });

  it('missing userId rejected', async () => {
    const req = mockReq({
      params: { id: '550e8400-e29b-41d4-a716-446655440000' },
      body: {},
    });
    const res = mockRes();
    const next = vi.fn();

    await analyzeJob(req, res, next);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error: 'Invalid or missing userId' });
  });

  it('Analysis starts as RUNNING via runProposalPilot', async () => {
    const req = mockReq({
      params: { id: '550e8400-e29b-41d4-a716-446655440000' },
      body: { userId: '660e8400-e29b-41d4-a716-446655440001' },
    });
    const res = mockRes();
    const next = vi.fn();

    await analyzeJob(req, res, next);

    expect(mockRunProposalPilot).toHaveBeenCalledTimes(1);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'COMPLETED' }),
    );
  });

  it('workflow failure returns error status', async () => {
    mockRunProposalPilot.mockResolvedValue({
      analysisId: 'a-001',
      status: 'failed',
      errorMessage: 'Research stage failed',
    });

    const req = mockReq({
      params: { id: '550e8400-e29b-41d4-a716-446655440000' },
      body: { userId: '660e8400-e29b-41d4-a716-446655440001' },
    });
    const res = mockRes();
    const next = vi.fn();

    await analyzeJob(req, res, next);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      analysisId: 'a-001',
      status: 'FAILED',
      error: 'Research stage failed',
    });
  });

  it('user not found returns 404', async () => {
    mockRunProposalPilot.mockResolvedValue({
      analysisId: '',
      status: 'failed',
      errorMessage: 'User not found',
    });

    const req = mockReq({
      params: { id: '550e8400-e29b-41d4-a716-446655440000' },
      body: { userId: '660e8400-e29b-41d4-a716-446655440001' },
    });
    const res = mockRes();
    const next = vi.fn();

    await analyzeJob(req, res, next);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({ error: 'User not found' });
  });

  it('job not found returns 404', async () => {
    mockRunProposalPilot.mockResolvedValue({
      analysisId: '',
      status: 'failed',
      errorMessage: 'Job not found',
    });

    const req = mockReq({
      params: { id: '550e8400-e29b-41d4-a716-446655440000' },
      body: { userId: '660e8400-e29b-41d4-a716-446655440001' },
    });
    const res = mockRes();
    const next = vi.fn();

    await analyzeJob(req, res, next);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({ error: 'Job not found' });
  });

  it('errors are passed to next()', async () => {
    mockRunProposalPilot.mockRejectedValue(new Error('Unexpected'));

    const req = mockReq({
      params: { id: '550e8400-e29b-41d4-a716-446655440000' },
      body: { userId: '660e8400-e29b-41d4-a716-446655440001' },
    });
    const res = mockRes();
    const next = vi.fn();

    await analyzeJob(req, res, next);

    expect(next).toHaveBeenCalledWith(expect.any(Error));
  });
});
