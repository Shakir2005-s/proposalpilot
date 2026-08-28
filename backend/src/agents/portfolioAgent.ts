import { z } from 'zod';
import { createConsoleLogger } from '../llm/logger';
import type { AgentInput, AgentResult, LLMProvider } from '../llm/types';

export type PortfolioProjectInput = {
  id: string;
  title: string;
  description: string;
  url: string;
};

export type SkillInput = {
  id: string;
  name: string;
};

export type PortfolioInput = {
  job: {
    id: string;
    title: string;
    description: string;
    clientName: string;
  };
  portfolioProjects: PortfolioProjectInput[];
  skills?: SkillInput[];
};

export type PortfolioMatch = {
  portfolioProjectId: string;
  relevanceReason: string;
};

export type PortfolioOutput = {
  matches: PortfolioMatch[];
};

export type PortfolioSearchContext = {
  job: PortfolioInput['job'];
  portfolioProjects: PortfolioProjectInput[];
  skills?: SkillInput[];
};

export type PortfolioSearchFn = (
  context: PortfolioSearchContext
) => Promise<{ ok: true; data: PortfolioOutput } | { ok: false; error: string }>;

const PortfolioMatchSchema = z.object({
  portfolioProjectId: z.string().min(1),
  relevanceReason: z.string().min(1),
}).strict();

const PortfolioOutputSchema = z.object({
  matches: z.array(PortfolioMatchSchema),
}).strict();

const logger = createConsoleLogger('[Step 1]');

function defaultPortfolioSearch(context: PortfolioSearchContext) {
  return {
    ok: true as const,
    data: {
      matches: context.portfolioProjects.map((project) => ({
        portfolioProjectId: project.id,
        relevanceReason: '',
      })),
    },
  };
}

function buildReasoningPrompt(
  job: PortfolioInput['job'],
  candidates: PortfolioProjectInput[],
  skills?: SkillInput[]
): string {
  const jobBlock = [
    `Title: ${job.title}`,
    `Client: ${job.clientName}`,
    `Description: ${job.description}`,
  ].join('\n');

  const candidateBlock = candidates.length > 0
    ? candidates.map((p, i) => {
        const parts = [
          `[${i + 1}] ID: ${p.id}`,
          `    Title: ${p.title}`,
          `    Description: ${p.description}`,
          `    URL: ${p.url}`,
        ];
        return parts.join('\n');
      }).join('\n\n')
    : 'No portfolio projects available.';

  const skillBlock = skills && skills.length > 0
    ? skills.map((s) => s.name).join(', ')
    : 'No specific skills provided.';

  return `You are a portfolio analyst evaluating which projects from a freelancer's portfolio are most relevant to a specific job opportunity.

JOB INFORMATION:
${jobBlock}

CANDIDATE PORTFOLIO PROJECTS:
${candidateBlock}

FREELANCER SKILLS:
${skillBlock}

Analyze each candidate project for relevance to the job. Consider:
- Project relevance to the job requirements
- Overlap with required skills and technologies
- Domain similarity between the project and the job
- Demonstrated capabilities that match what the job needs
- Evidence from project descriptions and results

For each relevant project, provide the exact project ID and a concise explanation of why it is relevant.

You MUST respond with a valid JSON object in exactly this format:
{
  "matches": [
    {
      "portfolioProjectId": "exact-project-id",
      "relevanceReason": "Concise explanation of why this project is relevant to the job"
    }
  ]
}

RULES:
- Use the exact project IDs provided above - do not invent or modify IDs
- Only include projects that are genuinely relevant to the job
- Do NOT fabricate project information beyond what is provided
- It is acceptable to return zero matches if no project is relevant
- Each match must have a meaningful, specific relevance reason
- Do NOT include generic reasons like "Relevant to job"
- Respond ONLY with the JSON object, no additional text`;
}

function extractJsonFromLLMResponse(response: string): unknown {
  const codeBlockMatch = response.match(/```(?:json)?\s*\n?([\s\S]*?)\n?\s*```/);
  if (codeBlockMatch) {
    return JSON.parse(codeBlockMatch[1].trim());
  }

  const jsonMatch = response.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
  if (jsonMatch) {
    return JSON.parse(jsonMatch[0]);
  }

  throw new Error('LLM response does not contain valid JSON');
}

function parseAndValidateLLMOutput(raw: string): PortfolioOutput {
  let parsed: unknown;
  try {
    parsed = extractJsonFromLLMResponse(raw);
  } catch {
    throw new Error('Failed to parse LLM response as JSON');
  }

  const validation = PortfolioOutputSchema.safeParse(parsed);
  if (!validation.success) {
    const details = validation.error.errors
      .map((e) => `${e.path.join('.')}: ${e.message}`)
      .join('; ');
    throw new Error(`Invalid portfolio output: ${details}`);
  }

  return validation.data;
}

export function createPortfolioAgent({
  llm,
  searchFn,
}: {
  llm: LLMProvider;
  searchFn?: PortfolioSearchFn;
}) {
  const search = searchFn ?? defaultPortfolioSearch;

  async function runPortfolio(
    input: AgentInput<PortfolioInput>
  ): Promise<AgentResult<PortfolioOutput>> {
    const job = input.payload?.job;
    const portfolioProjects = input.payload?.portfolioProjects;
    const skills = input.payload?.skills;

    if (!job) {
      throw new Error('Portfolio agent requires job information');
    }
    if (!portfolioProjects) {
      throw new Error('Portfolio agent requires portfolio projects');
    }

    logger.info('[Agent:portfolioAgent] started', { jobId: input.jobId });

    const searchContext: PortfolioSearchContext = {
      job,
      portfolioProjects,
      skills,
    };

    const searchResult = await search(searchContext);
    if (!searchResult.ok) {
      throw new Error(`Portfolio search failed: ${searchResult.error}`);
    }

    const candidates = searchResult.data.matches.map((m) =>
      portfolioProjects.find((p) => p.id === m.portfolioProjectId)
    ).filter((p): p is PortfolioProjectInput => p !== undefined);

    logger.info('[Agent:portfolioAgent] search complete', {
      candidateCount: candidates.length,
    });

    if (candidates.length === 0) {
      logger.info('[Agent:portfolioAgent] no candidates, returning empty matches');
      return {
        agent: 'portfolioAgent',
        data: { matches: [] },
      };
    }

    const prompt = buildReasoningPrompt(job, candidates, skills);
    const llmResponse = await llm.generate<string>(prompt);

    if (!llmResponse.success || !llmResponse.output) {
      throw new Error('LLM failed to generate portfolio analysis');
    }

    const output = parseAndValidateLLMOutput(llmResponse.output);

    logger.info('[Agent:portfolioAgent] completed', {
      jobId: input.jobId,
      matchCount: output.matches.length,
    });

    return {
      agent: 'portfolioAgent',
      data: output,
    };
  }

  return { runPortfolio };
}
