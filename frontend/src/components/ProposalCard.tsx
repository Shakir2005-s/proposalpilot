"use client";
import ProposalSection from './ProposalSection';
import { getProposalErrorMessage, formatProviderDisplay } from '@/lib/proposalErrors';

type Proposal = {
  id: string;
  provider?: string | null;
  model?: string | null;
  content?: string | null;
  status?: 'COMPLETED' | 'FAILED' | 'PENDING';
  errorMessage?: string | null;
  createdAt?: string;
};

function StatusBadge({ status }: { status?: string }) {
  if (!status) return null;
  if (status === 'COMPLETED') {
    return (
      <span className="text-xs px-2 py-1 rounded-full bg-green-50 text-green-800 border border-green-100">✓ Completed</span>
    );
  }
  if (status === 'FAILED') {
    return (
      <span className="text-xs px-2 py-1 rounded-full bg-red-50 text-red-800 border border-red-100">✕ Failed</span>
    );
  }
  return (
    <span className="text-xs px-2 py-1 rounded-full bg-gray-50 text-gray-800 border border-gray-100">⋯ Pending</span>
  );
}

export default function ProposalCard({ proposal }: { proposal: Proposal }) {
  const providerLabel = formatProviderDisplay(proposal.provider);
  const modelLabel = proposal.model ?? '';
  const status = proposal.status ?? (proposal.content ? 'COMPLETED' : proposal.content === null ? 'FAILED' : undefined);
  const userMessage = status === 'FAILED' ? getProposalErrorMessage(proposal) : undefined;

  return (
    <div className="bg-white border border-gray-200 rounded-lg shadow-sm">
      <div className="p-4 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold">{providerLabel}</h3>
          {modelLabel && (
            <div className="text-xs text-gray-600 mt-1">{modelLabel}</div>
          )}
        </div>
        <div className="ml-4 text-right">
          <StatusBadge status={status} />
        </div>
      </div>

      <div className="p-4 border-t border-gray-100">
        {status === 'FAILED' ? (
          <div className="text-sm text-red-700" role="status" aria-live="polite">
            {userMessage}
          </div>
        ) : status === 'PENDING' ? (
          <div className="text-sm text-gray-700">Generating proposal...</div>
        ) : (
          <ProposalSection content={proposal.content || ''} />
        )}
      </div>
    </div>
  );
}
