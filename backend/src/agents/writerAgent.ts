import { createAgent } from './createAgent';
import { createGroqClientFromEnv } from '../llm/GroqClient';
import { createConsoleLogger } from '../llm/logger';
import type { AgentInput, AgentResult } from '../llm/types';

const logger = createConsoleLogger('[Step 3]');
const llm = createGroqClientFromEnv();

export type WriterInput = {
  research: unknown;
  portfolio: unknown;
  fitScore: unknown;
};

export type WriterOutput = {
  proposalText: string;
};

const agent = createAgent<WriterInput>({
  name: 'writerAgent',
  systemPrompt: 'Generate a short personalized proposal based on research, portfolio matches, and fit score.',
  llm,
  logger,
});

export async function runWriter(input: AgentInput<WriterInput>): Promise<AgentResult<WriterOutput>> {
  const result = await agent.run(input);
  const out: WriterOutput = { proposalText: 'Stubbed proposal: I am well-suited for this job.' };
  return { agent: result.agent, data: out };
}
