import Link from 'next/link';
import { getJob, getAnalysis } from '@/lib/api';
import AnalyzeButton from '@/components/AnalyzeButton';
import Protected from '@/components/Protected';
import type { Job, Analysis } from '@/lib/types';

type Props = {
  params: Promise<{
    id: string;
  }>;
};

export default async function JobPage({ params }: Props) {
  const { id } = await params;
  let job: Job | null = null;
  let analysis: Analysis | null = null;
  let error: string | null = null;

  try {
    job = await getJob(id);
    analysis = await getAnalysis(id).catch(() => null);
  } catch (err: unknown) {
    error = err instanceof Error ? err.message : String(err);
  }

  return (
    <Protected>
      <main className="p-8">
        {error && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm mb-6" role="alert">
            Failed to load job. {error}
          </div>
        )}

        {!job && !error && (
          <p className="text-gray-500">Job not found.</p>
        )}

        {job && (
          <article>
            <Link href="/jobs" className="text-sm text-gray-600 hover:text-gray-800">
              ← All jobs
            </Link>

            <header className="mt-4">
              <h1 className="text-2xl font-bold">{job.title}</h1>
              <p className="text-sm text-gray-500 mt-1">{job.clientName} — {job.source}</p>
            </header>

            <section className="mt-6">
              <h2 className="font-semibold text-gray-800">Description</h2>
              <p className="mt-2 text-gray-600 whitespace-pre-line leading-relaxed">{job.description}</p>
            </section>

            {analysis && analysis.status === 'COMPLETED' && (
              <section className="mt-6">
                <div className="p-4 bg-green-50 border border-green-200 rounded-lg">
                  <p className="text-green-700 font-medium">Analysis completed</p>
                  <Link href={`/jobs/${job.id}/results`} className="inline-block mt-2 text-sm text-green-700 underline hover:text-green-900">
                    View results →
                  </Link>
                </div>
              </section>
            )}

            {analysis && analysis.status === 'FAILED' && (
              <section className="mt-6">
                <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
                  <p className="text-red-700 font-medium">Previous analysis failed</p>
                  {analysis.errorMessage && (
                    <p className="text-red-600 text-sm mt-1">{analysis.errorMessage}</p>
                  )}
                </div>
              </section>
            )}

            <section className="mt-6">
              <AnalyzeButton jobId={job.id} />
            </section>
          </article>
        )}
      </main>
    </Protected>
  );
}
