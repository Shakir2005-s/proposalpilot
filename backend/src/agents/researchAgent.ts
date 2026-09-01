import { z } from 'zod';
import { createConsoleLogger } from '../llm/logger';
import type { AgentInput, AgentResult, LLMProvider } from '../llm/types';
import { webSearch, type WebSearchResult } from '../tools/webSearch';

// ── Output schemas (unchanged contract for downstream stages) ────────────────

const ResearchSourceSchema = z.object({
  title: z.string().min(1),
  url: z.string().url(),
  snippet: z.string().optional(),
}).strict();

const ResearchOutputSchema = z.object({
  summary: z.string().min(1),
  sources: z.array(ResearchSourceSchema),
}).strict();

export type ResearchSource = z.infer<typeof ResearchSourceSchema>;
export type ResearchOutput = z.infer<typeof ResearchOutputSchema>;

export type ResearchInput = {
  job: {
    id: string;
    title: string;
    description: string;
    clientName: string;
  };
};

// ── Config ───────────────────────────────────────────────────────────────────

const DEFAULT_MAX_ITERATIONS = 5;
const MAX_QUERY_LENGTH = 300;

// ── Agent action schemas (LLM decides the next move) ─────────────────────────

const SearchWebActionSchema = z.object({
  action: z.literal('SEARCH_WEB'),
  query: z.string().min(1).max(MAX_QUERY_LENGTH).trim().min(1),
  reason: z.string().min(1),
}).strict();

const FinishActionSchema = z.object({
  action: z.literal('FINISH'),
  reason: z.string().min(1),
}).strict();

const ResearchActionSchema = z.discriminatedUnion('action', [
  SearchWebActionSchema,
  FinishActionSchema,
]);

export type ResearchAction = z.infer<typeof ResearchActionSchema>;
export type SearchWebAction = z.infer<typeof SearchWebActionSchema>;
export type FinishAction = z.infer<typeof FinishActionSchema>;

// ── Helpers ──────────────────────────────────────────────────────────────────

const logger = createConsoleLogger('[Step 1]');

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

function formatSearchResults(results: WebSearchResult[]): string {
  if (results.length === 0) {
    return 'No search results found.';
  }
  return results
    .map((r, i) => `[${i + 1}] ${r.title}\n    URL: ${r.url}\n    ${r.snippet}`)
    .join('\n\n');
}

function buildDecisionPrompt(
  job: ResearchInput['job'],
  observations: string[],
  iteration: number,
  maxIterations: number,
): string {
  const observationBlock =
    observations.length > 0
      ? observations.map((obs, i) => `--- Observation ${i + 1} ---\n${obs}`).join('\n\n')
      : 'No observations gathered yet.';

  return `You are a research agent analyzing a job opportunity for a freelance proposal.

JOB INFORMATION:
Title: ${job.title}
Client: ${job.clientName}
Description: ${job.description}

GATHERED OBSERVATIONS:
${observationBlock}

You are on iteration ${iteration} of a maximum of ${maxIterations}.

Decide your next action. You have two options:

1. SEARCH_WEB — if you need more information. You must provide a search query.
2. FINISH — if you have enough information to produce a comprehensive research summary.

Choose FINISH when:
- You have gathered sufficient information about the job opportunity
- You have enough context to write a meaningful research summary
- Additional searches are unlikely to yield new useful information

Choose SEARCH_WEB when:
- You need more specific information about the client, industry, or requirements
- The current observations are insufficient for a comprehensive analysis
- You have a specific, focused query that would add new information

You MUST respond with a valid JSON object in exactly one of these formats:

For searching:
{"action": "SEARCH_WEB", "query": "your specific search query here", "reason": "why this information is needed"}

For finishing:
{"action": "FINISH", "reason": "why you have enough information"}

RULES:
- The query must be specific and focused (not generic)
- Do NOT repeat search queries you have already seen in observations
- You MUST choose FINISH if you have reached the maximum iterations
- Respond ONLY with the JSON object, no additional text`;
}

function buildSynthesisPrompt(
  job: ResearchInput['job'],
  observations: string[],
): string {
  const observationBlock =
    observations.length > 0
      ? observations.map((obs, i) => `--- Observation ${i + 1} ---\n${obs}`).join('\n\n')
      : 'No search results available.';

  return `You are a research assistant analyzing a job opportunity for a freelance proposal.

JOB INFORMATION:
Title: ${job.title}
Client: ${job.clientName}
Description: ${job.description}

RESEARCH OBSERVATIONS:
${observationBlock}

Based on the job information and research observations above, provide a structured analysis.

You MUST respond with a valid JSON object in exactly this format:
{
  "summary": "A comprehensive 2-4 paragraph analysis of the opportunity, including key requirements, market context, and relevant insights from the research.",
  "sources": [
    {
      "title": "Source Title",
      "url": "https://example.com",
      "snippet": "Brief relevant excerpt from the source"
    }
  ]
}

RULES:
- Base your analysis ONLY on the provided job information and observations
- Do NOT invent sources or facts not present in the observations
- Include the most relevant sources from the research observations
- The summary should analyze the opportunity meaningfully for a freelance proposal
- If observations are limited, acknowledge this in your analysis rather than fabricating information
- Respond ONLY with the JSON object, no additional text`;
}

