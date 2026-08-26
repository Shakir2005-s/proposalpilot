export type RetryOptions = {
  retries?: number;
  delayMs?: number;
  factor?: number;
};

export async function retry<T>(fn: () => Promise<T>, opts?: RetryOptions): Promise<T> {
  const { retries = 3, delayMs = 200, factor = 2 } = opts ?? {};
  let attempt = 0;
  let lastError: unknown;
  while (attempt <= retries) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      attempt += 1;
      if (attempt > retries) break;
      const wait = Math.round(delayMs * Math.pow(factor, attempt - 1));
      await new Promise((res) => setTimeout(res, wait));
    }
  }
  throw lastError;
}
