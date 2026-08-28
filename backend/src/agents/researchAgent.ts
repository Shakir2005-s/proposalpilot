import { z } from 'zod';
import { createConsoleLogger } from '../llm/logger';
import type { AgentInput, AgentResult, LLMProvider } from '../llm/types';
import { webSearch, type WebSearchResult } from '../tools/webSearch';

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

const logger = createConsoleLogger('[Step 1]');

function buildSearchQueries(job: ResearchInput['job']): string[] {
  const queries: string[] = [];
  queries.push(`${job.title} ${job.clientName}`);
  queries.push(`${job.title} project requirements`);
  const descWords = job.description.split(/\s+/).filter((w) => w.length > 3).slice(0, 5);
  if (descWords.length > 0) {
    queries.push(descWords.join(' '));
  }
  return queries.slice(0, 3);
}

function formatSearchResults(results: WebSearchResult[]): string {
  if (results.length === 0) {
    return 'No search results found.';
  }
  return results
    .map((r, i) => `[${i + 1}] ${r.title}\n    URL: ${r.url}\n    ${r.snippet}`)
    .join('\n\n');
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

function buildSynthesisPrompt(job: ResearchInput['job'], searchResults: WebSearchResult[]): string {
  const formattedResults = formatSearchResults(searchResults);

  return `You are a research assistant analyzing a job opportunity for a freelance proposal.

JOB INFORMATION:
Title: ${job.title}
Client: ${job.clientName}
Description: ${job.description}

WEB RESEARCH RESULTS:
${formattedResults}

Based on the job information and web research results above, provide a structured analysis.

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
- Base your analysis ONLY on the provided job information and search results
- Do NOT invent sources or facts not present in the search results
- Include the most relevant sources from the web research
- The summary should analyze the opportunity meaningfully for a freelance proposal
- If search results are limited, acknowledge this in your analysis rather than fabricating information
- Respond ONLY with the JSON object, no additional text`;
}

export type WebSearchFn = (query: string) => Promise<WebSearchResult[]>;

export function createResearchAgent({
  llm,
  searchFn,
}: {
  llm: LLMProvider;
  searchFn?: WebSearchFn;
}) {
  const search = searchFn ?? webSearch;

  async function runResearch(input: AgentInput<ResearchInput>): Promise<AgentResult<ResearchOutput>> {
    const job = input.payload?.job;
    if (!job) {
      throw new Error('Research agent requires job information');
    }

    logger.info('[Agent:researchAgent] started', { jobId: input.jobId });

    const queries = buildSearchQueries(job);
    logger.info('[Agent:researchAgent] generated queries', { count: queries.length });

    const allResults: WebSearchResult[] = [];
    for (const query of queries) {
      try {
        const results = await search(query);
        allResults.push(...results);
      } catch (err) {
        logger.error('[Agent:researchAgent] search failed', { query, error: String(err) });
        throw new Error(`Web search failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    logger.info('[Agent:researchAgent] search complete', { resultCount: allResults.length });

    const prompt = buildSynthesisPrompt(job, allResults);
    const llmResponse = await llm.generate<string>(prompt);

    if (!llmResponse.success || !llmResponse.output) {
      throw new Error('LLM failed to generate research synthesis');
    }

    let parsed: unknown;
    try {
      parsed = extractJsonFromLLMResponse(llmResponse.output);
    } catch (err) {
      throw new Error(`Failed to parse LLM response: ${err instanceof Error ? err.message : String(err)}`);
    }

    const validation = ResearchOutputSchema.safeParse(parsed);
    if (!validation.success) {
      const details = validation.error.errors.map((e) => `${e.path.join('.')}: ${e.message}`).join('; ');
      throw new Error(`Invalid research output: ${details}`);
    }

    logger.info('[Agent:researchAgent] completed', { jobId: input.jobId });

    return {
      agent: 'researchAgent',
      data: validation.data,
    };
  }

  return { runResearch };
}