// ── Public types ─────────────────────────────────────────────────────────────

export type WebSearchFn = (query: string) => Promise<WebSearchResult[]>;

export type ResearchAgentConfig = {
  llm: LLMProvider;
  searchFn?: WebSearchFn;
  maxIterations?: number;
};

// ── Agent factory ────────────────────────────────────────────────────────────

export function createResearchAgent({
  llm,
  searchFn,
  maxIterations = DEFAULT_MAX_ITERATIONS,
}: ResearchAgentConfig) {
  const search = searchFn ?? webSearch;

  async function runResearch(
    input: AgentInput<ResearchInput>,
  ): Promise<AgentResult<ResearchOutput>> {
    const job = input.payload?.job;
    if (!job) {
      throw new Error('Research agent requires job information');
    }

    logger.info('[Agent:researchAgent] started', { jobId: input.jobId, maxIterations });

    const observations: string[] = [];
    let iteration = 0;

    // ── Agent loop: Observe → Reason → Decide → Act ───────────────────────
    while (iteration < maxIterations) {
      iteration++;

      // 1. Ask the LLM what to do next
      const decisionPrompt = buildDecisionPrompt(job, observations, iteration, maxIterations);
      const decisionResponse = await llm.generate<string>(decisionPrompt);

      if (!decisionResponse.success || !decisionResponse.output) {
        throw new Error('LLM failed to generate research decision');
      }

      // 2. Parse and validate the decision
      let parsed: unknown;
      try {
        parsed = extractJsonFromLLMResponse(decisionResponse.output);
      } catch {
        throw new Error('Failed to parse LLM decision as JSON');
      }

      const validation = ResearchActionSchema.safeParse(parsed);
      if (!validation.success) {
        const details = validation.error.errors
          .map((e) => `${e.path.join('.')}: ${e.message}`)
          .join('; ');
        throw new Error(`Invalid research decision: ${details}`);
      }

      const action = validation.data;

      // 3. Act on the decision
      if (action.action === 'FINISH') {
        logger.info('[Agent:researchAgent] LLM chose FINISH', {
          reason: action.reason,
          iteration,
        });
        break;
      }

      // SEARCH_WEB
      // The query is already validated by the Zod schema (non-empty, bounded length).
      const query = action.query.trim();

      logger.info('[Agent:researchAgent] executing search', {
        query,
        reason: action.reason,
        iteration,
      });

      // 4. Execute the search
      let results: WebSearchResult[];
      try {
        results = await search(query);
      } catch (err) {
        const errorMsg = `Web search failed for query "${query}": ${err instanceof Error ? err.message : String(err)}`;
        logger.error('[Agent:researchAgent] search failed', { query, error: errorMsg });
        // Record the failure as an observation so the LLM can factor it in
        observations.push(`Search failed for "${query}": ${errorMsg}`);
        continue;
      }

      // 5. Record the observation
      const formatted = formatSearchResults(results);
      const observation = `Search query: "${query}"\nResults:\n${formatted}`;
      observations.push(observation);

      logger.info('[Agent:researchAgent] search complete', {
        query,
        resultCount: results.length,
        iteration,
      });
    }

    // Handle max iterations exceeded
    if (iteration >= maxIterations && observations.length === 0) {
      throw new Error(
        `Research agent exceeded maximum iterations (${maxIterations}) without gathering any observations`,
      );
    }

    if (iteration >= maxIterations) {
      logger.info('[Agent:researchAgent] max iterations reached, synthesizing with available observations', {
        maxIterations,
        observationCount: observations.length,
      });
    }

    // ── Synthesize final output ──────────────────────────────────────────
    logger.info('[Agent:researchAgent] synthesizing final output', {
      observationCount: observations.length,
    });

    const synthesisPrompt = buildSynthesisPrompt(job, observations);
    const llmResponse = await llm.generate<string>(synthesisPrompt);

    if (!llmResponse.success || !llmResponse.output) {
      throw new Error('LLM failed to generate research synthesis');
    }

    let synthesized: unknown;
    try {
      synthesized = extractJsonFromLLMResponse(llmResponse.output);
    } catch (err) {
      throw new Error(`Failed to parse LLM synthesis: ${err instanceof Error ? err.message : String(err)}`);
    }

    const outputValidation = ResearchOutputSchema.safeParse(synthesized);
    if (!outputValidation.success) {
      const details = outputValidation.error.errors
        .map((e) => `${e.path.join('.')}: ${e.message}`)
        .join('; ');
      throw new Error(`Invalid research output: ${details}`);
    }

    logger.info('[Agent:researchAgent] completed', {
      jobId: input.jobId,
      totalIterations: iteration,
      sourceCount: outputValidation.data.sources.length,
    });

    return {
      agent: 'researchAgent',
      data: outputValidation.data,
    };
  }

  return { runResearch };
}
