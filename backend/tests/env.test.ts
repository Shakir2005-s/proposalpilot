import { describe, it, expect, vi, beforeEach } from 'vitest';

// env.ts reads process.env at module load, so we must reset modules and set
// process.env before each dynamic import to get a fresh evaluation.
async function freshEnv(env: Record<string, string | undefined>) {
  const original = { ...process.env };
  for (const k of Object.keys(env)) {
    if (env[k] === undefined) delete process.env[k];
    else process.env[k] = env[k]!;
  }
  try {
    vi.resetModules();
    const mod = await import('../src/config/env');
    return { env: mod.default, restore: () => { process.env = original; } };
  } catch (err) {
    return { env: null, err, restore: () => { process.env = original; } };
  }
}

beforeEach(() => {
  // Start from a clean baseline for each test.
  delete process.env.DATABASE_URL;
  delete process.env.PORT;
  delete process.env.RATE_LIMIT_WINDOW_MS;
  delete process.env.RATE_LIMIT_MAX;
  delete process.env.JWT_SECRET;
  delete process.env.JWT_EXPIRES_IN;
  delete process.env.FRONTEND_URL;
  delete process.env.NODE_ENV;
  vi.resetModules();
});

describe('env', () => {
  it('applies defaults when only DATABASE_URL and JWT_SECRET are provided', async () => {
    const { env, restore } = await freshEnv({
      DATABASE_URL: 'postgresql://x',
      JWT_SECRET: 'test-secret',
    });
    expect(env).toMatchObject({
      PORT: 3000,
      DATABASE_URL: 'postgresql://x',
      RATE_LIMIT_WINDOW_MS: 60000,
      RATE_LIMIT_MAX: 10,
      JWT_SECRET: 'test-secret',
      JWT_EXPIRES_IN: '24h',
    });
    restore();
  });

  it('parses overrides from the environment', async () => {
    const { env, restore } = await freshEnv({
      DATABASE_URL: 'postgresql://y',
      PORT: '8080',
      RATE_LIMIT_WINDOW_MS: '1000',
      RATE_LIMIT_MAX: '5',
      JWT_SECRET: 'override-secret',
      JWT_EXPIRES_IN: '1h',
      FRONTEND_URL: 'http://localhost:3001',
    });
    expect(env).toMatchObject({
      PORT: 8080,
      DATABASE_URL: 'postgresql://y',
      RATE_LIMIT_WINDOW_MS: 1000,
      RATE_LIMIT_MAX: 5,
      JWT_SECRET: 'override-secret',
      JWT_EXPIRES_IN: '1h',
      FRONTEND_URL: 'http://localhost:3001',
    });
    restore();
  });

  it('throws when DATABASE_URL is missing', async () => {
    const { env, err, restore } = await freshEnv({ DATABASE_URL: undefined, JWT_SECRET: 'test' });
    expect(env).toBeNull();
    expect((err as Error).message).toContain('Missing required environment variable: DATABASE_URL');
    restore();
  });

  it('throws when JWT_SECRET is missing', async () => {
    const { env, err, restore } = await freshEnv({ DATABASE_URL: 'postgresql://x', JWT_SECRET: undefined });
    expect(env).toBeNull();
    expect((err as Error).message).toContain('Missing required environment variable: JWT_SECRET');
    restore();
  });
});
