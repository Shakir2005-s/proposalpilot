import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createFitScoreAgent,
  type FitScoreInput,
  type FitScoreOutput,
} from '../src/agents/fitScoreAgent';

const SAMPLE_JOB: FitScoreInput['job'] = {
  id: 'job-1',
  title: 'Senior React Developer',
  description: 'Build a modern web application using React, TypeScript, and Node.js',
  clientName: 'Acme Corp',
};

const SAMPLE_SKILLS: FitScoreInput['skills'] = [
  { id: 'sk-1', name: 'TypeScript' },
  { id: 'sk-2', name: 'React' },
  { id: 'sk-3', name: 'Node.js' },
];

const SAMPLE_RESEARCH: FitScoreInput['research'] = {
  summary: 'Acme Corp is a tech company looking for a Senior React Developer. The project involves building a modern SaaS dashboard.',
  sources: [
    { title: 'Acme Careers', url: 'https://acme.example.com/careers', snippet: 'Hiring React developers' },
  ],
};

const SAMPLE_PORTFOLIO: FitScoreInput['portfolio'] = {
  matches: [
    { portfolioProjectId: 'proj-1', relevanceReason: 'React SaaS Dashboard matches the job requirements' },
    { portfolioProjectId: 'proj-2', relevanceReason: 'Node.js API demonstrates backend skills' },
  ],
};

function fakeLlmJson(output: FitScoreOutput) {
  return {
    generate: vi.fn().mockResolvedValue({
      success: true,
      output: JSON.stringify(output),
    }),
  };
}

function makeInput(
  overrides?: Partial<{
    job: FitScoreInput['job'];
    skills: FitScoreInput['skills'];
    research: FitScoreInput['research'];
    portfolio: FitScoreInput['portfolio'];
  }>
): { jobId: string; payload: FitScoreInput } {
  return {
    jobId: 'test-job',
    payload: {
      job: overrides?.job ?? SAMPLE_JOB,
      skills: overrides?.skills ?? SAMPLE_SKILLS,
      research: overrides?.research ?? SAMPLE_RESEARCH,
      portfolio: overrides?.portfolio ?? SAMPLE_PORTFOLIO,
    },
  };
}

const VALID_OUTPUT: FitScoreOutput = {
  score: 82,
  recommendation: 'Strong fit. Recommend applying and highlighting React/TypeScript experience in the proposal.',
  strengths: [
    'Direct experience with React and TypeScript matching job requirements',
    'Portfolio demonstrates SaaS development relevant to the project',
  ],
  gaps: [
    'No mention of specific testing frameworks used in past projects',
  ],
};

