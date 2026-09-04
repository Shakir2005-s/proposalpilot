import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGenerateContent = vi.fn();

vi.mock('@google/genai', () => ({
  GoogleGenAI: class MockGoogleGenAI {
    constructor(_opts?: unknown) {}
    models = {
      generateContent: mockGenerateContent,
    };
  },
}));

import { GeminiClient, createGeminiClientFromEnv } from '../src/llm/GeminiClient';

describe('GeminiClient', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_MODEL;
  });

  it('returns generated text from Gemini', async () => {
    mockGenerateContent.mockResolvedValue({
      text: 'Hello from Gemini',
    });

    const client = new GeminiClient('test-key');
    const result = await client.generate('Say hello');

    expect(result.success).toBe(true);
    expect(result.output).toBe('Hello from Gemini');
    expect(mockGenerateContent).toHaveBeenCalledWith({
      model: 'gemini-2.5-flash',
      contents: 'Say hello',
    });
  });

  it('uses the configured Gemini model', async () => {
    mockGenerateContent.mockResolvedValue({ text: 'ok' });

    const client = new GeminiClient('test-key', 'gemini-2.5-pro');
    await client.generate('prompt');

    expect(mockGenerateContent).toHaveBeenCalledWith(
      expect.objectContaining({ model: 'gemini-2.5-pro' }),
    );
  });

  it('reads Gemini values from env', () => {
    process.env.GEMINI_API_KEY = 'env-key';
    process.env.GEMINI_MODEL = 'gemini-2.5-pro';

    const client = createGeminiClientFromEnv();
    expect(client.getProviderName()).toBe('gemini');
    expect(client.getModelName()).toBe('gemini-2.5-pro');
  });

  it('throws when the Gemini API key is missing', () => {
    expect(() => new GeminiClient('')).toThrow('GEMINI_API_KEY is required');
    expect(() => createGeminiClientFromEnv()).toThrow('GEMINI_API_KEY environment variable is required');
  });
});
