import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createResearchAgent, type ResearchInput, type ResearchOutput } from '../src/agents/researchAgent';
import type { WebSearchResult } from '../src/tools/webSearch';

const SAMPLE_JOB: ResearchInput['job'] = {
  id: 'job-1',
  title: 'Senior React Developer',
  description: 'Build a modern web application using React, TypeScript, and Node.js',
  clientName: 'Acme Corp',
};

function fakeLlmJson(output: ResearchOutput) {
  return {
    generate: vi.fn().mockResolvedValue({
      success: true,
      output: JSON.stringify(output),
    }),
  };
}

function fakeSearch(results: WebSearchResult[]) {
  return vi.fn().mockResolvedValue(results);
}

function makeInput(job?: ResearchInput['job']) {
  return { jobId: 'test-job', payload: { job: job ?? SAMPLE_JOB } };
}

const VALID_OUTPUT: ResearchOutput = {
  summary: 'Acme Corp is looking for a Senior React Developer to build a modern web application. The project requires expertise in React, TypeScript, and Node.js.',
  sources: [
    { title: 'Acme Corp Careers', url: 'https://acme.example.com/careers', snippet: 'We are hiring developers' },
  ],
};

describe('Research Agent', () => {
  describe('successful research', () => {
    it('returns structured ResearchOutput from search + LLM', async () => {
      const searchResults: WebSearchResult[] = [
        { title: 'Acme Corp', url: 'https://acme.example.com', snippet: 'Tech company' },
      ];

      const agent = createResearchAgent({
        llm: fakeLlmJson(VALID_OUTPUT),
        searchFn: fakeSearch(searchResults),
      });

      const result = await agent.runResearch(makeInput());

      expect(result.agent).toBe('researchAgent');
      expect(result.data.summary).toBeTruthy();
      expect(result.data.sources).toBeInstanceOf(Array);
      expect(result.data.sources.length).toBeGreaterThanOrEqual(1);
      expect(result.data.sources[0].url).toMatch(/^https?:\/\//);
    });

    it('passes job info to search queries', async () => {
      const searchFn = fakeSearch([]);

      const agent = createResearchAgent({
        llm: fakeLlmJson(VALID_OUTPUT),
        searchFn,
      });

      await agent.runResearch(makeInput());

      expect(searchFn).toHaveBeenCalledTimes(3);
      const firstQuery = searchFn.mock.calls[0][0] as string;
      expect(firstQuery).toContain(SAMPLE_JOB.title);
      expect(firstQuery).toContain(SAMPLE_JOB.clientName);
    });

    it('passes search results to LLM in prompt', async () => {
      const searchResults: WebSearchResult[] = [
        { title: 'Result 1', url: 'https://r1.com', snippet: 'Snippet one' },
      ];
      const llm = fakeLlmJson(VALID_OUTPUT);

      const agent = createResearchAgent({
        llm,
        searchFn: fakeSearch(searchResults),
      });

      await agent.runResearch(makeInput());

      const prompt = llm.generate.mock.calls[0][0] as string;
      expect(prompt).toContain(SAMPLE_JOB.title);
      expect(prompt).toContain(SAMPLE_JOB.clientName);
      expect(prompt).toContain('Result 1');
      expect(prompt).toContain('https://r1.com');
    });

    it('sources from LLM are preserved in output', async () => {
      const output: ResearchOutput = {
        summary: 'Research summary',
        sources: [
          { title: 'Source A', url: 'https://a.com', snippet: 'A snippet' },
          { title: 'Source B', url: 'https://b.com' },
        ],
      };

      const agent = createResearchAgent({
        llm: fakeLlmJson(output),
        searchFn: fakeSearch([]),
      });

      const result = await agent.runResearch(makeInput());

      expect(result.data.sources).toHaveLength(2);
      expect(result.data.sources[0].title).toBe('Source A');
      expect(result.data.sources[0].url).toBe('https://a.com');
      expect(result.data.sources[0].snippet).toBe('A snippet');
      expect(result.data.sources[1].title).toBe('Source B');
      expect(result.data.sources[1].snippet).toBeUndefined();
    });
  });

  describe('tool failure', () => {
    it('throws when web search fails', async () => {
      const agent = createResearchAgent({
        llm: fakeLlmJson(VALID_OUTPUT),
        searchFn: vi.fn().mockRejectedValue(new Error('Network error')),
      });

      await expect(agent.runResearch(makeInput())).rejects.toThrow('Web search failed');
    });

    it('does not return fake ResearchOutput after search failure', async () => {
      const agent = createResearchAgent({
        llm: fakeLlmJson(VALID_OUTPUT),
        searchFn: vi.fn().mockRejectedValue(new Error('Service down')),
      });

      try {
        await agent.runResearch(makeInput());
        expect.fail('Should have thrown');
      } catch (err) {
        expect((err as Error).message).toContain('Web search failed');
        expect((err as Error).message).not.toContain('summary');
      }
    });

    it('search timeout throws controlled error', async () => {
      const agent = createResearchAgent({
        llm: fakeLlmJson(VALID_OUTPUT),
        searchFn: vi.fn().mockRejectedValue(new Error('Web search request timed out')),
      });

      await expect(agent.runResearch(makeInput())).rejects.toThrow('Web search failed');
    });
  });

  describe('LLM failure', () => {
    it('throws when LLM provider fails', async () => {
      const agent = createResearchAgent({
        llm: {
          generate: vi.fn().mockRejectedValue(new Error('Provider error: Rate limit')),
        },
        searchFn: fakeSearch([]),
      });

      await expect(agent.runResearch(makeInput())).rejects.toThrow('Provider error');
    });

    it('throws when LLM returns success=false', async () => {
      const agent = createResearchAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({ success: false, output: null }),
        },
        searchFn: fakeSearch([]),
      });

      await expect(agent.runResearch(makeInput())).rejects.toThrow('LLM failed to generate research synthesis');
    });

    it('throws when LLM returns null output', async () => {
      const agent = createResearchAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({ success: true, output: null }),
        },
        searchFn: fakeSearch([]),
      });

      await expect(agent.runResearch(makeInput())).rejects.toThrow('LLM failed to generate research synthesis');
    });

    it('does not return fake content after LLM failure', async () => {
      const agent = createResearchAgent({
        llm: {
          generate: vi.fn().mockRejectedValue(new Error('Provider down')),
        },
        searchFn: fakeSearch([]),
      });

      try {
        await agent.runResearch(makeInput());
        expect.fail('Should have thrown');
      } catch (err) {
        expect((err as Error).message).not.toContain('Research completed');
        expect((err as Error).message).not.toContain('stub');
      }
    });
  });

  describe('malformed output', () => {
    it('throws when LLM returns non-JSON text', async () => {
      const agent = createResearchAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({ success: true, output: 'Here is the analysis of the job...' }),
        },
        searchFn: fakeSearch([]),
      });

      await expect(agent.runResearch(makeInput())).rejects.toThrow('Failed to parse LLM response');
    });

    it('throws when LLM returns JSON missing summary', async () => {
      const agent = createResearchAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({ success: true, output: JSON.stringify({ sources: [] }) }),
        },
        searchFn: fakeSearch([]),
      });

      await expect(agent.runResearch(makeInput())).rejects.toThrow('Invalid research output');
    });

    it('throws when LLM returns JSON with empty summary', async () => {
      const agent = createResearchAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({ success: true, output: JSON.stringify({ summary: '', sources: [] }) }),
        },
        searchFn: fakeSearch([]),
      });

      await expect(agent.runResearch(makeInput())).rejects.toThrow('Invalid research output');
    });

    it('throws when sources have invalid URL', async () => {
      const agent = createResearchAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: JSON.stringify({
              summary: 'Valid summary',
              sources: [{ title: 'Src', url: 'not-a-url', snippet: 'text' }],
            }),
          }),
        },
        searchFn: fakeSearch([]),
      });

      await expect(agent.runResearch(makeInput())).rejects.toThrow('Invalid research output');
    });

    it('throws when sources have empty title', async () => {
      const agent = createResearchAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: JSON.stringify({
              summary: 'Valid summary',
              sources: [{ title: '', url: 'https://valid.com', snippet: 'text' }],
            }),
          }),
        },
        searchFn: fakeSearch([]),
      });

      await expect(agent.runResearch(makeInput())).rejects.toThrow('Invalid research output');
    });

    it('throws when LLM returns array instead of object', async () => {
      const agent = createResearchAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({ success: true, output: JSON.stringify([1, 2, 3]) }),
        },
        searchFn: fakeSearch([]),
      });

      await expect(agent.runResearch(makeInput())).rejects.toThrow('Invalid research output');
    });

    it('throws when LLM wraps JSON in code block with extra text', async () => {
      const agent = createResearchAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: `Here is the analysis:\n\`\`\`json\n${JSON.stringify(VALID_OUTPUT)}\n\`\`\`\nDone.`,
          }),
        },
        searchFn: fakeSearch([]),
      });

      const result = await agent.runResearch(makeInput());
      expect(result.data.summary).toBeTruthy();
    });

    it('malformed data is NOT returned as valid ResearchOutput', async () => {
      const agent = createResearchAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: JSON.stringify({ foo: 'bar', baz: 123 }),
          }),
        },
        searchFn: fakeSearch([]),
      });

      try {
        await agent.runResearch(makeInput());
        expect.fail('Should have thrown');
      } catch (err) {
        expect((err as Error).message).toContain('Invalid research output');
      }
    });
  });

  describe('valid output', () => {
    it('passes validation with minimal valid output', async () => {
      const output: ResearchOutput = {
        summary: 'Analysis complete',
        sources: [],
      };

      const agent = createResearchAgent({
        llm: fakeLlmJson(output),
        searchFn: fakeSearch([]),
      });

      const result = await agent.runResearch(makeInput());
      expect(result.data.summary).toBe('Analysis complete');
      expect(result.data.sources).toEqual([]);
    });

    it('passes validation with multiple valid sources', async () => {
      const output: ResearchOutput = {
        summary: 'Comprehensive analysis',
        sources: [
          { title: 'Source 1', url: 'https://s1.com', snippet: 'One' },
          { title: 'Source 2', url: 'https://s2.com', snippet: 'Two' },
          { title: 'Source 3', url: 'https://s3.com' },
        ],
      };

      const agent = createResearchAgent({
        llm: fakeLlmJson(output),
        searchFn: fakeSearch([]),
      });

      const result = await agent.runResearch(makeInput());
      expect(result.data.sources).toHaveLength(3);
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

      const agent = createResearchAgent({
        llm: fakeLlm,
        searchFn: fakeSearch([]),
      });

      const result = await agent.runResearch(makeInput());
      expect(result.data.summary).toBeTruthy();
      expect(fakeLlm.generate).toHaveBeenCalledTimes(1);
    });
  });

  describe('missing job', () => {
    it('throws when payload has no job', async () => {
      const agent = createResearchAgent({
        llm: fakeLlmJson(VALID_OUTPUT),
        searchFn: fakeSearch([]),
      });

      await expect(agent.runResearch({ jobId: 'test', payload: undefined })).rejects.toThrow('Research agent requires job information');
    });
  });

  describe('empty search results', () => {
    it('passes empty results to LLM without failing', async () => {
      const output: ResearchOutput = {
        summary: 'Limited search results were available. The job appears to be a React development role.',
        sources: [],
      };

      const agent = createResearchAgent({
        llm: fakeLlmJson(output),
        searchFn: fakeSearch([]),
      });

      const result = await agent.runResearch(makeInput());
      expect(result.data.summary).toBeTruthy();
      expect(result.data.sources).toEqual([]);
    });
  });
});
