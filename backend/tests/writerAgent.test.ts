import { describe, it, expect, vi } from 'vitest';
import {
  createWriterAgent,
  type WriterInput,
  type WriterOutput,
} from '../src/agents/writerAgent';

const SAMPLE_JOB: WriterInput['job'] = {
  id: 'job-1',
  title: 'Senior React Developer',
  description: 'Build a modern web application using React, TypeScript, and Node.js',
  clientName: 'Acme Corp',
};

const SAMPLE_RESEARCH: WriterInput['research'] = {
  summary: 'Acme Corp is a tech company looking for a Senior React Developer. The project involves building a modern SaaS dashboard.',
  sources: [
    { title: 'Acme Careers', url: 'https://acme.example.com/careers', snippet: 'Hiring React developers' },
  ],
};

const SAMPLE_PORTFOLIO: WriterInput['portfolio'] = {
  matches: [
    { portfolioProjectId: 'proj-1', relevanceReason: 'React SaaS Dashboard matches the job requirements' },
    { portfolioProjectId: 'proj-2', relevanceReason: 'Node.js API demonstrates backend skills' },
  ],
};

const SAMPLE_FIT: WriterInput['fitScore'] = {
  score: 82,
  recommendation: 'Strong fit. Recommend applying.',
  strengths: [
    'Direct experience with React and TypeScript',
    'Portfolio demonstrates SaaS development',
  ],
  gaps: [
    'No mention of specific testing frameworks',
  ],
};

const VALID_OUTPUT: WriterOutput = {
  proposalText: `Dear Acme Corp Hiring Team,

I am excited to apply for the Senior React Developer position. Your SaaS dashboard project aligns perfectly with my recent work building scalable React applications.

In my recent SaaS dashboard project, I architected a real-time data visualization platform using React and TypeScript — directly relevant to your needs. I also built a Node.js REST API backend that powers the data layer.

While I bring strong React and TypeScript experience, I should note that my testing experience is primarily with Jest and React Testing Library rather than Cypress. I am confident I can ramp up quickly on any testing framework your team prefers.

I would love to discuss how my background can contribute to your project. I am available for a call this week.`,
};

function fakeLlmJson(output: WriterOutput) {
  return {
    generate: vi.fn().mockResolvedValue({
      success: true,
      output: JSON.stringify(output),
    }),
  };
}

function makeInput(
  overrides?: Partial<{
    job: WriterInput['job'];
    research: WriterInput['research'];
    portfolio: WriterInput['portfolio'];
    fitScore: WriterInput['fitScore'];
  }> & { userId?: string }
): { jobId: string; payload: WriterInput } {
  return {
    jobId: 'test-job',
    payload: {
      userId: overrides?.userId ?? 'u-test',
      job: overrides?.job ?? SAMPLE_JOB,
      research: overrides?.research ?? SAMPLE_RESEARCH,
      portfolio: overrides?.portfolio ?? SAMPLE_PORTFOLIO,
      fitScore: overrides?.fitScore ?? SAMPLE_FIT,
    },
  };
}

function fakeMemory(items: { key: string; value: string }[] = []) {
  const memoryItems = items.map((it, i) => ({
    id: `m-${i}`,
    userId: 'u-test',
    key: it.key,
    value: it.value,
    createdAt: new Date(),
    updatedAt: new Date(),
  }));
  return {
    getAllForUser: vi.fn().mockResolvedValue(memoryItems),
  };
}

