import Link from 'next/link';
import { getJobs } from '@/lib/api';
import type { Job } from '@/lib/types';
import Protected from '@/components/Protected';

export default async function JobsPage() {
  let jobs: Job[] = [];
  let error: string | null = null;

  try {
    jobs = await getJobs();
  } catch (err: unknown) {
    error = err instanceof Error ? err.message : String(err);
  }

  return (
    <Protected>
      <main className="p-8">
        <h1 className="text-2xl font-bold mb-6">Jobs</h1>

        {error && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm mb-6" role="alert">
            Failed to load jobs. {error}
          </div>
        )}

        {!error && jobs.length === 0 && (
          <div className="p-6 border border-dashed border-gray-300 rounded-lg text-center text-gray-500">
            No jobs available. Run the ingestion worker to seed jobs.
          </div>
        )}

        {jobs.length > 0 && (
          <ul className="space-y-4">
            {jobs.map((job) => (
              <li key={job.id} className="p-5 border border-gray-200 rounded-lg hover:border-gray-300 transition-colors">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-lg font-semibold">{job.title}</h2>
                    <p className="text-sm text-gray-500 mt-0.5">{job.clientName} — {job.source}</p>
                    <p className="text-sm text-gray-600 mt-2 line-clamp-2">{job.description}</p>
                  </div>
                  <Link
                    href={`/jobs/${job.id}`}
                    className="shrink-0 px-3 py-1.5 text-sm text-blue-600 border border-blue-200 rounded-md hover:bg-blue-50 transition-colors"
                  >
                    View
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>
    </Protected>
  );
}
