import Link from 'next/link';
import { getJobs } from '../../lib/api';
import type { Job } from '../../lib/types';

export default async function JobsPage() {
  let jobs: Job[] = [];
  let error: string | null = null;

  try {
    jobs = await getJobs();
  } catch (err: unknown) {
    error = err instanceof Error ? err.message : String(err);
  }

  return (
    <main className="p-8">
      <h1 className="text-2xl font-bold mb-4">Jobs</h1>

      {error ? (
        <div className="text-red-600">
          Failed to load jobs. {error}
        </div>
      ) : null}

      {jobs.length === 0 ? (
        <p className="text-gray-600">No jobs available.</p>
      ) : (
        <ul className="space-y-4">
          {jobs.map((job) => (
            <li key={job.id} className="p-4 border rounded">
              <h2 className="text-lg font-semibold">{job.title}</h2>
              <p className="text-sm text-gray-600">{job.clientName} — {job.source}</p>
              <p className="mt-2 text-sm">{job.description}</p>
              <div className="mt-3">
                <Link href={`/jobs/${job.id}`} className="text-blue-600 underline">View</Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
