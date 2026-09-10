import { createAgent, ToolFunction } from './createAgent';
import { createGroqClientFromEnv } from '../llm/GroqClient';
import { createConsoleLogger } from '../llm/logger';
import type { AgentInput, AgentResult } from '../llm/types';

const webSearch: ToolFunction<{ query?: string }, { hits: string[] }> = async (input) => {
  const q = input?.query ?? 'default';
  return { ok: true, data: { hits: [`Stub result for web_search(${q})`] } };
};

const logger = createConsoleLogger('[Step 1]');
const llm = createGroqClientFromEnv();

export type ResearchOutput = {
  summary: string;
  sources: string[];
};

const agent = createAgent<unknown>({
  name: 'researchAgent',
  systemPrompt:
    'Analyze the job and identify requirements, technologies, and relevant client information for downstream processing.',
  tools: { web_search: webSearch },
  llm,
  logger,
});

export async function runResearch(input: AgentInput): Promise<AgentResult<ResearchOutput>> {
  const result = await agent.run(input);
  const tools = result.data.tools as Record<string, unknown>;
  const web = tools['web_search'] as { hits?: string[] } | undefined;
  const hits = web?.hits ?? ['no hits'];
  const out: ResearchOutput = { summary: `Research summary: ${hits[0]}`, sources: hits };
  return { agent: result.agent, data: out };
}
