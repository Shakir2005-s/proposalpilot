import { GoogleGenAI } from '@google/genai';
import type { LLMProvider, LLMResponse } from './types';
import { retry } from './retry';

const DEFAULT_MODEL = 'gemini-3.6-flash';
const DEFAULT_TIMEOUT_MS = 30_000;
const DEFAULT_RETRIES = 2;
const DEFAULT_RETRY_DELAY_MS = 200;
const DEFAULT_RETRY_BACKOFF_FACTOR = 2;

const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);
const RETRYABLE_MESSAGE_PATTERNS = [
  /timed?\s*out/i,
  /timeout/i,
  /fetch failed/i,
  /ECONNREFUSED/i,
  /ECONNRESET/i,
  /ETIMEDOUT/i,
  /network/i,
  /temporarily unavailable/i,
  /overloaded/i,
  /rate.?limited/i,
  /too many requests/i,
];

export function isRetryableProviderError(err: unknown): boolean {
  if (err && typeof err === 'object' && 'status' in err) {
    const status = (err as { status?: unknown }).status;
    if (typeof status === 'number' && RETRYABLE_STATUS.has(status)) {
      return true;
    }
  }

  if (err instanceof Error) {
    const message = err.message || '';
    for (const pattern of RETRYABLE_MESSAGE_PATTERNS) {
      if (pattern.test(message)) {
        return true;
      }
    }
  }

  return false;
}

export type GeminiClientOptions = {
  retries?: number;
  retryDelayMs?: number;
  retryBackoffFactor?: number;
};

export class GeminiClient implements LLMProvider {
  private client: GoogleGenAI;
  private model: string;
  private retries: number;
  private retryDelayMs: number;
  private retryBackoffFactor: number;

  getProviderName(): string {
    return 'gemini';
  }

  getModelName(): string {
    return this.model;
  }

  constructor(apiKey: string, model?: string, opts?: GeminiClientOptions) {
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is required to initialize GeminiClient');
    }

    this.model = model || DEFAULT_MODEL;
    this.retries = opts?.retries ?? DEFAULT_RETRIES;
    this.retryDelayMs = opts?.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS;
    this.retryBackoffFactor = opts?.retryBackoffFactor ?? DEFAULT_RETRY_BACKOFF_FACTOR;
    this.client = new GoogleGenAI({ apiKey, httpOptions: { timeout: DEFAULT_TIMEOUT_MS } });
  }

  async generate<T = unknown>(prompt: string): Promise<LLMResponse<T>> {
    try {
      const content = await retry(() => this.rawCall(prompt), {
        retries: this.retries,
        delayMs: this.retryDelayMs,
        factor: this.retryBackoffFactor,
        shouldRetry: isRetryableProviderError,
      });
      return { success: true, output: content as unknown as T };
    } catch (err) {
      if (err instanceof Error) {
        throw new Error(`Provider error: ${err.message}`);
      }
      throw new Error('Provider error: Unknown error');
    }
  }

  private async rawCall(prompt: string): Promise<string> {
    const response = await this.client.models.generateContent({
      model: this.model,
      contents: prompt,
    });

    const text = (response && typeof response === 'object' && 'text' in response)
      ? String((response as { text?: string }).text ?? '')
      : '';

    if (!text) {
      throw new Error('Provider returned no generated content');
    }

    return text;
  }
}

export function createGeminiClientFromEnv(): GeminiClient {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    throw new Error('GEMINI_API_KEY environment variable is required');
  }

  // Allow projects that still have older model names in env to continue
  // working by mapping known deprecated model names to supported ones.
  let model = process.env.GEMINI_MODEL || DEFAULT_MODEL;
  const deprecatedMap: Record<string, string> = {
    'gemini-2.5-flash': 'gemini-3.6-flash',
  };

  if (deprecatedMap[model]) {
    // Emit a visible warning so operators can update their .env, but keep
    // existing deployments working without forcing manual edits.
    // eslint-disable-next-line no-console
    console.warn(`[GeminiClient] mapped deprecated model "${model}" to "${deprecatedMap[model]}"`);
    model = deprecatedMap[model];
  }

  return new GeminiClient(key, model);
}
