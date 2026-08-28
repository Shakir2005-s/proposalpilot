import Groq from 'groq-sdk';
import type { LLMProvider, LLMResponse } from './types';

const DEFAULT_MODEL = 'llama-3.3-70b-versatile';
const DEFAULT_TIMEOUT_MS = 30_000;

export class GroqClient implements LLMProvider {
  private client: Groq;
  private model: string;

  constructor(apiKey: string, model?: string) {
    if (!apiKey) {
      throw new Error('GROQ_API_KEY is required to initialize GroqClient');
    }
    this.model = model || DEFAULT_MODEL;
    this.client = new Groq({
      apiKey,
      timeout: DEFAULT_TIMEOUT_MS,
      maxRetries: 0,
    });
  }

  async generate<T = unknown>(prompt: string): Promise<LLMResponse<T>> {
    try {
      const response = await this.client.chat.completions.create({
        model: this.model,
        messages: [{ role: 'user', content: prompt }],
      });

      const content = response.choices?.[0]?.message?.content;
      if (content == null) {
        throw new Error('Provider returned no generated content');
      }

      return { success: true, output: content as unknown as T };
    } catch (err) {
      if (err instanceof Error) {
        // Re-throw known provider/connection/timeout errors with controlled message
        throw new Error(`Provider error: ${err.message}`);
      }
      throw new Error('Provider error: Unknown error');
    }
  }
}

export function createGroqClientFromEnv(): GroqClient {
  const key = process.env.GROQ_API_KEY;
  if (!key) {
    throw new Error('GROQ_API_KEY environment variable is required');
  }
  const model = process.env.GROQ_MODEL || DEFAULT_MODEL;
  return new GroqClient(key, model);
}