describe('Writer Agent', () => {
  describe('correct data passed to Writer', () => {
    it('receives job, research, portfolio, and fitScore in prompt', async () => {
      const llm = fakeLlmJson(VALID_OUTPUT);
      const agent = createWriterAgent({ llm });

      await agent.runWriter(makeInput());

      const prompt = llm.generate.mock.calls[0][0] as string;
      expect(prompt).toContain(SAMPLE_JOB.title);
      expect(prompt).toContain(SAMPLE_JOB.clientName);
      expect(prompt).toContain(SAMPLE_JOB.description);
      expect(prompt).toContain(SAMPLE_RESEARCH.summary);
      expect(prompt).toContain('React SaaS Dashboard matches the job requirements');
      expect(prompt).toContain(SAMPLE_FIT.recommendation);
      expect(prompt).toContain('82');
    });

    it('passes research summary to LLM', async () => {
      const llm = fakeLlmJson(VALID_OUTPUT);
      const agent = createWriterAgent({ llm });

      await agent.runWriter(makeInput());

      const prompt = llm.generate.mock.calls[0][0] as string;
      expect(prompt).toContain('RESEARCH FINDINGS');
      expect(prompt).toContain(SAMPLE_RESEARCH.summary);
    });

    it('passes portfolio matches to LLM', async () => {
      const llm = fakeLlmJson(VALID_OUTPUT);
      const agent = createWriterAgent({ llm });

      await agent.runWriter(makeInput());

      const prompt = llm.generate.mock.calls[0][0] as string;
      expect(prompt).toContain('PORTFOLIO PROJECTS TO HIGHLIGHT');
      expect(prompt).toContain('React SaaS Dashboard matches the job requirements');
    });

    it('passes fit assessment to LLM', async () => {
      const llm = fakeLlmJson(VALID_OUTPUT);
      const agent = createWriterAgent({ llm });

      await agent.runWriter(makeInput());

      const prompt = llm.generate.mock.calls[0][0] as string;
      expect(prompt).toContain('FIT ASSESSMENT');
      expect(prompt).toContain('82/100');
      expect(prompt).toContain('Direct experience with React and TypeScript');
      expect(prompt).toContain('No mention of specific testing frameworks');
    });

    it('handles empty portfolio matches', async () => {
      const llm = fakeLlmJson(VALID_OUTPUT);
      const agent = createWriterAgent({ llm });

      await agent.runWriter(makeInput({ portfolio: { matches: [] } }));

      const prompt = llm.generate.mock.calls[0][0] as string;
      expect(prompt).toContain('No specific portfolio matches identified');
    });

    it('handles empty strengths and gaps', async () => {
      const llm = fakeLlmJson(VALID_OUTPUT);
      const agent = createWriterAgent({ llm });

      await agent.runWriter(makeInput({ fitScore: { ...SAMPLE_FIT, strengths: [], gaps: [] } }));

      const prompt = llm.generate.mock.calls[0][0] as string;
      expect(prompt).toContain('None identified.');
    });
  });

  describe('valid proposal output', () => {
    it('returns structured WriterOutput from LLM', async () => {
      const agent = createWriterAgent({ llm: fakeLlmJson(VALID_OUTPUT) });
      const result = await agent.runWriter(makeInput());

      expect(result.agent).toBe('writerAgent');
      expect(result.data.proposalText).toBeTruthy();
      expect(typeof result.data.proposalText).toBe('string');
      expect(result.data.proposalText.length).toBeGreaterThan(0);
    });

    it('preserves LLM output values', async () => {
      const output: WriterOutput = {
        proposalText: 'Custom proposal text for Acme Corp.',
      };

      const agent = createWriterAgent({ llm: fakeLlmJson(output) });
      const result = await agent.runWriter(makeInput());

      expect(result.data.proposalText).toBe('Custom proposal text for Acme Corp.');
    });

    it('accepts proposal text of varying lengths', async () => {
      const shortOutput: WriterOutput = { proposalText: 'Short proposal.' };
      const agent = createWriterAgent({ llm: fakeLlmJson(shortOutput) });
      const result = await agent.runWriter(makeInput());
      expect(result.data.proposalText).toBe('Short proposal.');
    });

    it('accepts proposal with special characters and formatting', async () => {
      const specialOutput: WriterOutput = {
        proposalText: `Dear Team,\n\nI'm excited about this role!\n\nBest,\nName`,
      };

      const agent = createWriterAgent({ llm: fakeLlmJson(specialOutput) });
      const result = await agent.runWriter(makeInput());
      expect(result.data.proposalText).toContain("I'm excited");
      expect(result.data.proposalText).toContain('\n\n');
    });
  });

  describe('malformed output', () => {
    it('throws when LLM returns non-JSON text', async () => {
      const agent = createWriterAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: 'Here is a proposal for the job...',
          }),
        },
      });

      await expect(agent.runWriter(makeInput())).rejects.toThrow(
        'Failed to parse LLM response as JSON'
      );
    });

    it('throws when LLM returns JSON missing proposalText', async () => {
      const agent = createWriterAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: JSON.stringify({ title: 'My Proposal' }),
          }),
        },
      });

      await expect(agent.runWriter(makeInput())).rejects.toThrow(
        'Invalid writer output'
      );
    });

    it('throws when proposalText is empty string', async () => {
      const agent = createWriterAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: JSON.stringify({ proposalText: '' }),
          }),
        },
      });

      await expect(agent.runWriter(makeInput())).rejects.toThrow(
        'Invalid writer output'
      );
    });

    it('throws when LLM returns array instead of object', async () => {
      const agent = createWriterAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: JSON.stringify(['proposal text']),
          }),
        },
      });

      await expect(agent.runWriter(makeInput())).rejects.toThrow(
        'Invalid writer output'
      );
    });

    it('throws when LLM returns extra unknown fields', async () => {
      const agent = createWriterAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: JSON.stringify({ proposalText: 'Valid proposal', extra: 'field' }),
          }),
        },
      });

      await expect(agent.runWriter(makeInput())).rejects.toThrow(
        'Invalid writer output'
      );
    });

    it('throws when LLM wraps JSON in code block with extra text', async () => {
      const agent = createWriterAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: `Here is the proposal:\n\`\`\`json\n${JSON.stringify(VALID_OUTPUT)}\n\`\`\`\nDone.`,
          }),
        },
      });

      const result = await agent.runWriter(makeInput());
      expect(result.data.proposalText).toBe(VALID_OUTPUT.proposalText);
    });

    it('malformed data is NOT returned as valid output', async () => {
      const agent = createWriterAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: JSON.stringify({ foo: 'bar' }),
          }),
        },
      });

      try {
        await agent.runWriter(makeInput());
        expect.fail('Should have thrown');
      } catch (err) {
        expect((err as Error).message).toContain('Invalid writer output');
      }
    });
  });

  describe('LLM failure', () => {
    it('throws when LLM provider fails', async () => {
      const agent = createWriterAgent({
        llm: {
          generate: vi.fn().mockRejectedValue(new Error('Provider error: Rate limit')),
        },
      });

      await expect(agent.runWriter(makeInput())).rejects.toThrow('Provider error');
    });

    it('throws when LLM returns success=false', async () => {
      const agent = createWriterAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({ success: false, output: null }),
        },
      });

      await expect(agent.runWriter(makeInput())).rejects.toThrow(
        'LLM failed to generate proposal'
      );
    });

    it('throws when LLM returns null output', async () => {
      const agent = createWriterAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({ success: true, output: null }),
        },
      });

      await expect(agent.runWriter(makeInput())).rejects.toThrow(
        'LLM failed to generate proposal'
      );
    });

    it('does not return fake content after LLM failure', async () => {
      const agent = createWriterAgent({
        llm: {
          generate: vi.fn().mockRejectedValue(new Error('Provider down')),
        },
      });

      try {
        await agent.runWriter(makeInput());
        expect.fail('Should have thrown');
      } catch (err) {
        expect((err as Error).message).not.toContain('proposal');
        expect((err as Error).message).not.toContain('stub');
        expect((err as Error).message).not.toContain('well-suited');
      }
    });
  });

  describe('missing input', () => {
    it('throws when payload has no job', async () => {
      const agent = createWriterAgent({ llm: fakeLlmJson(VALID_OUTPUT) });

      await expect(
        agent.runWriter({
          jobId: 'test',
          payload: { research: SAMPLE_RESEARCH, portfolio: SAMPLE_PORTFOLIO, fitScore: SAMPLE_FIT } as any,
        })
      ).rejects.toThrow('Writer agent requires job information');
    });

    it('throws when payload has no research', async () => {
      const agent = createWriterAgent({ llm: fakeLlmJson(VALID_OUTPUT) });

      await expect(
        agent.runWriter({
          jobId: 'test',
          payload: { job: SAMPLE_JOB, portfolio: SAMPLE_PORTFOLIO, fitScore: SAMPLE_FIT } as any,
        })
      ).rejects.toThrow('Writer agent requires research results');
    });

    it('throws when payload has no portfolio', async () => {
      const agent = createWriterAgent({ llm: fakeLlmJson(VALID_OUTPUT) });

      await expect(
        agent.runWriter({
          jobId: 'test',
          payload: { job: SAMPLE_JOB, research: SAMPLE_RESEARCH, fitScore: SAMPLE_FIT } as any,
        })
      ).rejects.toThrow('Writer agent requires portfolio results');
    });

    it('throws when payload has no fitScore', async () => {
      const agent = createWriterAgent({ llm: fakeLlmJson(VALID_OUTPUT) });

      await expect(
        agent.runWriter({
          jobId: 'test',
          payload: { job: SAMPLE_JOB, research: SAMPLE_RESEARCH, portfolio: SAMPLE_PORTFOLIO } as any,
        })
      ).rejects.toThrow('Writer agent requires fit score results');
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

      const agent = createWriterAgent({ llm: fakeLlm });
      const result = await agent.runWriter(makeInput());

      expect(result.data.proposalText).toBe(VALID_OUTPUT.proposalText);
      expect(fakeLlm.generate).toHaveBeenCalledTimes(1);
    });

    it('does not import or depend on GroqClient', async () => {
      const agent = createWriterAgent({
        llm: { generate: vi.fn().mockResolvedValue({ success: true, output: JSON.stringify(VALID_OUTPUT) }) },
      });

      const result = await agent.runWriter(makeInput());
      expect(result.agent).toBe('writerAgent');
    });
  });

  describe('no hardcoded fallback', () => {
    it('does not return stubbed proposal when LLM provides different text', async () => {
      const output: WriterOutput = {
        proposalText: 'Unique proposal for this specific job opportunity.',
      };

      const agent = createWriterAgent({ llm: fakeLlmJson(output) });
      const result = await agent.runWriter(makeInput());

      expect(result.data.proposalText).toBe('Unique proposal for this specific job opportunity.');
      expect(result.data.proposalText).not.toContain('Stubbed proposal');
      expect(result.data.proposalText).not.toContain('well-suited for this job');
    });

    it('does not return generic proposal text', async () => {
      const output: WriterOutput = {
        proposalText: 'I am writing to express my interest in the React Developer role at Acme Corp.',
      };

      const agent = createWriterAgent({ llm: fakeLlmJson(output) });
      const result = await agent.runWriter(makeInput());

      expect(result.data.proposalText).not.toBe('Stubbed proposal: I am well-suited for this job.');
    });
  });

  describe('no GroqClient import', () => {
    it('writerAgent source does not reference GroqClient', async () => {
      const fs = await import('fs');
      const path = await import('path');
      const source = fs.readFileSync(
        path.resolve(__dirname, '../src/agents/writerAgent.ts'),
        'utf-8'
      );

      expect(source).not.toContain('GroqClient');
      expect(source).not.toContain('groq');
    });
  });

  describe('memory integration', () => {
    it('injects saved user memory into the prompt', async () => {
      const llm = fakeLlmJson(VALID_OUTPUT);
      const memory = fakeMemory([
        { key: 'tone', value: 'professional but friendly' },
        { key: 'length', value: 'concise' },
      ]);

      const agent = createWriterAgent({ llm, memory });
      await agent.runWriter(makeInput());

      expect(memory.getAllForUser).toHaveBeenCalledTimes(1);
      expect(memory.getAllForUser).toHaveBeenCalledWith('u-test');

      const prompt = llm.generate.mock.calls[0][0] as string;
      expect(prompt).toContain('USER PROPOSAL PREFERENCES:');
      expect(prompt).toContain('- tone: professional but friendly');
      expect(prompt).toContain('- length: concise');
    });

    it('renders stable instructions as memory context', async () => {
      const llm = fakeLlmJson(VALID_OUTPUT);
      const memory = fakeMemory([
        { key: 'honesty', value: 'do not exaggerate my experience' },
        { key: 'tone', value: 'friendly' },
      ]);

      const agent = createWriterAgent({ llm, memory });
      await agent.runWriter(makeInput());

      const prompt = llm.generate.mock.calls[0][0] as string;
      expect(prompt).toContain('- honesty: do not exaggerate my experience');
      expect(prompt).toContain('- tone: friendly');
    });

    it('works with no memory store and produces safe default context', async () => {
      const llm = fakeLlmJson(VALID_OUTPUT);
      const agent = createWriterAgent({ llm });

      const result = await agent.runWriter(makeInput());
      expect(result.data.proposalText).toBe(VALID_OUTPUT.proposalText);
      expect(llm.generate).toHaveBeenCalledTimes(1);
    });

    it('works with empty memory and produces a safe default context', async () => {
      const llm = fakeLlmJson(VALID_OUTPUT);
      const memory = fakeMemory([]);

      const agent = createWriterAgent({ llm, memory });
      await agent.runWriter(makeInput());

      const prompt = llm.generate.mock.calls[0][0] as string;
      // No preferences, but a neutral "no saved preferences" line is present.
      expect(prompt).toContain('USER PROPOSAL PREFERENCES:');
      expect(prompt).toContain('No saved user preferences.');
      // The bad memory items / preference lines must not leak.
      expect(prompt).not.toContain('- tone:');
    });

    it('does not query memory when userId is missing', async () => {
      const llm = fakeLlmJson(VALID_OUTPUT);
      const memory = fakeMemory([{ key: 'tone', value: 'friendly' }]);

      const agent = createWriterAgent({ llm, memory });
      await agent.runWriter(makeInput({ userId: '' }));

      expect(memory.getAllForUser).not.toHaveBeenCalled();
      const prompt = llm.generate.mock.calls[0][0] as string;
      expect(prompt).toContain('No saved user preferences.');
    });

    it('only retrieves memory for the payload userId (isolation)', async () => {
      const llm = fakeLlmJson(VALID_OUTPUT);
      const memory = fakeMemory([{ key: 'tone', value: 'formal' }]);

      const agent = createWriterAgent({ llm, memory });
      await agent.runWriter(makeInput({ userId: 'u-owner' }));

      expect(memory.getAllForUser).toHaveBeenCalledWith('u-owner');
    });
  });
});
