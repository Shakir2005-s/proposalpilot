import Link from 'next/link';
import { getJobs } from '@/lib/api';
import type { Job, JobsResponse } from '@/lib/types';
import Protected from '@/components/Protected';

const PAGE_SIZE = 10;

type JobsSearchParams = Record<string, string | string[] | undefined>;

function parsePage(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return 1;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed >= 1 ? parsed : 1;
}

function paginationHref(pathname: string, params: JobsSearchParams, page: number): string {
  const next = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (Array.isArray(value)) {
      for (const v of value) next.append(key, v);
    } else if (value !== undefined) {
      next.set(key, value);
    }
  }
  if (page <= 1) {
    next.delete('page');
  } else {
    next.set('page', String(page));
  }
  const qs = next.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

const linkClasses = 'px-3 py-1.5 text-sm text-blue-600 border border-blue-200 rounded-md hover:bg-blue-50 transition-colors';
const disabledClasses = 'px-3 py-1.5 text-sm text-gray-400 border border-gray-200 rounded-md cursor-not-allowed';

export default async function JobsPage({
  searchParams,
}: {
  searchParams: Promise<JobsSearchParams>;
}) {
  const params = await searchParams;
  const page = parsePage(params.page);

  let data: JobsResponse | null = null;
  let error: string | null = null;

  try {
    data = await getJobs(page, PAGE_SIZE);
  } catch (err: unknown) {
    error = err instanceof Error ? err.message : String(err);
  }

  const jobs: Job[] = data?.jobs ?? [];

  return (
    <Protected>
      <main className="p-8">
        <h1 className="text-2xl font-bold mb-6">Jobs</h1>

        {error && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm mb-6" role="alert">
            Failed to load jobs. {error}
          </div>
        )}

        {!error && data && data.total === 0 && (
          <div className="p-6 border border-dashed border-gray-300 rounded-lg text-center text-gray-500">
            No jobs available. Run the ingestion worker to seed jobs.
          </div>
        )}

        {!error && data && data.total > 0 && jobs.length === 0 && (
          <div className="p-6 border border-dashed border-gray-300 rounded-lg text-center text-gray-500">
            Page {page} is out of range.{' '}
            <Link href="/jobs" className="text-blue-600 underline hover:text-blue-800">
              View the first page
            </Link>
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

        {data && data.total > 0 && (
          <nav aria-label="Pagination" className="mt-8 flex items-center justify-center gap-4">
            {page > 1 ? (
              <Link href={paginationHref('/jobs', params, page - 1)} className={linkClasses}>
                Previous
              </Link>
            ) : (
              <button disabled className={disabledClasses}>
                Previous
              </button>
            )}
            <span className="text-sm text-gray-600">
              Page {page} of {data.totalPages}
            </span>
            {page < data.totalPages ? (
              <Link href={paginationHref('/jobs', params, page + 1)} className={linkClasses}>
                Next
              </Link>
            ) : (
              <button disabled className={disabledClasses}>
                Next
              </button>
            )}
          </nav>
        )}
      </main>
    </Protected>
  );
}