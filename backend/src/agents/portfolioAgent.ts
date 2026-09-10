import { createAgent, ToolFunction } from './createAgent';
import { createGroqClientFromEnv } from '../llm/GroqClient';
import { createConsoleLogger } from '../llm/logger';
import type { AgentInput, AgentResult } from '../llm/types';

const portfolioSearch: ToolFunction<{ jobId?: string }, { projects: string[] }> = async (input) => {
  const id = input?.jobId ?? 'unknown';
  return { ok: true, data: { projects: [`Stub portfolio matches for ${id}`] } };
};

const logger = createConsoleLogger('[Step 1]');
const llm = createGroqClientFromEnv();

export type PortfolioOutput = {
  candidates: string[];
};

const agent = createAgent<unknown>({
  name: 'portfolioAgent',
  systemPrompt: 'Identify portfolio projects and experience that match the target job.',
  tools: { portfolio_search: portfolioSearch },
  llm,
  logger,
});

export async function runPortfolio(input: AgentInput): Promise<AgentResult<PortfolioOutput>> {
  const result = await agent.run(input);
  const tools = result.data.tools as Record<string, unknown>;
  const p = tools['portfolio_search'] as { projects?: string[] } | undefined;
  const projects = p?.projects ?? [];
  const out: PortfolioOutput = { candidates: projects };
  return { agent: result.agent, data: out };
}
