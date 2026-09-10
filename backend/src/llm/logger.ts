import type { Logger } from './types';

export function createConsoleLogger(prefix = '[ProposalPilot]'): Logger {
  return {
    info: (...args: unknown[]) => console.info(prefix, ...args),
    warn: (...args: unknown[]) => console.warn(prefix, ...args),
    error: (...args: unknown[]) => console.error(prefix, ...args),
  };
}

export const logger = createConsoleLogger();
