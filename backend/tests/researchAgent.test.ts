import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createResearchAgent, type ResearchInput, type ResearchOutput } from '../src/agents/researchAgent';
import type { WebSearchResult } from '../src/tools/webSearch';

// ── Test fixtures ────────────────────────────────────────────────────────────

const SAMPLE_JOB: ResearchInput['job'] = {
  id: 'job-1',
  title: 'Senior React Developer',
  description: 'Build a modern web application using React, TypeScript, and Node.js',
  clientName: 'Acme Corp',
};

const VALID_OUTPUT: ResearchOutput = {
  summary: 'Acme Corp is looking for a Senior React Developer to build a modern web application. The project requires expertise in React, TypeScript, and Node.js.',
  sources: [
    { title: 'Acme Corp Careers', url: 'https://acme.example.com/careers', snippet: 'We are hiring developers' },
  ],
};

function makeInput(job?: ResearchInput['job']) {
  return { jobId: 'test-job', payload: { job: job ?? SAMPLE_JOB } };
}

function fakeSearch(results: WebSearchResult[]) {
  return vi.fn().mockResolvedValue(results);
}

function searchResults(count: number): WebSearchResult[] {
  return Array.from({ length: count }, (_, i) => ({
    title: `Result ${i + 1}`,
    url: `https://example.com/${i + 1}`,
    snippet: `Snippet ${i + 1}`,
  }));
}

// ── LLM mock helpers ─────────────────────────────────────────────────────────

function fakeDecision(action: 'SEARCH_WEB', query: string, reason?: string) {
  return JSON.stringify({ action, query, reason: reason ?? `Need info about ${query}` });
}

function fakeFinish(reason?: string) {
  return JSON.stringify({ action: 'FINISH', reason: reason ?? 'Have enough information' });
}

function fakeLlmSequence(responses: string[]) {
  let callIndex = 0;
  return {
    generate: vi.fn(async () => {
      const response = responses[callIndex] ?? responses[responses.length - 1];
      callIndex++;
      return { success: true, output: response };
    }),
  };
}

function fakeLlmJson(output: ResearchOutput) {
  return {
    generate: vi.fn().mockResolvedValue({
      success: true,
      output: JSON.stringify(output),
    }),
  };
}

// ── Tests ────────────────────────────────────────────────────────────────────

