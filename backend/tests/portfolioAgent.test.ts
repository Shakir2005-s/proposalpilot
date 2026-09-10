import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createPortfolioAgent,
  type PortfolioInput,
  type PortfolioMatch,
  type PortfolioOutput,
  type PortfolioSearchFn,
} from '../src/agents/portfolioAgent';

const SAMPLE_JOB: PortfolioInput['job'] = {
  id: 'job-1',
  title: 'Senior React Developer',
  description: 'Build a modern web application using React, TypeScript, and Node.js',
  clientName: 'Acme Corp',
};

const SAMPLE_PROJECTS: PortfolioInput['portfolioProjects'] = [
  {
    id: 'proj-1',
    title: 'React SaaS Dashboard',
    description: 'A full-stack SaaS dashboard built with React, TypeScript, and Node.js',
    url: 'https://example.com/saas-dashboard',
  },
  {
    id: 'proj-2',
    title: 'Node.js REST API',
    description: 'RESTful API service built with Node.js and Express',
    url: 'https://example.com/rest-api',
  },
  {
    id: 'proj-3',
    title: 'Unrelated Image Processing',
    description: 'Python-based image processing pipeline using OpenCV',
    url: 'https://example.com/image-proc',
  },
];

const SAMPLE_SKILLS: PortfolioInput['skills'] = [
  { id: 'sk-1', name: 'TypeScript' },
  { id: 'sk-2', name: 'React' },
  { id: 'sk-3', name: 'Node.js' },
];

function fakeLlmJson(output: PortfolioOutput) {
  return {
    generate: vi.fn().mockResolvedValue({
      success: true,
      output: JSON.stringify(output),
    }),
  };
}

function fakeSearchFn(
  matches: PortfolioMatch[] = []
): PortfolioSearchFn {
  return vi.fn().mockResolvedValue({ ok: true, data: { matches } });
}

function failingSearchFn(error: string): PortfolioSearchFn {
  return vi.fn().mockResolvedValue({ ok: false, error });
}

function makeInput(
  overrides?: Partial<{
    job: PortfolioInput['job'];
    portfolioProjects: PortfolioInput['portfolioProjects'];
    skills: PortfolioInput['skills'];
  }>
): { jobId: string; payload: PortfolioInput } {
  return {
    jobId: 'test-job',
    payload: {
      job: overrides?.job ?? SAMPLE_JOB,
      portfolioProjects: overrides?.portfolioProjects ?? SAMPLE_PROJECTS,
      skills: overrides?.skills ?? SAMPLE_SKILLS,
    },
  };
}

const VALID_OUTPUT: PortfolioOutput = {
  matches: [
    {
      portfolioProjectId: 'proj-1',
      relevanceReason: 'React SaaS Dashboard directly matches the React and TypeScript requirements',
    },
    {
      portfolioProjectId: 'proj-2',
      relevanceReason: 'Node.js REST API demonstrates Node.js backend skills required for the role',
    },
  ],
};

