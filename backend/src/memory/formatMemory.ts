import type { UserMemoryItem } from './types';

/**
 * Render a user's memory items as explicit LLM prompt context.
 *
 * Returns an empty string when there is no memory, so callers can treat "no
 * memory" as a safe, default case without special casing.
 */
export function formatMemoryForPrompt(items: UserMemoryItem[]): string {
  if (items.length === 0) {
    return '';
  }

  const lines = items.map((item) => `- ${item.key}: ${item.value}`);

  return [
    'USER PROPOSAL PREFERENCES:',
    ...lines,
    '',
    'Apply the user preferences above when they do not conflict with the job requirements or verified portfolio information. Do not let a preference override factual evidence from the job or portfolio.',
  ].join('\n');
}