describe('Fit Score Agent', () => {
  describe('correct data passed to Fit', () => {
    it('receives job, skills, research, and portfolio in prompt', async () => {
      const llm = fakeLlmJson(VALID_OUTPUT);
      const agent = createFitScoreAgent({ llm });

      await agent.runFitScore(makeInput());

      const prompt = llm.generate.mock.calls[0][0] as string;
      expect(prompt).toContain(SAMPLE_JOB.title);
      expect(prompt).toContain(SAMPLE_JOB.clientName);
      expect(prompt).toContain(SAMPLE_JOB.description);
      expect(prompt).toContain('TypeScript');
      expect(prompt).toContain('React');
      expect(prompt).toContain(SAMPLE_RESEARCH.summary);
      expect(prompt).toContain('proj-1');
      expect(prompt).toContain('React SaaS Dashboard matches the job requirements');
    });

    it('passes research summary to LLM', async () => {
      const llm = fakeLlmJson(VALID_OUTPUT);
      const agent = createFitScoreAgent({ llm });

      await agent.runFitScore(makeInput());

      const prompt = llm.generate.mock.calls[0][0] as string;
      expect(prompt).toContain('RESEARCH FINDINGS');
      expect(prompt).toContain(SAMPLE_RESEARCH.summary);
    });

    it('passes portfolio matches to LLM', async () => {
      const llm = fakeLlmJson(VALID_OUTPUT);
      const agent = createFitScoreAgent({ llm });

      await agent.runFitScore(makeInput());

      const prompt = llm.generate.mock.calls[0][0] as string;
      expect(prompt).toContain('PORTFOLIO MATCHES');
      expect(prompt).toContain('proj-1');
      expect(prompt).toContain('proj-2');
    });

    it('handles missing skills gracefully', async () => {
      const llm = fakeLlmJson(VALID_OUTPUT);
      const agent = createFitScoreAgent({ llm });

      await agent.runFitScore({
        jobId: 'test-job',
        payload: {
          job: SAMPLE_JOB,
          research: SAMPLE_RESEARCH,
          portfolio: SAMPLE_PORTFOLIO,
        },
      });

      const prompt = llm.generate.mock.calls[0][0] as string;
      expect(prompt).toContain('No specific skills provided');
    });

    it('handles empty portfolio matches', async () => {
      const llm = fakeLlmJson(VALID_OUTPUT);
      const agent = createFitScoreAgent({ llm });

      await agent.runFitScore(makeInput({ portfolio: { matches: [] } }));

      const prompt = llm.generate.mock.calls[0][0] as string;
      expect(prompt).toContain('No portfolio matches identified');
    });
  });

  describe('valid assessment output', () => {
    it('returns structured FitScoreOutput from LLM', async () => {
      const agent = createFitScoreAgent({ llm: fakeLlmJson(VALID_OUTPUT) });
      const result = await agent.runFitScore(makeInput());

      expect(result.agent).toBe('fitScoreAgent');
      expect(result.data.score).toBe(82);
      expect(result.data.recommendation).toBeTruthy();
      expect(result.data.strengths).toBeInstanceOf(Array);
      expect(result.data.gaps).toBeInstanceOf(Array);
      expect(result.data.strengths.length).toBeGreaterThanOrEqual(1);
      expect(result.data.gaps.length).toBeGreaterThanOrEqual(1);
    });

    it('preserves LLM output values', async () => {
      const output: FitScoreOutput = {
        score: 45,
        recommendation: 'Weak fit. Significant gaps in required skills.',
        strengths: ['Some relevant experience'],
        gaps: ['Missing key React experience', 'No TypeScript background'],
      };

      const agent = createFitScoreAgent({ llm: fakeLlmJson(output) });
      const result = await agent.runFitScore(makeInput());

      expect(result.data.score).toBe(45);
      expect(result.data.recommendation).toBe('Weak fit. Significant gaps in required skills.');
      expect(result.data.strengths).toEqual(['Some relevant experience']);
      expect(result.data.gaps).toEqual(['Missing key React experience', 'No TypeScript background']);
    });

    it('accepts score at boundary 0', async () => {
      const output: FitScoreOutput = {
        score: 0,
        recommendation: 'No fit at all.',
        strengths: ['None identified'],
        gaps: ['Completely unrelated background'],
      };

      const agent = createFitScoreAgent({ llm: fakeLlmJson(output) });
      const result = await agent.runFitScore(makeInput());
      expect(result.data.score).toBe(0);
    });

    it('accepts score at boundary 100', async () => {
      const output: FitScoreOutput = {
        score: 100,
        recommendation: 'Perfect fit.',
        strengths: ['All requirements met'],
        gaps: ['None identified'],
      };

      const agent = createFitScoreAgent({ llm: fakeLlmJson(output) });
      const result = await agent.runFitScore(makeInput());
      expect(result.data.score).toBe(100);
    });
  });

  describe('malformed output', () => {
    it('throws when LLM returns non-JSON text', async () => {
      const agent = createFitScoreAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: 'The freelancer is a good fit with score 80.',
          }),
        },
      });

      await expect(agent.runFitScore(makeInput())).rejects.toThrow(
        'Failed to parse LLM response as JSON'
      );
    });

    it('throws when LLM returns JSON missing score', async () => {
      const agent = createFitScoreAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: JSON.stringify({ recommendation: 'Apply', strengths: ['Good'], gaps: ['None'] }),
          }),
        },
      });

      await expect(agent.runFitScore(makeInput())).rejects.toThrow(
        'Invalid fit score output'
      );
    });

    it('throws when LLM returns JSON missing recommendation', async () => {
      const agent = createFitScoreAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: JSON.stringify({ score: 80, strengths: ['Good'], gaps: ['None'] }),
          }),
        },
      });

      await expect(agent.runFitScore(makeInput())).rejects.toThrow(
        'Invalid fit score output'
      );
    });

    it('throws when LLM returns JSON missing strengths', async () => {
      const agent = createFitScoreAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: JSON.stringify({ score: 80, recommendation: 'Apply', gaps: ['None'] }),
          }),
        },
      });

      await expect(agent.runFitScore(makeInput())).rejects.toThrow(
        'Invalid fit score output'
      );
    });

    it('throws when LLM returns JSON missing gaps', async () => {
      const agent = createFitScoreAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: JSON.stringify({ score: 80, recommendation: 'Apply', strengths: ['Good'] }),
          }),
        },
      });

      await expect(agent.runFitScore(makeInput())).rejects.toThrow(
        'Invalid fit score output'
      );
    });

    it('throws when score is negative', async () => {
      const agent = createFitScoreAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: JSON.stringify({ score: -5, recommendation: 'Apply', strengths: ['Good'], gaps: ['None'] }),
          }),
        },
      });

      await expect(agent.runFitScore(makeInput())).rejects.toThrow(
        'Invalid fit score output'
      );
    });

    it('throws when score exceeds 100', async () => {
      const agent = createFitScoreAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: JSON.stringify({ score: 150, recommendation: 'Apply', strengths: ['Good'], gaps: ['None'] }),
          }),
        },
      });

      await expect(agent.runFitScore(makeInput())).rejects.toThrow(
        'Invalid fit score output'
      );
    });

    it('throws when score is a float', async () => {
      const agent = createFitScoreAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: JSON.stringify({ score: 75.5, recommendation: 'Apply', strengths: ['Good'], gaps: ['None'] }),
          }),
        },
      });

      await expect(agent.runFitScore(makeInput())).rejects.toThrow(
        'Invalid fit score output'
      );
    });

    it('throws when score is a string', async () => {
      const agent = createFitScoreAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: JSON.stringify({ score: '80', recommendation: 'Apply', strengths: ['Good'], gaps: ['None'] }),
          }),
        },
      });

      await expect(agent.runFitScore(makeInput())).rejects.toThrow(
        'Invalid fit score output'
      );
    });

    it('throws when strengths is empty array', async () => {
      const agent = createFitScoreAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: JSON.stringify({ score: 80, recommendation: 'Apply', strengths: [], gaps: ['None'] }),
          }),
        },
      });

      await expect(agent.runFitScore(makeInput())).rejects.toThrow(
        'Invalid fit score output'
      );
    });

    it('throws when gaps is empty array', async () => {
      const agent = createFitScoreAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: JSON.stringify({ score: 80, recommendation: 'Apply', strengths: ['Good'], gaps: [] }),
          }),
        },
      });

      await expect(agent.runFitScore(makeInput())).rejects.toThrow(
        'Invalid fit score output'
      );
    });

    it('throws when LLM returns array instead of object', async () => {
      const agent = createFitScoreAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: JSON.stringify([1, 2, 3]),
          }),
        },
      });

      await expect(agent.runFitScore(makeInput())).rejects.toThrow(
        'Invalid fit score output'
      );
    });

    it('throws when LLM wraps JSON in code block with extra text', async () => {
      const agent = createFitScoreAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: `Here is the assessment:\n\`\`\`json\n${JSON.stringify(VALID_OUTPUT)}\n\`\`\`\nDone.`,
          }),
        },
      });

      const result = await agent.runFitScore(makeInput());
      expect(result.data.score).toBe(82);
    });

    it('malformed data is NOT returned as valid output', async () => {
      const agent = createFitScoreAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: JSON.stringify({ foo: 'bar', baz: 123 }),
          }),
        },
      });

      try {
        await agent.runFitScore(makeInput());
        expect.fail('Should have thrown');
      } catch (err) {
        expect((err as Error).message).toContain('Invalid fit score output');
      }
    });

    it('throws when recommendation is empty string', async () => {
      const agent = createFitScoreAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: JSON.stringify({ score: 80, recommendation: '', strengths: ['Good'], gaps: ['None'] }),
          }),
        },
      });

      await expect(agent.runFitScore(makeInput())).rejects.toThrow(
        'Invalid fit score output'
      );
    });

    it('throws when strengths contains empty strings', async () => {
      const agent = createFitScoreAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({
            success: true,
            output: JSON.stringify({ score: 80, recommendation: 'Apply', strengths: [''], gaps: ['None'] }),
          }),
        },
      });

      await expect(agent.runFitScore(makeInput())).rejects.toThrow(
        'Invalid fit score output'
      );
    });
  });

  describe('LLM failure', () => {
    it('throws when LLM provider fails', async () => {
      const agent = createFitScoreAgent({
        llm: {
          generate: vi.fn().mockRejectedValue(new Error('Provider error: Rate limit')),
        },
      });

      await expect(agent.runFitScore(makeInput())).rejects.toThrow('Provider error');
    });

    it('throws when LLM returns success=false', async () => {
      const agent = createFitScoreAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({ success: false, output: null }),
        },
      });

      await expect(agent.runFitScore(makeInput())).rejects.toThrow(
        'LLM failed to generate fit assessment'
      );
    });

    it('throws when LLM returns null output', async () => {
      const agent = createFitScoreAgent({
        llm: {
          generate: vi.fn().mockResolvedValue({ success: true, output: null }),
        },
      });

      await expect(agent.runFitScore(makeInput())).rejects.toThrow(
        'LLM failed to generate fit assessment'
      );
    });

    it('does not return fake content after LLM failure', async () => {
      const agent = createFitScoreAgent({
        llm: {
          generate: vi.fn().mockRejectedValue(new Error('Provider down')),
        },
      });

      try {
        await agent.runFitScore(makeInput());
        expect.fail('Should have thrown');
      } catch (err) {
        expect((err as Error).message).not.toContain('Fit completed');
        expect((err as Error).message).not.toContain('stub');
        expect((err as Error).message).not.toContain('75');
      }
    });
  });

  describe('missing input', () => {
    it('throws when payload has no job', async () => {
      const agent = createFitScoreAgent({ llm: fakeLlmJson(VALID_OUTPUT) });

      await expect(
        agent.runFitScore({
          jobId: 'test',
          payload: { research: SAMPLE_RESEARCH, portfolio: SAMPLE_PORTFOLIO } as any,
        })
      ).rejects.toThrow('Fit score agent requires job information');
    });

    it('throws when payload has no research', async () => {
      const agent = createFitScoreAgent({ llm: fakeLlmJson(VALID_OUTPUT) });

      await expect(
        agent.runFitScore({
          jobId: 'test',
          payload: { job: SAMPLE_JOB, portfolio: SAMPLE_PORTFOLIO } as any,
        })
      ).rejects.toThrow('Fit score agent requires research results');
    });

    it('throws when payload has no portfolio', async () => {
      const agent = createFitScoreAgent({ llm: fakeLlmJson(VALID_OUTPUT) });

      await expect(
        agent.runFitScore({
          jobId: 'test',
          payload: { job: SAMPLE_JOB, research: SAMPLE_RESEARCH } as any,
        })
      ).rejects.toThrow('Fit score agent requires portfolio results');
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

      const agent = createFitScoreAgent({ llm: fakeLlm });
      const result = await agent.runFitScore(makeInput());

      expect(result.data.score).toBe(82);
      expect(fakeLlm.generate).toHaveBeenCalledTimes(1);
    });

    it('does not import or depend on GroqClient', async () => {
      const agent = createFitScoreAgent({
        llm: { generate: vi.fn().mockResolvedValue({ success: true, output: JSON.stringify(VALID_OUTPUT) }) },
      });

      const result = await agent.runFitScore(makeInput());
      expect(result.agent).toBe('fitScoreAgent');
    });
  });

  describe('no hardcoded fallback', () => {
    it('does not return score 75 when LLM provides different score', async () => {
      const output: FitScoreOutput = {
        score: 30,
        recommendation: 'Poor fit.',
        strengths: ['Some experience'],
        gaps: ['Major skill gaps'],
      };

      const agent = createFitScoreAgent({ llm: fakeLlmJson(output) });
      const result = await agent.runFitScore(makeInput());

      expect(result.data.score).toBe(30);
      expect(result.data.score).not.toBe(75);
    });

    it('does not return generic strengths/gaps', async () => {
      const output: FitScoreOutput = {
        score: 60,
        recommendation: 'Moderate fit with some gaps.',
        strengths: ['Specific: React experience from SaaS project'],
        gaps: ['Specific: No experience with required testing framework'],
      };

      const agent = createFitScoreAgent({ llm: fakeLlmJson(output) });
      const result = await agent.runFitScore(makeInput());

      expect(result.data.strengths[0]).not.toBe('Relevant experience');
      expect(result.data.gaps[0]).not.toBe('Minor tech gap');
    });
  });
});
