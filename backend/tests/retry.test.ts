import { describe, it, expect, vi } from 'vitest';
import { retry } from '../src/llm/retry';

describe('retry helper', () => {
  it('first attempt succeeds → no retry', async () => {
    const fn = vi.fn().mockResolvedValueOnce('ok');

    const result = await retry(fn, { delayMs: 0 });

    expect(result).toBe('ok');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('first attempt fails transiently → retry succeeds', async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(new Error('temporary network failure'))
      .mockResolvedValueOnce('recovered');

    const result = await retry(fn, { retries: 2, delayMs: 0 });

    expect(result).toBe('recovered');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('multiple transient failures → eventually succeeds', async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(new Error('boom'))
      .mockRejectedValueOnce(new Error('boom'))
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce('finally');

    const result = await retry(fn, { retries: 3, delayMs: 0 });

    expect(result).toBe('finally');
    expect(fn).toHaveBeenCalledTimes(4);
  });

  it('retry limit reached → throws final failure', async () => {
    const fn = vi.fn().mockRejectedValue(new Error('persistent failure'));

    await expect(retry(fn, { retries: 2, delayMs: 0 })).rejects.toThrow(
      'persistent failure',
    );
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('applies exponential backoff between attempts', async () => {
    vi.useFakeTimers();
    try {
      const fn = vi
        .fn()
        .mockRejectedValueOnce(new Error('x'))
        .mockRejectedValueOnce(new Error('x'))
        .mockResolvedValueOnce('ok');

      const promise = retry(fn, { retries: 2, delayMs: 100, factor: 3 });
      // First attempt fails immediately, then backoff for 100ms.
      await vi.advanceTimersByTimeAsync(100);
      // Second attempt fails, then backoff for 300ms.
      await vi.advanceTimersByTimeAsync(300);
      const result = await promise;

      expect(result).toBe('ok');
      expect(fn).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it('shouldRetry=false aborts immediately without retrying', async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(new Error('permanent'))
      .mockResolvedValueOnce('should not reach');

    await expect(
      retry(fn, { retries: 3, delayMs: 0, shouldRetry: () => false }),
    ).rejects.toThrow('permanent');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('shouldRetry predicate controls which errors trigger retries', async () => {
    // Only `status: 500` should be retried; a 400 should abort immediately.
    const fn = vi
      .fn()
      .mockRejectedValueOnce({ status: 500, message: 'server error' })
      .mockRejectedValueOnce({ status: 400, message: 'bad request' })
      .mockResolvedValueOnce('should not reach');

    const shouldRetry = (err: unknown) =>
      typeof err === 'object' && err !== null && (err as { status?: number }).status === 500;

    await expect(
      retry(fn, { retries: 3, delayMs: 0, shouldRetry }),
    ).rejects.toThrow('bad request');
    expect(fn).toHaveBeenCalledTimes(2);
  });
});
