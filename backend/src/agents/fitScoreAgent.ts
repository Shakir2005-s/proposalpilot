import { createAgent } from './createAgent';
import { createGroqClientFromEnv } from '../llm/GroqClient';
import { createConsoleLogger } from '../llm/logger';
import type { AgentInput, AgentResult } from '../llm/types';

const logger = createConsoleLogger('[Step 2]');
const llm = createGroqClientFromEnv();

export type FitScoreInput = {
  research: unknown;
  portfolio: unknown;
};

export type FitScoreOutput = {
  score: number;
  strengths: string[];
  gaps: string[];
};

// TODO: Add Zod schema validation for the fit-score agent output.
// The validated output should contain a numeric score and structured strengths/gaps/reasoning fields.

const agent = createAgent<FitScoreInput>({
  name: 'fitScoreAgent',
  systemPrompt: 'Evaluate how well the freelancer matches the target job using research and portfolio outputs.',
  llm,
  logger,
});

export async function runFitScore(input: AgentInput<FitScoreInput>): Promise<AgentResult<FitScoreOutput>> {
  const result = await agent.run(input);
  const out: FitScoreOutput = { score: 75, strengths: ['Relevant experience'], gaps: ['Minor tech gap'] };
  return { agent: result.agent, data: out };
}