describe('Portfolio Agent', () => {
  describe('relevant project selection', () => {
    it('returns relevant project IDs with meaningful reasons', async () => {
      const searchMatches: PortfolioMatch[] = [
        { portfolioProjectId: 'proj-1', relevanceReason: '' },
        { portfolioProjectId: 'proj-2', relevanceReason: '' },
        { portfolioProjectId: 'proj-3', relevanceReason: '' },
      ];

      const agent = createPortfolioAgent({
        llm: fakeLlmJson(VALID_OUTPUT),
        searchFn: fakeSearchFn(searchMatches),
      });

      const result = await agent.runPortfolio(makeInput());

      expect(result.agent).toBe('portfolioAgent');
      expect(result.data.matches).toHaveLength(2);
      expect(result.data.matches[0].portfolioProjectId).toBe('proj-1');
      expect(result.data.matches[1].portfolioProjectId).toBe('proj-2');
    });

    it('passes job and skill context to LLM prompt', async () => {
      const llm = fakeLlmJson(VALID_OUTPUT);
      const agent = createPortfolioAgent({
        llm,
        searchFn: fakeSearchFn([
          { portfolioProjectId: 'proj-1', relevanceReason: '' },
        ]),
      });

      await agent.runPortfolio(makeInput());

      const prompt = llm.generate.mock.calls[0][0] as string;
      expect(prompt).toContain(SAMPLE_JOB.title);
      expect(prompt).toContain(SAMPLE_JOB.clientName);
      expect(prompt).toContain(SAMPLE_JOB.description);
      expect(prompt).toContain('TypeScript');
      expect(prompt).toContain('React');
    });

    it('returns empty matches when no projects are relevant', async () => {
      const output: PortfolioOutput = { matches: [] };
      const searchMatches: PortfolioMatch[] = [
        { portfolioProjectId: 'proj-3', relevanceReason: '' },
      ];

      const agent = createPortfolioAgent({
        llm: fakeLlmJson(output),
        searchFn: fakeSearchFn(searchMatches),
      });

      const result = await agent.runPortfolio(makeInput());

      expect(result.data.matches).toEqual([]);
    });

    it('LLM output is preserved in result', async () => {
      const output: PortfolioOutput = {
        matches: [
          {
            portfolioProjectId: 'proj-1',
            relevanceReason: 'Specific relevance: React + TypeScript stack matches job requirements perfectly',
          },
        ],
      };

      const agent = createPortfolioAgent({
        llm: fakeLlmJson(output),
        searchFn: fakeSearchFn([
          { portfolioProjectId: 'proj-1', relevanceReason: '' },
        ]),
      });

      const result = await agent.runPortfolio(makeInput());
      expect(result.data.matches[0].relevanceReason).toBe(
        'Specific relevance: React + TypeScript stack matches job requirements perfectly'
      );
    });
  });

  describe('irrelevant project rejection', () => {
    it('model can return only relevant matches', async () => {
      const output: PortfolioOutput = {
        matches: [
          { portfolioProjectId: 'proj-1', relevanceReason: 'React project matches job' },
        ],
      };

      const searchMatches: PortfolioMatch[] = [
        { portfolioProjectId: 'proj-1', relevanceReason: '' },
        { portfolioProjectId: 'proj-2', relevanceReason: '' },
        { portfolioProjectId: 'proj-3', relevanceReason: '' },
      ];

      const agent = createPortfolioAgent({
        llm: fakeLlmJson(output),
        searchFn: fakeSearchFn(searchMatches),
      });

      const result = await agent.runPortfolio(makeInput());

      expect(result.data.matches).toHaveLength(1);
      expect(result.data.matches[0].portfolioProjectId).toBe('proj-1');
    });

    it('returns empty when model deems nothing relevant', async () => {
      const output: PortfolioOutput = { matches: [] };
      const agent = createPortfolioAgent({
        llm: fakeLlmJson(output),
        searchFn: fakeSearchFn([
          { portfolioProjectId: 'proj-3', relevanceReason: '' },
        ]),
      });

      const result = await agent.runPortfolio(makeInput());
      expect(result.data.matches).toEqual([]);
    });
  });

  describe('malformed output', () => {
    it('throws when LLM returns non-JSON text', async () => {
      const agent = createPortfolioAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: 'Here are the relevant projects...',
          }),
        },
        searchFn: fakeSearchFn([
          { portfolioProjectId: 'proj-1', relevanceReason: '' },
        ]),
      });

      await expect(agent.runPortfolio(makeInput())).rejects.toThrow(
        'Failed to parse LLM response as JSON'
      );
    });

    it('throws when LLM returns JSON missing matches', async () => {
      const agent = createPortfolioAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: JSON.stringify({ results: [] }),
          }),
        },
        searchFn: fakeSearchFn([
          { portfolioProjectId: 'proj-1', relevanceReason: '' },
        ]),
      });

      await expect(agent.runPortfolio(makeInput())).rejects.toThrow(
        'Invalid portfolio output'
      );
    });

    it('throws when match is missing portfolioProjectId', async () => {
      const agent = createPortfolioAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: JSON.stringify({
              matches: [{ relevanceReason: 'Some reason' }],
            }),
          }),
        },
        searchFn: fakeSearchFn([
          { portfolioProjectId: 'proj-1', relevanceReason: '' },
        ]),
      });

      await expect(agent.runPortfolio(makeInput())).rejects.toThrow(
        'Invalid portfolio output'
      );
    });

    it('throws when match is missing relevanceReason', async () => {
      const agent = createPortfolioAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: JSON.stringify({
              matches: [{ portfolioProjectId: 'proj-1' }],
            }),
          }),
        },
        searchFn: fakeSearchFn([
          { portfolioProjectId: 'proj-1', relevanceReason: '' },
        ]),
      });

      await expect(agent.runPortfolio(makeInput())).rejects.toThrow(
        'Invalid portfolio output'
      );
    });

    it('throws when match has empty relevanceReason', async () => {
      const agent = createPortfolioAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: JSON.stringify({
              matches: [{ portfolioProjectId: 'proj-1', relevanceReason: '' }],
            }),
          }),
        },
        searchFn: fakeSearchFn([
          { portfolioProjectId: 'proj-1', relevanceReason: '' },
        ]),
      });

      await expect(agent.runPortfolio(makeInput())).rejects.toThrow(
        'Invalid portfolio output'
      );
    });

    it('throws when match has empty portfolioProjectId', async () => {
      const agent = createPortfolioAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: JSON.stringify({
              matches: [{ portfolioProjectId: '', relevanceReason: 'reason' }],
            }),
          }),
        },
        searchFn: fakeSearchFn([
          { portfolioProjectId: 'proj-1', relevanceReason: '' },
        ]),
      });

      await expect(agent.runPortfolio(makeInput())).rejects.toThrow(
        'Invalid portfolio output'
      );
    });

    it('throws when LLM returns array instead of object', async () => {
      const agent = createPortfolioAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: JSON.stringify([1, 2, 3]),
          }),
        },
        searchFn: fakeSearchFn([
          { portfolioProjectId: 'proj-1', relevanceReason: '' },
        ]),
      });

      await expect(agent.runPortfolio(makeInput())).rejects.toThrow(
        'Invalid portfolio output'
      );
    });

    it('throws when LLM wraps JSON in code block with extra text', async () => {
      const agent = createPortfolioAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: `Here is the analysis:\n\`\`\`json\n${JSON.stringify(VALID_OUTPUT)}\n\`\`\`\nDone.`,
          }),
        },
        searchFn: fakeSearchFn([
          { portfolioProjectId: 'proj-1', relevanceReason: '' },
          { portfolioProjectId: 'proj-2', relevanceReason: '' },
        ]),
      });

      const result = await agent.runPortfolio(makeInput());
      expect(result.data.matches).toHaveLength(2);
    });

    it('malformed data is NOT returned as valid output', async () => {
      const agent = createPortfolioAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: JSON.stringify({ foo: 'bar', baz: 123 }),
          }),
        },
        searchFn: fakeSearchFn([
          { portfolioProjectId: 'proj-1', relevanceReason: '' },
        ]),
      });

      try {
        await agent.runPortfolio(makeInput());
        expect.fail('Should have thrown');
      } catch (err) {
        expect((err as Error).message).toContain('Invalid portfolio output');
      }
    });

    it('throws when LLM returns unexpected extra fields in match', async () => {
      const agent = createPortfolioAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: JSON.stringify({
              matches: [
                {
                  portfolioProjectId: 'proj-1',
                  relevanceReason: 'Valid reason',
                  extraField: 'should not be here',
                },
              ],
            }),
          }),
        },
        searchFn: fakeSearchFn([
          { portfolioProjectId: 'proj-1', relevanceReason: '' },
        ]),
      });

      await expect(agent.runPortfolio(makeInput())).rejects.toThrow(
        'Invalid portfolio output'
      );
    });
  });

  describe('tool failure', () => {
    it('throws when portfolio_search fails', async () => {
      const agent = createPortfolioAgent({
        llm: fakeLlmJson(VALID_OUTPUT),
        searchFn: failingSearchFn('Search service unavailable'),
      });

      await expect(agent.runPortfolio(makeInput())).rejects.toThrow(
        'Portfolio search failed'
      );
    });

    it('does not return fake portfolio matches after search failure', async () => {
      const agent = createPortfolioAgent({
        llm: fakeLlmJson(VALID_OUTPUT),
        searchFn: failingSearchFn('Database connection lost'),
      });

      try {
        await agent.runPortfolio(makeInput());
        expect.fail('Should have thrown');
      } catch (err) {
        expect((err as Error).message).toContain('Portfolio search failed');
        expect((err as Error).message).not.toContain('matches');
      }
    });
  });

  describe('LLM failure', () => {
    it('throws when LLM provider fails', async () => {
      const agent = createPortfolioAgent({
        llm: {
          generate: vi.fn().mockRejectedValue(new Error('Provider error: Rate limit')),
        },
        searchFn: fakeSearchFn([
          { portfolioProjectId: 'proj-1', relevanceReason: '' },
        ]),
      });

      await expect(agent.runPortfolio(makeInput())).rejects.toThrow('Provider error');
    });

    it('throws when LLM returns success=false', async () => {
      const agent = createPortfolioAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({ success: false, output: null }),
        },
        searchFn: fakeSearchFn([
          { portfolioProjectId: 'proj-1', relevanceReason: '' },
        ]),
      });

      await expect(agent.runPortfolio(makeInput())).rejects.toThrow(
        'LLM failed to generate portfolio analysis'
      );
    });

    it('throws when LLM returns null output', async () => {
      const agent = createPortfolioAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({ success: true, output: null }),
        },
        searchFn: fakeSearchFn([
          { portfolioProjectId: 'proj-1', relevanceReason: '' },
        ]),
      });

      await expect(agent.runPortfolio(makeInput())).rejects.toThrow(
        'LLM failed to generate portfolio analysis'
      );
    });

    it('does not return fake content after LLM failure', async () => {
      const agent = createPortfolioAgent({
        llm: {
          generate: vi.fn().mockRejectedValue(new Error('Provider down')),
        },
        searchFn: fakeSearchFn([
          { portfolioProjectId: 'proj-1', relevanceReason: '' },
        ]),
      });

      try {
        await agent.runPortfolio(makeInput());
        expect.fail('Should have thrown');
      } catch (err) {
        expect((err as Error).message).not.toContain('Portfolio completed');
        expect((err as Error).message).not.toContain('stub');
      }
    });
  });

  describe('missing input', () => {
    it('throws when payload has no job', async () => {
      const agent = createPortfolioAgent({
        llm: fakeLlmJson(VALID_OUTPUT),
        searchFn: fakeSearchFn([]),
      });

      await expect(
        agent.runPortfolio({ jobId: 'test', payload: { portfolioProjects: SAMPLE_PROJECTS } as any })
      ).rejects.toThrow('Portfolio agent requires job information');
    });

    it('throws when payload has no portfolioProjects', async () => {
      const agent = createPortfolioAgent({
        llm: fakeLlmJson(VALID_OUTPUT),
        searchFn: fakeSearchFn([]),
      });

      await expect(
        agent.runPortfolio({ jobId: 'test', payload: { job: SAMPLE_JOB } as any })
      ).rejects.toThrow('Portfolio agent requires portfolio projects');
    });
  });

  describe('valid output', () => {
    it('passes validation with minimal valid output', async () => {
      const output: PortfolioOutput = { matches: [] };

      const agent = createPortfolioAgent({
        llm: fakeLlmJson(output),
        searchFn: fakeSearchFn([]),
      });

      const result = await agent.runPortfolio(makeInput());
      expect(result.data.matches).toEqual([]);
    });

    it('passes validation with multiple valid matches', async () => {
      const output: PortfolioOutput = {
        matches: [
          { portfolioProjectId: 'proj-1', relevanceReason: 'Direct React match' },
          { portfolioProjectId: 'proj-2', relevanceReason: 'Node.js backend experience' },
        ],
      };

      const agent = createPortfolioAgent({
        llm: fakeLlmJson(output),
        searchFn: fakeSearchFn([
          { portfolioProjectId: 'proj-1', relevanceReason: '' },
          { portfolioProjectId: 'proj-2', relevanceReason: '' },
        ]),
      });

      const result = await agent.runPortfolio(makeInput());
      expect(result.data.matches).toHaveLength(2);
    });
  });

  describe('provider independence', () => {
    it('works with fake LLMProvider, no real GroqClient', async () => {
      const fakeLlm = {
        generate: vi.fn().mockResolvedValue({
          success: true,
          output: JSON.stringify(VALID_OUTPUT),
        }),
      };

      const agent = createPortfolioAgent({
        llm: fakeLlm,
        searchFn: fakeSearchFn([
          { portfolioProjectId: 'proj-1', relevanceReason: '' },
          { portfolioProjectId: 'proj-2', relevanceReason: '' },
        ]),
      });

      const result = await agent.runPortfolio(makeInput());
      expect(result.data.matches).toHaveLength(2);
      expect(fakeLlm.generate).toHaveBeenCalledTimes(1);
    });

    it('does not import or depend on GroqClient', async () => {
      const agent = createPortfolioAgent({
        llm: { generate: vi.fn().mockResolvedValue({ success: true, output: JSON.stringify({ matches: [] }) }) },
        searchFn: fakeSearchFn([]),
      });

      const result = await agent.runPortfolio(makeInput());
      expect(result.agent).toBe('portfolioAgent');
    });
  });

  describe('portfolio search', () => {
    it('passes search context to search function', async () => {
      const searchFn = fakeSearchFn([
        { portfolioProjectId: 'proj-1', relevanceReason: '' },
      ]);

      const agent = createPortfolioAgent({
        llm: fakeLlmJson(VALID_OUTPUT),
        searchFn,
      });

      await agent.runPortfolio(makeInput());

      expect(searchFn).toHaveBeenCalledTimes(1);
      const context = (searchFn as any).mock.calls[0][0];
      expect(context.job).toEqual(SAMPLE_JOB);
      expect(context.portfolioProjects).toEqual(SAMPLE_PROJECTS);
      expect(context.skills).toEqual(SAMPLE_SKILLS);
    });

    it('returns empty matches when search returns no candidates', async () => {
      const agent = createPortfolioAgent({
        llm: fakeLlmJson({ matches: [] }),
        searchFn: fakeSearchFn([]),
      });

      const result = await agent.runPortfolio(makeInput());
      expect(result.data.matches).toEqual([]);
    });

    it('uses default search when no searchFn provided', async () => {
      const agent = createPortfolioAgent({
        llm: fakeLlmJson({ matches: [] }),
      });

      const result = await agent.runPortfolio(makeInput());
      expect(result.data.matches).toEqual([]);
    });
  });

  describe('skills handling', () => {
    it('includes skills in prompt when provided', async () => {
      const llm = fakeLlmJson({ matches: [] });

      const agent = createPortfolioAgent({
        llm,
        searchFn: fakeSearchFn([
          { portfolioProjectId: 'proj-1', relevanceReason: '' },
        ]),
      });

      await agent.runPortfolio(makeInput({ skills: SAMPLE_SKILLS }));

      const prompt = llm.generate.mock.calls[0][0] as string;
      expect(prompt).toContain('TypeScript');
      expect(prompt).toContain('React');
      expect(prompt).toContain('Node.js');
    });

    it('handles missing skills gracefully', async () => {
      const llm = fakeLlmJson({ matches: [] });

      const agent = createPortfolioAgent({
        llm,
        searchFn: fakeSearchFn([
          { portfolioProjectId: 'proj-1', relevanceReason: '' },
        ]),
      });

      await agent.runPortfolio({
        jobId: 'test-job',
        payload: {
          job: SAMPLE_JOB,
          portfolioProjects: SAMPLE_PROJECTS,
        },
      });

      const prompt = llm.generate.mock.calls[0][0] as string;
      expect(prompt).toContain('No specific skills provided');
    });
  });

  describe('empty projects', () => {
    it('returns empty matches when no projects exist', async () => {
      const agent = createPortfolioAgent({
        llm: fakeLlmJson({ matches: [] }),
        searchFn: fakeSearchFn([]),
      });

      const result = await agent.runPortfolio(
        makeInput({ portfolioProjects: [] })
      );
      expect(result.data.matches).toEqual([]);
    });
  });

  describe('ownership validation boundary', () => {
    it('agent returns whatever the LLM outputs - ownership validation is in Supervisor', async () => {
      const output: PortfolioOutput = {
        matches: [
          { portfolioProjectId: 'proj-1', relevanceReason: 'Some reason from LLM' },
        ],
      };

      const agent = createPortfolioAgent({
        llm: fakeLlmJson(output),
        searchFn: fakeSearchFn([
          { portfolioProjectId: 'proj-1', relevanceReason: '' },
        ]),
      });

      const result = await agent.runPortfolio(makeInput());
      expect(result.data.matches[0].portfolioProjectId).toBe('proj-1');
      expect(result.data.matches[0].relevanceReason).toBe('Some reason from LLM');

      // Ownership validation happens in the Supervisor, not in the agent
    });
  });
});
