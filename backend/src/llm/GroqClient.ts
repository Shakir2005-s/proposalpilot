import type { LLMResponse } from './types';
import { retry } from './retry';

export class GroqClient {
  private apiKey: string;

  constructor(apiKey?: string) {
    if (!apiKey) {
      throw new Error('GROQ_API_KEY is required to initialize GroqClient');
    }
    this.apiKey = apiKey;
  }

  // This is a stubbed call to the real LLM provider. It validates API key
  // presence and returns a deterministic response. Replace with real SDK calls later.
  async generate<T = unknown>(prompt: string): Promise<LLMResponse<T>> {
    // Do not log the prompt or api key here.
    const work = async () => {
      const out = { text: `Stub response for prompt length ${prompt.length}` } as unknown as T;
      return { success: true, output: out } as LLMResponse<T>;
    };

    return retry(work, { retries: 1, delayMs: 100 });
  }
}

export function createGroqClientFromEnv(): GroqClient {
  const key = process.env.GROQ_API_KEY;
  return new GroqClient(key);
}
