"use client";
import { useState, useCallback, useEffect } from 'react';
import Link from 'next/link';
import { getAnalysis } from '@/lib/api';
import type { Job, Analysis } from '@/lib/types';
import FitScoreCard from '@/components/FitScoreCard';
import ResearchSection from '@/components/ResearchSection';
import PortfolioMatchesSection from '@/components/PortfolioMatchesSection';
import ProposalCard from '@/components/ProposalCard';

type Props = {
  jobId: string;
  initialJob: Job | null;
  initialAnalysis: Analysis | null;
  initialError: string | null;
};

export default function ResultsContent({ jobId, initialJob, initialAnalysis, initialError }: Props) {
  const [job] = useState<Job | null>(initialJob);
  const [analysis, setAnalysis] = useState<Analysis | null>(initialAnalysis);
  const [error, setError] = useState<string | null>(initialError);

  const loadAnalysis = useCallback(async () => {
    try {
      // Fetch on the client so the auth cookie is attached to the request.
      // The server-rendered initialAnalysis is null for authenticated routes
      // (the SSR fetch has no cookie), so this is the authoritative source.
      const updatedAnalysis = await getAnalysis(jobId).catch(() => null);
      setAnalysis(updatedAnalysis);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load results');
    }
  }, [jobId]);

  useEffect(() => {
    if (analysis) return;
    let mounted = true;
    (async () => {
      const updatedAnalysis = await getAnalysis(jobId).catch(() => null);
      if (!mounted) return;
      setAnalysis(updatedAnalysis);
      setError(null);
    })();
    return () => { mounted = false; };
  }, [jobId, analysis]);

  const refresh = useCallback(() => loadAnalysis(), [loadAnalysis]);

  if (error && !analysis) {
    return (
      <main className="p-8">
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
          <p className="text-red-700 font-medium">Failed to load results</p>
          <p className="text-red-600 text-sm mt-1">{error}</p>
          <button onClick={refresh} className="mt-3 text-sm text-blue-600 underline hover:text-blue-800">
            Try again
          </button>
        </div>
        <Link href={`/jobs/${jobId}`} className="inline-block mt-4 text-sm text-gray-600 hover:text-gray-800">
          ← Back to job
        </Link>
      </main>
    );
  }

  if (!analysis) {
    return (
      <main className="p-8">
        <div className="p-6 border border-dashed border-gray-300 rounded-lg text-center">
          <p className="text-gray-600">No analysis found for this job yet.</p>
          <Link href={`/jobs/${jobId}`} className="inline-block mt-3 text-sm text-blue-600 hover:text-blue-800">
            Go to job →
          </Link>
        </div>
      </main>
    );
  }

  if (analysis.status === 'FAILED') {
    return (
      <main className="p-8">
        <Link href={`/jobs/${jobId}`} className="text-sm text-gray-600 hover:text-gray-800">
          ← Back to job
        </Link>
        <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-lg">
          <p className="text-red-700 font-medium">Analysis failed</p>
          <p className="text-red-600 text-sm mt-1">{analysis.errorMessage || 'The workflow did not complete successfully.'}</p>
          <Link href={`/jobs/${jobId}`} className="inline-block mt-3 text-sm text-blue-600 underline hover:text-blue-800">
            Try again
          </Link>
        </div>
      </main>
    );
  }

  if (analysis.status === 'RUNNING') {
    return (
      <main className="p-8">
        <Link href={`/jobs/${jobId}`} className="text-sm text-gray-600 hover:text-gray-800">
          ← Back to job
        </Link>
        <div className="mt-4 flex items-center gap-3 text-gray-500">
          <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          Analysis is still running. Please wait…
        </div>
      </main>
    );
  }

  return (
    <main className="p-8 space-y-8">
      <Link href={`/jobs/${jobId}`} className="text-sm text-gray-600 hover:text-gray-800">
        ← Back to job
      </Link>

      <header>
        <h1 className="text-2xl font-bold">Analysis Results</h1>
        <p className="text-gray-500 mt-1">
          {job?.title} — {job?.clientName}
        </p>
      </header>

      {analysis.fitAssessment && (
        <FitScoreCard assessment={analysis.fitAssessment} />
      )}

      {analysis.fitAssessment && (
        <section className="space-y-4">
          <h2 className="text-lg font-semibold">Fit Assessment</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="p-4 bg-green-50 border border-green-200 rounded-lg">
              <h3 className="text-sm font-medium text-green-800 mb-2">Strengths</h3>
              <ul className="space-y-1">
                {analysis.fitAssessment.strengths.map((s, i) => (
                  <li key={i} className="text-sm text-green-700">• {s}</li>
                ))}
              </ul>
            </div>
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg">
              <h3 className="text-sm font-medium text-amber-800 mb-2">Gaps</h3>
              <ul className="space-y-1">
                {analysis.fitAssessment.gaps.map((g, i) => (
                  <li key={i} className="text-sm text-amber-700">• {g}</li>
                ))}
              </ul>
            </div>
          </div>
          <p className="text-sm text-gray-600">{analysis.fitAssessment.recommendation}</p>
        </section>
      )}

      <PortfolioMatchesSection matches={analysis.analysisMatches} />

      {analysis.research && (
        <ResearchSection research={analysis.research} />
      )}

      <section>
        <h2 className="text-lg font-semibold mb-3">Proposal Comparison</h2>
        {/* Overall contextual message (both success / partial / none) */}
        {(() => {
          const proposalsList = (analysis.proposals?.length ? analysis.proposals : analysis.proposal ? [analysis.proposal] : []);
          const successCount = proposalsList.filter(p => {
            const s = p.status;
            return s === 'COMPLETED' || (!!p.content && s !== 'FAILED');
          }).length;
          const failedCount = proposalsList.filter(p => {
            const s = p.status;
            return s === 'FAILED';
          }).length;
          const pendingCount = proposalsList.filter(p => p.status === 'PENDING').length;

          if (proposalsList.length === 0) {
            return <div className="text-sm text-gray-600 mb-3">No proposals are available for this analysis.</div>;
          }

          if (successCount === proposalsList.length) {
            return <div className="text-sm text-gray-700 mb-3">Both AI providers generated proposals successfully.</div>;
          }

          if (successCount > 0 && failedCount > 0) {
            return <div className="text-sm text-gray-700 mb-3">One proposal was generated successfully. Another provider was unable to generate a proposal.</div>;
          }

          if (failedCount === proposalsList.length) {
            return <div className="text-sm text-red-700 mb-3">Neither AI provider was able to generate a proposal. Please try again later.</div>;
          }

          if (pendingCount > 0) {
            return <div className="text-sm text-gray-700 mb-3">Proposal generation in progress…</div>;
          }

          return null;
        })()}

        <div className="grid gap-4 sm:grid-cols-2">
          {(analysis.proposals?.length ? analysis.proposals : analysis.proposal ? [analysis.proposal] : []).map((proposal, index) => (
            <div key={proposal.id ?? `${proposal.provider ?? 'proposal'}-${index}`}> 
              <ProposalCard proposal={proposal} />
            </div>
          ))}
        </div>
      </section>

      {!analysis.proposals?.length && !analysis.proposal && analysis.status === 'COMPLETED' && (
        <section>
          <h2 className="text-lg font-semibold mb-3">Proposal</h2>
          <div className="p-4 bg-gray-50 border border-dashed border-gray-300 rounded-lg text-gray-500 text-sm">
            No proposal was generated. The fit score may have been below the threshold.
          </div>
        </section>
      )}
    </main>
  );
}
