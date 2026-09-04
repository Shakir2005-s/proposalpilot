export function formatProviderDisplay(provider?: string | null) {
  return provider ? provider.charAt(0).toUpperCase() + provider.slice(1) : 'Provider';
}

function isLikelySafeMessage(msg: string) {
  if (!msg) return false;
  if (msg.length > 200) return false;
  const blacklist = ['Error', 'stack', 'ECONN', 'ETIMEDOUT', 'Timeout', '429', '401', '403', '500', '502', '503', 'fetch failed', 'model_not_found', 'invalid_model'];
  for (const b of blacklist) {
    if (msg.includes(b)) return false;
  }
  // avoid exposing JSON or long traces
  if (msg.trim().startsWith('{') || msg.trim().startsWith('[')) return false;
  if (msg.includes('\n')) return false;
  return true;
}

export function getProposalErrorMessage(proposal: {
  provider?: string | null;
  errorMessage?: string | null;
}): string {
  const provider = formatProviderDisplay(proposal.provider);
  const raw = proposal.errorMessage ?? '';

  if (raw && isLikelySafeMessage(raw)) {
    return raw;
  }

  const lowered = raw.toLowerCase();
  if (lowered.includes('429') || lowered.includes('rate')) {
    return `${provider} is temporarily busy. Please try again in a moment.`;
  }
  if (lowered.includes('401') || lowered.includes('unauthor') || lowered.includes('permission')) {
    return `${provider} is temporarily unavailable. Please try again later.`;
  }
  if (lowered.includes('timeout') || lowered.includes('econn') || lowered.includes('fetch failed')) {
    return `We couldn't reach ${provider}. Please try again later.`;
  }
  if (lowered.includes('model_not_found') || lowered.includes('invalid_model')) {
    return `${provider} is temporarily unavailable. Please try again later.`;
  }

  return `${provider} could not generate a proposal right now. Please try again later.`;
}