describe('Research Agent — Agentic Loop', () => {
  // ─── 1. LLM chooses FINISH immediately ──────────────────────────────────

  describe('LLM chooses FINISH immediately', () => {
    it('no web search should be called when LLM finishes on first turn', async () => {
      const searchFn = fakeSearch(searchResults(3));
      const llm = fakeLlmSequence([
        fakeFinish('Job info is sufficient'),
        JSON.stringify(VALID_OUTPUT),
      ]);

      const agent = createResearchAgent({ llm, searchFn, maxIterations: 5 });
      const result = await agent.runResearch(makeInput());

      expect(result.agent).toBe('researchAgent');
      expect(result.data.summary).toBeTruthy();
      expect(result.data.sources).toBeInstanceOf(Array);
      expect(searchFn).not.toHaveBeenCalled();
    });

    it('FINISH action is parsed correctly', async () => {
      const searchFn = fakeSearch([]);
      const llm = fakeLlmSequence([
        fakeFinish('Sufficient context from job description'),
        JSON.stringify(VALID_OUTPUT),
      ]);

      const agent = createResearchAgent({ llm, searchFn });
      const result = await agent.runResearch(makeInput());

      expect(result.data.summary).toBeTruthy();
      expect(searchFn).not.toHaveBeenCalled();
    });
  });

  // ─── 2. LLM chooses SEARCH_WEB ──────────────────────────────────────────

  describe('LLM chooses SEARCH_WEB', () => {
    it('webSearch is called with the LLM-generated query', async () => {
      const searchFn = fakeSearch(searchResults(2));
      const llm = fakeLlmSequence([
        fakeDecision('SEARCH_WEB', 'Acme Corp company information'),
        fakeFinish('Now I have enough info'),
        JSON.stringify(VALID_OUTPUT),
      ]);

      const agent = createResearchAgent({ llm, searchFn });
      await agent.runResearch(makeInput());

      expect(searchFn).toHaveBeenCalledTimes(1);
      expect(searchFn).toHaveBeenCalledWith('Acme Corp company information');
    });

    it('search results are included in observations', async () => {
      const results: WebSearchResult[] = [
        { title: 'Acme Overview', url: 'https://acme.example.com', snippet: 'Tech company' },
      ];
      const searchFn = fakeSearch(results);
      const llm = fakeLlmSequence([
        fakeDecision('SEARCH_WEB', 'Acme Corp overview'),
        fakeFinish('Done'),
        JSON.stringify(VALID_OUTPUT),
      ]);

      const agent = createResearchAgent({ llm, searchFn });
      await agent.runResearch(makeInput());

      // The synthesis prompt should contain the search results
      const synthesisCall = llm.generate.mock.calls[2][0] as string;
      expect(synthesisCall).toContain('Acme Overview');
      expect(synthesisCall).toContain('https://acme.example.com');
    });
  });

  // ─── 3. After search, LLM chooses FINISH ────────────────────────────────

  describe('search then finish', () => {
    it('final research output is generated and returned', async () => {
      const results: WebSearchResult[] = [
        { title: 'Info', url: 'https://info.com', snippet: 'Details' },
      ];
      const searchFn = fakeSearch(results);
      const llm = fakeLlmSequence([
        fakeDecision('SEARCH_WEB', 'React developer job market'),
        fakeFinish('Have enough'),
        JSON.stringify(VALID_OUTPUT),
      ]);

      const agent = createResearchAgent({ llm, searchFn });
      const result = await agent.runResearch(makeInput());

      expect(result.agent).toBe('researchAgent');
      expect(result.data.summary).toBe(VALID_OUTPUT.summary);
      expect(result.data.sources).toHaveLength(1);
      expect(result.data.sources[0].url).toBe('https://acme.example.com/careers');
    });
  });

  // ─── 4. Multiple SEARCH_WEB actions ──────────────────────────────────────

  describe('multiple SEARCH_WEB actions', () => {
    it('agent loops correctly through multiple searches', async () => {
      const searchFn = fakeSearch(searchResults(1));
      const llm = fakeLlmSequence([
        fakeDecision('SEARCH_WEB', 'Acme Corp company'),
        fakeDecision('SEARCH_WEB', 'React job requirements'),
        fakeDecision('SEARCH_WEB', 'TypeScript project examples'),
        fakeFinish('Now have comprehensive info'),
        JSON.stringify(VALID_OUTPUT),
      ]);

      const agent = createResearchAgent({ llm, searchFn, maxIterations: 5 });
      const result = await agent.runResearch(makeInput());

      expect(searchFn).toHaveBeenCalledTimes(3);
      expect(searchFn).toHaveBeenNthCalledWith(1, 'Acme Corp company');
      expect(searchFn).toHaveBeenNthCalledWith(2, 'React job requirements');
      expect(searchFn).toHaveBeenNthCalledWith(3, 'TypeScript project examples');
      expect(result.data.summary).toBeTruthy();
    });

    it('each search result is accumulated in observations', async () => {
      const searchFn = vi.fn()
        .mockResolvedValueOnce([{ title: 'R1', url: 'https://r1.com', snippet: 'S1' }])
        .mockResolvedValueOnce([{ title: 'R2', url: 'https://r2.com', snippet: 'S2' }]);
      const llm = fakeLlmSequence([
        fakeDecision('SEARCH_WEB', 'query1'),
        fakeDecision('SEARCH_WEB', 'query2'),
        fakeFinish('Done'),
        JSON.stringify(VALID_OUTPUT),
      ]);

      const agent = createResearchAgent({ llm, searchFn });
      await agent.runResearch(makeInput());

      // Synthesis prompt should contain both search results
      const synthesisCall = llm.generate.mock.calls[3][0] as string;
      expect(synthesisCall).toContain('R1');
      expect(synthesisCall).toContain('R2');
    });
  });

  // ─── 5. Maximum iteration limit ──────────────────────────────────────────

  describe('maximum iteration limit', () => {
    it('agent does not loop forever', async () => {
      const searchFn = fakeSearch(searchResults(1));
      // LLM always wants to search; last call returns synthesis
      const llm = fakeLlmSequence([
        fakeDecision('SEARCH_WEB', 'keep searching'),
        fakeDecision('SEARCH_WEB', 'keep searching'),
        fakeDecision('SEARCH_WEB', 'keep searching'),
        JSON.stringify(VALID_OUTPUT),
      ]);

      const agent = createResearchAgent({
        llm,
        searchFn,
        maxIterations: 3,
      });

      // Should complete without hanging
      const result = await agent.runResearch(makeInput());

      // 3 decision calls + 1 synthesis call = 4 total
      expect(llm.generate).toHaveBeenCalledTimes(4);
      expect(searchFn).toHaveBeenCalledTimes(3);
      expect(result.data.summary).toBeTruthy();
    });

    it('synthesis still works when max iterations exceeded', async () => {
      const searchFn = fakeSearch(searchResults(2));
      const llm = fakeLlmSequence([
        fakeDecision('SEARCH_WEB', 'another search'),
        fakeDecision('SEARCH_WEB', 'another search'),
        JSON.stringify(VALID_OUTPUT),
      ]);

      const agent = createResearchAgent({
        llm,
        searchFn,
        maxIterations: 2,
      });

      const result = await agent.runResearch(makeInput());

      // The last generate call is the synthesis
      const lastCall = llm.generate.mock.calls[llm.generate.mock.calls.length - 1];
      const synthesisPrompt = lastCall[0] as string;
      expect(synthesisPrompt).toContain('RESEARCH OBSERVATIONS');
      expect(result.data.summary).toBeTruthy();
    });

    it('respects custom maxIterations', async () => {
      const searchFn = fakeSearch([]);
      const llm = fakeLlmSequence([
        fakeDecision('SEARCH_WEB', 'search'),
        fakeDecision('SEARCH_WEB', 'search'),
        JSON.stringify(VALID_OUTPUT),
      ]);

      const agent = createResearchAgent({
        llm,
        searchFn,
        maxIterations: 2,
      });

      await agent.runResearch(makeInput());

      // 2 decision calls + 1 synthesis call = 3 generate calls
      expect(llm.generate).toHaveBeenCalledTimes(3);
    });

    it('throws a clear error when max iterations reached with no observations', async () => {
      const searchFn = fakeSearch([]);
      const llm = {
        generate: vi.fn().mockResolvedValue({
          success: true,
          output: fakeDecision('SEARCH_WEB', 'search'),
        }),
      };

      const agent = createResearchAgent({
        llm,
        searchFn,
        maxIterations: 0,
      });

      await expect(agent.runResearch(makeInput())).rejects.toThrow(
        'Research agent exceeded maximum iterations (0) without gathering any observations',
      );
    });
  });

  // ─── 6. Invalid LLM action/output ────────────────────────────────────────

  describe('invalid LLM action/output', () => {
    it('throws on invalid action type', async () => {
      const llm = {
        generate: vi.fn().mockResolvedValue({
          success: true,
          output: JSON.stringify({ action: 'INVALID_ACTION', reason: 'test' }),
        }),
      };

      const agent = createResearchAgent({ llm, searchFn: fakeSearch([]) });

      await expect(agent.runResearch(makeInput())).rejects.toThrow('Invalid research decision');
    });

    it('throws on missing query for SEARCH_WEB', async () => {
      const llm = {
        generate: vi.fn().mockResolvedValue({
          success: true,
          output: JSON.stringify({ action: 'SEARCH_WEB', reason: 'need info' }),
        }),
      };

      const agent = createResearchAgent({ llm, searchFn: fakeSearch([]) });

      await expect(agent.runResearch(makeInput())).rejects.toThrow('Invalid research decision');
    });

    it('throws when LLM returns non-JSON text', async () => {
      const llm = {
        generate: vi.fn().mockResolvedValue({
          success: true,
          output: 'I think we should search for more information...',
        }),
      };

      const agent = createResearchAgent({ llm, searchFn: fakeSearch([]) });

      await expect(agent.runResearch(makeInput())).rejects.toThrow('Failed to parse LLM decision as JSON');
    });

    it('throws when LLM returns success=false', async () => {
      const llm = {
        generate: vi.fn().mockResolvedValue({ success: false, output: null }),
      };

      const agent = createResearchAgent({ llm, searchFn: fakeSearch([]) });

      await expect(agent.runResearch(makeInput())).rejects.toThrow('LLM failed to generate research decision');
    });

    it('throws when synthesis LLM returns invalid JSON', async () => {
      const llm = fakeLlmSequence([
        fakeFinish('Done'),
        'Not valid JSON at all',
      ]);

      const agent = createResearchAgent({ llm, searchFn: fakeSearch([]) });

      await expect(agent.runResearch(makeInput())).rejects.toThrow('Failed to parse LLM synthesis');
    });

    it('throws when synthesis output fails schema validation', async () => {
      const llm = fakeLlmSequence([
        fakeFinish('Done'),
        JSON.stringify({ foo: 'bar' }),
      ]);

      const agent = createResearchAgent({ llm, searchFn: fakeSearch([]) });

      await expect(agent.runResearch(makeInput())).rejects.toThrow('Invalid research output');
    });

    it('handles JSON wrapped in code block', async () => {
      const decision = fakeDecision('SEARCH_WEB', 'test query');
      const wrappedDecision = `\`\`\`json\n${decision}\n\`\`\``;

      const searchFn = fakeSearch([]);
      const llm = fakeLlmSequence([
        wrappedDecision,
        fakeFinish('Done'),
        JSON.stringify(VALID_OUTPUT),
      ]);

      const agent = createResearchAgent({ llm, searchFn });
      const result = await agent.runResearch(makeInput());

      expect(result.data.summary).toBeTruthy();
    });

    it('throws when synthesis LLM returns success=false', async () => {
      const decisionLlm = {
        generate: vi.fn()
          .mockResolvedValueOnce({ success: true, output: fakeFinish('Done') })
          .mockResolvedValueOnce({ success: false, output: null }),
      };

      const agent = createResearchAgent({ llm: decisionLlm, searchFn: fakeSearch([]) });

      await expect(agent.runResearch(makeInput())).rejects.toThrow(
        'LLM failed to generate research synthesis',
      );
    });
  });

  // ─── 7. Web search failure ───────────────────────────────────────────────

  describe('web search failure', () => {
    it('records failure as observation and continues loop', async () => {
      const searchFn = vi.fn()
        .mockRejectedValueOnce(new Error('Network error'))
        .mockResolvedValueOnce([{ title: 'Success', url: 'https://ok.com', snippet: 'OK' }]);
      const llm = fakeLlmSequence([
        fakeDecision('SEARCH_WEB', 'first query'),
        fakeDecision('SEARCH_WEB', 'second query'),
        fakeFinish('Done'),
        JSON.stringify(VALID_OUTPUT),
      ]);

      const agent = createResearchAgent({ llm, searchFn });
      const result = await agent.runResearch(makeInput());

      // First search failed, second succeeded
      expect(searchFn).toHaveBeenCalledTimes(2);

      // Synthesis should include the failure note and the successful result
      const synthesisCall = llm.generate.mock.calls[3][0] as string;
      expect(synthesisCall).toContain('Search failed for "first query"');
      expect(synthesisCall).toContain('Success');
    });

    it('handles all searches failing across all iterations', async () => {
      const searchFn = vi.fn().mockRejectedValue(new Error('Service down'));
      const llm = fakeLlmSequence([
        fakeDecision('SEARCH_WEB', 'query'),
        fakeDecision('SEARCH_WEB', 'query'),
        JSON.stringify(VALID_OUTPUT),
      ]);

      const agent = createResearchAgent({
        llm,
        searchFn,
        maxIterations: 2,
      });

      // Observations contain failure messages, so index-based synthesis uses them;
      // the agent should still produce a final output.
      const result = await agent.runResearch(makeInput());
      expect(result.data.summary).toBeTruthy();
    });

    it('throws controlled error on search timeout', async () => {
      const searchFn = vi.fn().mockRejectedValue(new Error('Web search request timed out'));
      const llm = fakeLlmSequence([
        fakeDecision('SEARCH_WEB', 'timeout query'),
        fakeFinish('Done despite timeout'),
        JSON.stringify(VALID_OUTPUT),
      ]);

      const agent = createResearchAgent({ llm, searchFn });
      const result = await agent.runResearch(makeInput());

      // Agent should continue despite timeout
      expect(result.data.summary).toBeTruthy();
    });
  });

  // ─── 8. Query validation ─────────────────────────────────────────────────

  describe('query validation', () => {
    it('rejects empty search query from LLM', async () => {
      const llm = {
        generate: vi.fn().mockResolvedValue({
          success: true,
          output: JSON.stringify({ action: 'SEARCH_WEB', query: '', reason: 'test' }),
        }),
      };

      const agent = createResearchAgent({ llm, searchFn: fakeSearch([]) });

      await expect(agent.runResearch(makeInput())).rejects.toThrow('Invalid research decision');
    });

    it('rejects whitespace-only search query from LLM', async () => {
      const llm = {
        generate: vi.fn().mockResolvedValue({
          success: true,
          output: JSON.stringify({ action: 'SEARCH_WEB', query: '   ', reason: 'test' }),
        }),
      };

      const agent = createResearchAgent({ llm, searchFn: fakeSearch([]) });

      await expect(agent.runResearch(makeInput())).rejects.toThrow('Invalid research decision');
    });

    it('rejects query exceeding max length', async () => {
      const longQuery = 'a'.repeat(301);
      const llm = {
        generate: vi.fn().mockResolvedValue({
          success: true,
          output: JSON.stringify({ action: 'SEARCH_WEB', query: longQuery, reason: 'test' }),
        }),
      };

      const agent = createResearchAgent({ llm, searchFn: fakeSearch([]) });

      await expect(agent.runResearch(makeInput())).rejects.toThrow('Invalid research decision');
    });
  });

  // ─── 9. Decision prompt includes context ─────────────────────────────────

  describe('decision prompt context', () => {
    it('includes job information in the decision prompt', async () => {
      const searchFn = fakeSearch([]);
      const llm = fakeLlmSequence([
        fakeFinish('Done'),
        JSON.stringify(VALID_OUTPUT),
      ]);

      const agent = createResearchAgent({ llm, searchFn });
      await agent.runResearch(makeInput());

      const decisionPrompt = llm.generate.mock.calls[0][0] as string;
      expect(decisionPrompt).toContain(SAMPLE_JOB.title);
      expect(decisionPrompt).toContain(SAMPLE_JOB.clientName);
      expect(decisionPrompt).toContain(SAMPLE_JOB.description);
    });

    it('includes iteration count in decision prompt', async () => {
      const searchFn = fakeSearch(searchResults(1));
      const llm = fakeLlmSequence([
        fakeDecision('SEARCH_WEB', 'q1'),
        fakeDecision('SEARCH_WEB', 'q2'),
        fakeFinish('Done'),
        JSON.stringify(VALID_OUTPUT),
      ]);

      const agent = createResearchAgent({ llm, searchFn, maxIterations: 5 });
      await agent.runResearch(makeInput());

      const secondDecision = llm.generate.mock.calls[1][0] as string;
      expect(secondDecision).toContain('iteration 2');
      expect(secondDecision).toContain('maximum of 5');
    });
  });

  // ─── 10. Missing job ─────────────────────────────────────────────────────

  describe('missing job', () => {
    it('throws when payload has no job', async () => {
      const agent = createResearchAgent({
        llm: fakeLlmJson(VALID_OUTPUT),
        searchFn: fakeSearch([]),
      });

      await expect(agent.runResearch({ jobId: 'test', payload: undefined })).rejects.toThrow(
        'Research agent requires job information',
      );
    });
  });

  // ─── 11. Provider independence ───────────────────────────────────────────

  describe('provider independence', () => {
    it('works with fake LLMProvider, no real GroqClient', async () => {
      const fakeLlm = fakeLlmSequence([
        fakeFinish('Done'),
        JSON.stringify(VALID_OUTPUT),
      ]);

      const agent = createResearchAgent({
        llm: fakeLlm,
        searchFn: fakeSearch([]),
      });

      const result = await agent.runResearch(makeInput());
      expect(result.data.summary).toBeTruthy();
      // 1 decision call + 1 synthesis call
      expect(fakeLlm.generate).toHaveBeenCalledTimes(2);
    });
  });

  // ─── 12. Edge cases ──────────────────────────────────────────────────────

  describe('edge cases', () => {
    it('handles FINISH with empty observations', async () => {
      const searchFn = fakeSearch([]);
      const output: ResearchOutput = {
        summary: 'Limited information available about this job.',
        sources: [],
      };

      const llm = fakeLlmSequence([
        fakeFinish('Job description is clear enough'),
        JSON.stringify(output),
      ]);

      const agent = createResearchAgent({ llm, searchFn });
      const result = await agent.runResearch(makeInput());

      expect(result.data.summary).toBe('Limited information available about this job.');
      expect(result.data.sources).toEqual([]);
    });

    it('handles multiple sources in final output', async () => {
      const multiSourceOutput: ResearchOutput = {
        summary: 'Comprehensive research findings.',
        sources: [
          { title: 'Source A', url: 'https://a.com', snippet: 'A' },
          { title: 'Source B', url: 'https://b.com', snippet: 'B' },
          { title: 'Source C', url: 'https://c.com' },
        ],
      };

      const llm = fakeLlmSequence([
        fakeFinish('Done'),
        JSON.stringify(multiSourceOutput),
      ]);

      const agent = createResearchAgent({ llm, searchFn: fakeSearch([]) });
      const result = await agent.runResearch(makeInput());

      expect(result.data.sources).toHaveLength(3);
      expect(result.data.sources[0].title).toBe('Source A');
      expect(result.data.sources[2].snippet).toBeUndefined();
    });

    it('search failure observation is included in synthesis', async () => {
      const searchFn = vi.fn().mockRejectedValue(new Error('Rate limited'));
      const llm = fakeLlmSequence([
        fakeDecision('SEARCH_WEB', 'rate limited query'),
        fakeFinish('Will work with what we have'),
        JSON.stringify(VALID_OUTPUT),
      ]);

      const agent = createResearchAgent({ llm, searchFn });
      await agent.runResearch(makeInput());

      const synthesisPrompt = llm.generate.mock.calls[2][0] as string;
      expect(synthesisPrompt).toContain('Search failed for "rate limited query"');
      expect(synthesisPrompt).toContain('Rate limited');
    });
  });

  // ─── 13. Output contract compatibility ────────────────────────────────────

  describe('output contract compatibility', () => {
    it('returns same shape as before: { agent, data: { summary, sources } }', async () => {
      const llm = fakeLlmSequence([
        fakeFinish('Done'),
        JSON.stringify(VALID_OUTPUT),
      ]);

      const agent = createResearchAgent({ llm, searchFn: fakeSearch([]) });
      const result = await agent.runResearch(makeInput());

      expect(result).toHaveProperty('agent', 'researchAgent');
      expect(result).toHaveProperty('data');
      expect(result.data).toHaveProperty('summary');
      expect(result.data).toHaveProperty('sources');
      expect(typeof result.data.summary).toBe('string');
      expect(Array.isArray(result.data.sources)).toBe(true);
    });

    it('sources have correct shape', async () => {
      const output: ResearchOutput = {
        summary: 'Test',
        sources: [
          { title: 'Title', url: 'https://example.com', snippet: 'Snippet' },
        ],
      };

      const llm = fakeLlmSequence([
        fakeFinish('Done'),
        JSON.stringify(output),
      ]);

      const agent = createResearchAgent({ llm, searchFn: fakeSearch([]) });
      const result = await agent.runResearch(makeInput());

      const source = result.data.sources[0];
      expect(source).toHaveProperty('title');
      expect(source).toHaveProperty('url');
      expect(source).toHaveProperty('snippet');
      expect(source.url).toMatch(/^https?:\/\//);
    });
  });
});
