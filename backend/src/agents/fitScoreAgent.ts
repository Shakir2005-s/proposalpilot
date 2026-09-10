import { z } from 'zod';
import { createConsoleLogger } from '../llm/logger';
import type { AgentInput, AgentResult, LLMProvider } from '../llm/types';

export type FitScoreJobInput = {
  id: string;
  title: string;
  description: string;
  clientName: string;
};

export type FitScoreSkillInput = {
  id: string;
  name: string;
};

export type FitScoreResearchInput = {
  summary: string;
  sources: unknown[];
};

export type FitScorePortfolioInput = {
  matches: {
    portfolioProjectId: string;
    relevanceReason: string;
  }[];
};

export type FitScoreInput = {
  job: FitScoreJobInput;
  skills?: FitScoreSkillInput[];
  research: FitScoreResearchInput;
  portfolio: FitScorePortfolioInput;
};

export type FitScoreOutput = {
  score: number;
  recommendation: string;
  strengths: string[];
  gaps: string[];
};

const FitScoreOutputSchema = z.object({
  score: z.number().int().min(0).max(100),
  recommendation: z.string().min(1),
  strengths: z.array(z.string().min(1)).min(1),
  gaps: z.array(z.string().min(1)).min(1),
}).strict();

const logger = createConsoleLogger('[Step 2]');

function buildFitPrompt(
  job: FitScoreJobInput,
  skills: FitScoreSkillInput[] | undefined,
  research: FitScoreResearchInput,
  portfolio: FitScorePortfolioInput,
): string {
  const jobBlock = [
    `Title: ${job.title}`,
    `Client: ${job.clientName}`,
    `Description: ${job.description}`,
  ].join('\n');

  const skillBlock = skills && skills.length > 0
    ? skills.map((s) => s.name).join(', ')
    : 'No specific skills provided.';

  const researchBlock = research.summary || 'No research summary available.';

  const portfolioBlock = portfolio.matches.length > 0
    ? portfolio.matches
        .map((m, i) => `[${i + 1}] Project ID: ${m.portfolioProjectId}\n    Relevance: ${m.relevanceReason}`)
        .join('\n\n')
    : 'No portfolio matches identified.';

  return `You are a career fit analyst evaluating how well a freelancer matches a specific job opportunity.

JOB INFORMATION:
${jobBlock}

FREELANCER SKILLS:
${skillBlock}

RESEARCH FINDINGS:
${researchBlock}

PORTFOLIO MATCHES:
${portfolioBlock}

Based on all the information above, assess how well this freelancer fits the job.

Evaluate:
- Alignment between the freelancer's skills and the job requirements
- Evidence from relevant portfolio projects
- Strengths demonstrated by the freelancer's background and projects
- Important gaps or missing evidence
- Relevant findings from the research
- Overall fit for the role

You MUST respond with a valid JSON object in exactly this format:
{
  "score": <integer from 0 to 100>,
  "recommendation": "<1-2 sentence recommendation about whether to apply and how>",
  "strengths": ["<strength 1>", "<strength 2>", ...],
  "gaps": ["<gap 1>", "<gap 2>", ...]
}

RULES:
- score must be an integer between 0 and 100 (0 = no fit, 100 = perfect fit)
- recommendation must be a meaningful, specific recommendation
- strengths must be a non-empty array of specific strengths based on the provided context
- gaps must be a non-empty array of specific gaps or areas for improvement
- Do NOT invent skills, projects, or experience not present in the provided context
- Base your assessment ONLY on the information provided above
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

function parseAndValidateLLMOutput(raw: string): FitScoreOutput {
  let parsed: unknown;
  try {
    parsed = extractJsonFromLLMResponse(raw);
  } catch {
    throw new Error('Failed to parse LLM response as JSON');
  }

  const validation = FitScoreOutputSchema.safeParse(parsed);
  if (!validation.success) {
    const details = validation.error.errors
      .map((e) => `${e.path.join('.')}: ${e.message}`)
      .join('; ');
    throw new Error(`Invalid fit score output: ${details}`);
  }

  return validation.data;
}

export function createFitScoreAgent({ llm }: { llm: LLMProvider }) {
  async function runFitScore(
    input: AgentInput<FitScoreInput>
  ): Promise<AgentResult<FitScoreOutput>> {
    const job = input.payload?.job;
    const skills = input.payload?.skills;
    const research = input.payload?.research;
    const portfolio = input.payload?.portfolio;

    if (!job) {
      throw new Error('Fit score agent requires job information');
    }
    if (!research) {
      throw new Error('Fit score agent requires research results');
    }
    if (!portfolio) {
      throw new Error('Fit score agent requires portfolio results');
    }

    logger.info('[Agent:fitScoreAgent] started', { jobId: input.jobId });

    const prompt = buildFitPrompt(job, skills, research, portfolio);
    const llmResponse = await llm.generate<string>(prompt);

    if (!llmResponse.success || !llmResponse.output) {
      throw new Error('LLM failed to generate fit assessment');
    }

    const output = parseAndValidateLLMOutput(llmResponse.output);

    logger.info('[Agent:fitScoreAgent] completed', {
      jobId: input.jobId,
      score: output.score,
    });

    return {
      agent: 'fitScoreAgent',
      data: output,
    };
  }

  return { runFitScore };
}
