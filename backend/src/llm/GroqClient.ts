import Groq from 'groq-sdk';
import type { LLMProvider, LLMResponse } from './types';
import { retry } from './retry';

const DEFAULT_MODEL = 'llama-3.3-70b-versatile';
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

/**
 * Classify whether an external-service error is transient and safe to retry.
 *
 * Retryable: HTTP 429 / 5xx statuses and temporary network/timeout conditions.
 * Non-retryable: everything else (auth/authorization, invalid requests,
 * validation failures, programming errors, etc.).
 */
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

export type GroqClientOptions = {
  retries?: number;
  retryDelayMs?: number;
  retryBackoffFactor?: number;
};

export class GroqClient implements LLMProvider {
  private client: Groq;
  private model: string;
  private retries: number;
  private retryDelayMs: number;
  private retryBackoffFactor: number;

  getProviderName(): string {
    return 'groq';
  }

  getModelName(): string {
    return this.model;
  }

  constructor(apiKey: string, model?: string, opts?: GroqClientOptions) {
    if (!apiKey) {
      throw new Error('GROQ_API_KEY is required to initialize GroqClient');
    }
    this.model = model || DEFAULT_MODEL;
    this.retries = opts?.retries ?? DEFAULT_RETRIES;
    this.retryDelayMs = opts?.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS;
    this.retryBackoffFactor = opts?.retryBackoffFactor ?? DEFAULT_RETRY_BACKOFF_FACTOR;
    this.client = new Groq({
      apiKey,
      timeout: DEFAULT_TIMEOUT_MS,
      maxRetries: 0,
    });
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
        // Re-throw known provider/connection/timeout errors with controlled message
        throw new Error(`Provider error: ${err.message}`);
      }
      throw new Error('Provider error: Unknown error');
    }
  }

  private async rawCall(prompt: string): Promise<string> {
    const response = await this.client.chat.completions.create({
      model: this.model,
      messages: [{ role: 'user', content: prompt }],
    });

    const content = response.choices?.[0]?.message?.content;
    if (content == null) {
      throw new Error('Provider returned no generated content');
    }

    return content;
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
