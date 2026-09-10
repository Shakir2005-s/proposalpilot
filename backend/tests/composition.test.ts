import { describe, it, expect, vi } from 'vitest';

vi.mock('dotenv/config', () => ({}));

vi.mock('../src/llm/GroqClient', () => ({
  createGroqClientFromEnv: vi.fn(() => ({ kind: 'fake-groq' })),
}));

vi.mock('../src/memory/PostgresMemoryStore', () => ({
  createPostgresMemoryStore: vi.fn(() => ({ kind: 'fake-memory' as const })),
}));

vi.mock('../src/agents/supervisor', () => ({
  createProposalPilot: vi.fn(({ llm, memory }) => ({
    runProposalPilot: vi.fn(async () => ({ analysisId: 'a', status: 'completed' as const })),
  })),
}));

import { createGroqClientFromEnv } from '../src/llm/GroqClient';
import { createPostgresMemoryStore } from '../src/memory/PostgresMemoryStore';
import { createProposalPilot } from '../src/agents/supervisor';

const mockCreateGroq = vi.mocked(createGroqClientFromEnv);
const mockMemoryFactory = vi.mocked(createPostgresMemoryStore);
const mockSupervisor = vi.mocked(createProposalPilot);

describe('composition root', () => {
  it('constructs a GroqClient and a PostgresMemoryStore and wires them into the supervisor', async () => {
    process.env.DATABASE_URL = 'postgresql://x';
    process.env.GROQ_API_KEY = 'key';

    vi.resetModules();
    const mod = await import('../src/composition/proposalPilot');

    // The composition root builds both dependencies and passes them to the supervisor.
    expect(mockCreateGroq).toHaveBeenCalledTimes(1);
    expect(mockMemoryFactory).toHaveBeenCalledTimes(1);
    expect(mockSupervisor).toHaveBeenCalledTimes(1);
    expect(mockSupervisor).toHaveBeenCalledWith(
      expect.objectContaining({ llm: expect.anything(), memory: expect.anything() }),
    );

    // It exports the runProposalPilot wiring used by the analyze controller.
    expect(typeof mod.runProposalPilot).toBe('function');
  });
});
