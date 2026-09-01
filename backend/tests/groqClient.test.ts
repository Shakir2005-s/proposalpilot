import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockCreate = vi.fn();

vi.mock('groq-sdk', () => {
  return {
    default: class MockGroq {
      constructor(_opts?: any) {}
      chat = {
        completions: {
          create: mockCreate,
        },
      };
    },
  };
});

import { GroqClient, createGroqClientFromEnv } from '../src/llm/GroqClient';

beforeEach(() => {
  vi.resetAllMocks();
  delete process.env.GROQ_API_KEY;
  delete process.env.GROQ_MODEL;
});

function mockSuccessResponse(content: string) {
  return {
    id: 'cmpl-test',
    object: 'chat.completion' as const,
    created: 1234567890,
    model: 'llama-3.3-70b-versatile',
    choices: [
      {
        index: 0,
        message: { role: 'assistant' as const, content },
        finish_reason: 'stop' as const,
      },
    ],
  };
}

function statusError(status: number, message: string) {
  const err = new Error(message);
  (err as Error & { status?: number }).status = status;
  return err;
}

describe('GroqClient', () => {
  describe('successful response', () => {
    it('returns generated text from Groq', async () => {
      mockCreate.mockResolvedValueOnce(mockSuccessResponse('Hello from Groq'));

      const client = new GroqClient('test-key');
      const result = await client.generate<string>('Say hello');

      expect(result.success).toBe(true);
      expect(result.output).toBe('Hello from Groq');
      expect(mockCreate).toHaveBeenCalledTimes(1);
      expect(mockCreate).toHaveBeenCalledWith({
        model: 'llama-3.3-70b-versatile',
        messages: [{ role: 'user', content: 'Say hello' }],
      });
    });

    it('uses configured model', async () => {
      mockCreate.mockResolvedValueOnce(mockSuccessResponse('response'));

      const client = new GroqClient('test-key', 'mixtral-8x7b-32768');
      await client.generate('prompt');

      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({ model: 'mixtral-8x7b-32768' }),
      );
    });
  });

  describe('missing API key', () => {
    it('throws on construction with empty key', () => {
      expect(() => new GroqClient('')).toThrow('GROQ_API_KEY is required');
    });

    it('throws on construction with undefined key', () => {
      expect(() => new GroqClient(undefined as any)).toThrow('GROQ_API_KEY is required');
    });

    it('createGroqClientFromEnv throws when GROQ_API_KEY not set', () => {
      expect(() => createGroqClientFromEnv()).toThrow('GROQ_API_KEY environment variable is required');
    });

    it('createGroqClientFromEnv uses GROQ_MODEL env var', () => {
      process.env.GROQ_API_KEY = 'key';
      process.env.GROQ_MODEL = 'custom-model';
      const client = createGroqClientFromEnv();

      mockCreate.mockResolvedValueOnce(mockSuccessResponse('ok'));
      client.generate('test');

      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({ model: 'custom-model' }),
      );
    });

    it('createGroqClientFromEnv uses default model when GROQ_MODEL not set', () => {
      process.env.GROQ_API_KEY = 'key';
      const client = createGroqClientFromEnv();

      mockCreate.mockResolvedValueOnce(mockSuccessResponse('ok'));
      client.generate('test');

      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({ model: 'llama-3.3-70b-versatile' }),
      );
    });
  });

  describe('API failure', () => {
    it('wraps Groq API errors in controlled message', async () => {
      mockCreate.mockRejectedValueOnce(new Error('Rate limit exceeded'));

      const client = new GroqClient('test-key');

      await expect(client.generate('prompt')).rejects.toThrow('Provider error: Rate limit exceeded');
    });

    it('does not return fake content after API failure', async () => {
      mockCreate.mockRejectedValueOnce(new Error('Service unavailable'));

      const client = new GroqClient('test-key');

      try {
        await client.generate('prompt');
        expect.fail('Should have thrown');
      } catch (err) {
        expect((err as Error).message).toContain('Provider error');
        expect((err as Error).message).not.toContain('Stub');
        expect((err as Error).message).not.toContain('deterministic');
      }
    });
  });

  describe('network/timeout failure', () => {
    it('retries transient connection errors then wraps the final failure', async () => {
      const connError = new Error('fetch failed');
      connError.cause = new Error('ECONNREFUSED');
      // Persistent rejection so every retry attempt fails consistently.
      mockCreate.mockRejectedValue(connError);

      const client = new GroqClient('test-key', undefined, { retryDelayMs: 0 });

      await expect(client.generate('prompt')).rejects.toThrow('Provider error: fetch failed');
      // 1 initial attempt + configured retries (2) = 3 calls
      expect(mockCreate).toHaveBeenCalledTimes(3);
    });

    it('retries timeout errors then wraps the final failure', async () => {
      mockCreate.mockRejectedValue(new Error('Request timed out after 30000ms'));

      const client = new GroqClient('test-key', undefined, { retryDelayMs: 0 });

      await expect(client.generate('prompt')).rejects.toThrow('Provider error: Request timed out');
      expect(mockCreate).toHaveBeenCalledTimes(3);
    });
  });

  describe('malformed response', () => {
    it('throws when response has no choices', async () => {
      mockCreate.mockResolvedValueOnce({ choices: [] });

      const client = new GroqClient('test-key');

      await expect(client.generate('prompt')).rejects.toThrow('Provider returned no generated content');
    });

    it('throws when response has null content', async () => {
      mockCreate.mockResolvedValueOnce({
        choices: [{ message: { content: null } }],
      });

      const client = new GroqClient('test-key');

      await expect(client.generate('prompt')).rejects.toThrow('Provider returned no generated content');
    });

    it('throws when response has undefined content', async () => {
      mockCreate.mockResolvedValueOnce({
        choices: [{ message: {} }],
      });

      const client = new GroqClient('test-key');

      await expect(client.generate('prompt')).rejects.toThrow('Provider returned no generated content');
    });
  });

  describe('security', () => {
    it('API key never appears in thrown errors', async () => {
      const secretKey = 'gsk_secret-key-abc123xyz';
      mockCreate.mockRejectedValueOnce(new Error('Authentication failed'));

      const client = new GroqClient(secretKey);

      try {
        await client.generate('prompt');
        expect.fail('Should have thrown');
      } catch (err) {
        expect((err as Error).message).not.toContain(secretKey);
        expect((err as Error).message).not.toContain('gsk_');
        expect((err as Error).message).not.toContain('key-abc');
      }
    });

    it('API key not included in request logging', async () => {
      const secretKey = 'gsk_secret-key-abc123xyz';
      mockCreate.mockResolvedValueOnce(mockSuccessResponse('ok'));

      const client = new GroqClient(secretKey);
      await client.generate('prompt');

      // The create call should not expose the key in arguments
      const callArgs = mockCreate.mock.calls[0][0];
      expect(JSON.stringify(callArgs)).not.toContain(secretKey);
    });
  });

  describe('non-Error exceptions', () => {
    it('wraps non-Error thrown values', async () => {
      mockCreate.mockRejectedValueOnce('string error');

      const client = new GroqClient('test-key');

      await expect(client.generate('prompt')).rejects.toThrow('Provider error: Unknown error');
    });

    it('wraps null thrown values', async () => {
      mockCreate.mockRejectedValueOnce(null);

      const client = new GroqClient('test-key');

      await expect(client.generate('prompt')).rejects.toThrow('Provider error: Unknown error');
    });
  });

  describe('retry behavior', () => {
    it('first attempt succeeds → no retry', async () => {
      mockCreate.mockResolvedValueOnce(mockSuccessResponse('ok'));

      const client = new GroqClient('test-key');
      const result = await client.generate('prompt');

      expect(result.output).toBe('ok');
      expect(mockCreate).toHaveBeenCalledTimes(1);
    });

    it('transient failure then success → retries and succeeds', async () => {
      mockCreate
        .mockRejectedValueOnce(statusError(503, 'Service Unavailable'))
        .mockRejectedValueOnce(statusError(429, 'Too Many Requests'))
        .mockResolvedValueOnce(mockSuccessResponse('recovered'));

      const client = new GroqClient('test-key', undefined, { retryDelayMs: 0 });
      const result = await client.generate('prompt');

      expect(result.output).toBe('recovered');
      expect(mockCreate).toHaveBeenCalledTimes(3);
    });

    it('multiple transient failures → eventually succeeds', async () => {
      mockCreate
        .mockRejectedValueOnce(statusError(500, 'boom'))
        .mockRejectedValueOnce(statusError(502, 'bad gateway'))
        .mockRejectedValueOnce(statusError(504, 'timeout'))
        .mockResolvedValueOnce(mockSuccessResponse('finally'));

      // 3 failures then success requires 4 attempts → retries: 3
      const client = new GroqClient('test-key', undefined, { retryDelayMs: 0, retries: 3 });
      const result = await client.generate('prompt');

      expect(result.output).toBe('finally');
      expect(mockCreate).toHaveBeenCalledTimes(4);
    });

    it('retry limit reached → final failure returned', async () => {
      mockCreate.mockRejectedValue(statusError(500, 'persistent 5xx'));

      const client = new GroqClient('test-key', undefined, { retryDelayMs: 0 });
      await expect(client.generate('prompt')).rejects.toThrow('Provider error: persistent 5xx');
      expect(mockCreate).toHaveBeenCalledTimes(3);
    });

    it('non-retryable error (bad request) → no retry', async () => {
      mockCreate.mockRejectedValueOnce(statusError(400, 'Bad Request'));

      const client = new GroqClient('test-key', undefined, { retryDelayMs: 0 });
      await expect(client.generate('prompt')).rejects.toThrow('Provider error: Bad Request');
      expect(mockCreate).toHaveBeenCalledTimes(1);
    });

    it('non-retryable auth error → no retry and secret not exposed', async () => {
      const secretKey = 'gsk_super-secret-value';
      mockCreate.mockRejectedValueOnce(statusError(401, 'Invalid API key'));

      const client = new GroqClient(secretKey, undefined, { retryDelayMs: 0 });
      let caught: unknown;
      try {
        await client.generate('prompt');
        expect.fail('Should have thrown');
      } catch (err) {
        caught = err;
      }
      expect((caught as Error).message).not.toContain(secretKey);
      expect(mockCreate).toHaveBeenCalledTimes(1);
    });

    it('does not retry when the provider returns no content', async () => {
      mockCreate.mockResolvedValueOnce({ choices: [] });

      const client = new GroqClient('test-key', undefined, { retryDelayMs: 0 });
      await expect(client.generate('prompt')).rejects.toThrow('Provider returned no generated content');
      expect(mockCreate).toHaveBeenCalledTimes(1);
    });
  });
});
