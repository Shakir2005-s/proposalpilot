import { z } from 'zod';
import { createConsoleLogger } from '../llm/logger';
import type { AgentInput, AgentResult, LLMProvider } from '../llm/types';

export type WriterResearchInput = {
  summary: string;
  sources: unknown[];
};

export type WriterPortfolioInput = {
  matches: {
    portfolioProjectId: string;
    relevanceReason: string;
  }[];
};

export type WriterFitScoreInput = {
  score: number;
  recommendation: string;
  strengths: string[];
  gaps: string[];
};

export type WriterJobInput = {
  id: string;
  title: string;
  description: string;
  clientName: string;
};

export type WriterInput = {
  job: WriterJobInput;
  research: WriterResearchInput;
  portfolio: WriterPortfolioInput;
  fitScore: WriterFitScoreInput;
};

export type WriterOutput = {
  proposalText: string;
};

const WriterOutputSchema = z.object({
  proposalText: z.string().min(1),
}).strict();

const logger = createConsoleLogger('[Step 3]');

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

function parseAndValidateLLMOutput(raw: string): WriterOutput {
  let parsed: unknown;
  try {
    parsed = extractJsonFromLLMResponse(raw);
  } catch {
    throw new Error('Failed to parse LLM response as JSON');
  }

  const validation = WriterOutputSchema.safeParse(parsed);
  if (!validation.success) {
    const details = validation.error.errors
      .map((e) => `${e.path.join('.')}: ${e.message}`)
      .join('; ');
    throw new Error(`Invalid writer output: ${details}`);
  }

  return validation.data;
}

function buildWriterPrompt(
  job: WriterJobInput,
  research: WriterResearchInput,
  portfolio: WriterPortfolioInput,
  fitScore: WriterFitScoreInput,
): string {
  const jobBlock = [
    `Title: ${job.title}`,
    `Client: ${job.clientName}`,
    `Description: ${job.description}`,
  ].join('\n');

  const researchBlock = research.summary || 'No research summary available.';

  const portfolioBlock = portfolio.matches.length > 0
    ? portfolio.matches
        .map((m, i) => `[${i + 1}] Relevance: ${m.relevanceReason}`)
        .join('\n')
    : 'No specific portfolio matches identified.';

  const strengthsBlock = fitScore.strengths.length > 0
    ? fitScore.strengths.map((s) => `- ${s}`).join('\n')
    : 'None identified.';

  const gapsBlock = fitScore.gaps.length > 0
    ? fitScore.gaps.map((g) => `- ${g}`).join('\n')
    : 'None identified.';

  return `You are an expert freelance proposal writer. Write a personalized proposal for the following job opportunity.

JOB INFORMATION:
${jobBlock}

RESEARCH FINDINGS:
${researchBlock}

PORTFOLIO PROJECTS TO HIGHLIGHT:
${portfolioBlock}

FIT ASSESSMENT:
Score: ${fitScore.score}/100
Recommendation: ${fitScore.recommendation}
Strengths:
${strengthsBlock}
Gaps to Address:
${gapsBlock}

Write a concise, professional proposal that:
1. Opens with a brief, engaging introduction referencing the specific job or client
2. Highlights the most relevant portfolio projects and why they matter for this job
3. Addresses strengths directly and frames gaps proactively
4. Uses the research findings to demonstrate understanding of the client's needs
5. Closes with a clear call to action
6. Keeps a professional but personable tone — avoid generic templated language

RULES:
- The proposal should be 3-5 paragraphs long
- Tailor every section to this specific job — do NOT use generic filler
- Reference specific portfolio projects or skills where relevant
- Keep the tone confident but not arrogant
- Respond ONLY with the JSON object, no additional text

You MUST respond with a valid JSON object in exactly this format:
{
  "proposalText": "<the full proposal text>"
}`;
}

export function createWriterAgent({ llm }: { llm: LLMProvider }) {
  async function runWriter(
    input: AgentInput<WriterInput>
  ): Promise<AgentResult<WriterOutput>> {
    const job = input.payload?.job;
    const research = input.payload?.research;
    const portfolio = input.payload?.portfolio;
    const fitScore = input.payload?.fitScore;

    if (!job) {
      throw new Error('Writer agent requires job information');
    }
    if (!research) {
      throw new Error('Writer agent requires research results');
    }
    if (!portfolio) {
      throw new Error('Writer agent requires portfolio results');
    }
    if (!fitScore) {
      throw new Error('Writer agent requires fit score results');
    }

    logger.info('[Agent:writerAgent] started', { jobId: input.jobId });

    const prompt = buildWriterPrompt(job, research, portfolio, fitScore);
    const llmResponse = await llm.generate<string>(prompt);

    if (!llmResponse.success || !llmResponse.output) {
      throw new Error('LLM failed to generate proposal');
    }

    const output = parseAndValidateLLMOutput(llmResponse.output);

    logger.info('[Agent:writerAgent] completed', {
      jobId: input.jobId,
      length: output.proposalText.length,
    });

    return {
      agent: 'writerAgent',
      data: output,
    };
  }

  return { runWriter };
}
