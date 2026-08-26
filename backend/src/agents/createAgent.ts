import type { AgentInput, AgentResult, Logger, ToolResult } from '../llm/types';
import type { GroqClient } from '../llm/GroqClient';

export type ToolFunction<Input = unknown, Output = unknown> = (
  input: Input
) => Promise<ToolResult<Output>>;

export type AgentOptions<I = unknown> = {
  name: string;
  systemPrompt: string;
  tools?: Record<string, ToolFunction<unknown, unknown>>;
  llm?: GroqClient;
  logger: Logger;
};

/**
 * createAgent returns a simple agent runner. The runner returns a predictable
 * structure: `{ tools: Record<string, unknown>, llm: unknown }` as the agent
 * output. Agents should map that structure to their domain-specific output.
 * This avoids leaking `any` across the codebase and keeps the factory small.
 */
export function createAgent<I = unknown>(opts: AgentOptions<I>) {
  const { name, tools = {}, llm, logger } = opts;

  async function run(input: AgentInput<I>): Promise<AgentResult<{ tools: Record<string, unknown>; llm: unknown }>> {
    logger.info(`[Agent:${name}] started`, { jobId: input.jobId });

    const toolNames = Object.keys(tools);
    const toolResults: Record<string, unknown> = {};
    for (const t of toolNames) {
      try {
        const res = await tools[t](input.payload as unknown);
        if (res.ok) toolResults[t] = res.data;
        else toolResults[t] = { error: res.error };
      } catch (err) {
        toolResults[t] = { error: String(err) };
      }
    }

    let llmOutput: unknown = null;
    if (llm) {
      const prompt = opts.systemPrompt + '\n[INPUT]';
      const r = await llm.generate(prompt);
      llmOutput = r.output;
    }

    const data = { tools: toolResults, llm: llmOutput };

    logger.info(`[Agent:${name}] completed`, { jobId: input.jobId });
    return { agent: name, data };
  }

  return { name, run };
}
