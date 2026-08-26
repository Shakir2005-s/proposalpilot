"use client";
import { useState } from 'react';
import type { AnalyzeResponse } from '../lib/types';
import { analyzeJob } from '../lib/api';

export default function AnalyzeButton({ jobId }: { jobId: string }) {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AnalyzeResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleAnalyze = async () => {
    if (loading) return; // prevent duplicate clicks
    setLoading(true);
    setError(null);
    try {
      const res = await analyzeJob(jobId);
      setResult(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-2">
      <button
        onClick={handleAnalyze}
        disabled={loading}
        className="px-4 py-2 bg-blue-600 text-white rounded disabled:opacity-50"
        aria-label={`Analyze job ${jobId}`}
      >
        {loading ? 'Analyzing…' : 'Analyze'}
      </button>

      {error ? <div className="text-red-600">Error: {error}</div> : null}

      {result ? (
        <div className="p-3 bg-gray-50 border rounded">
          <pre className="text-sm overflow-auto">{JSON.stringify(result, null, 2)}</pre>
        </div>
      ) : null}
    </div>
  );
}
