import { getJob } from '../../../lib/api';
import AnalyzeButton from '../../../components/AnalyzeButton';
import type { Job } from '../../../lib/types';

type Props = { params: { id: string } };

export default async function JobPage({ params }: Props) {
  const { id } = params;
  let job: Job | null = null;
  let error: string | null = null;

  try {
    job = await getJob(id);
  } catch (err: unknown) {
    error = err instanceof Error ? err.message : String(err);
  }

  return (
    <main className="p-8">
      {error ? (
        <div className="text-red-600">Failed to load job: {error}</div>
      ) : null}

      {!job ? (
        <p className="text-gray-600">Job not found.</p>
      ) : (
        <article>
          <h1 className="text-2xl font-bold">{job.title}</h1>
          <p className="text-sm text-gray-600">{job.clientName} — {job.source}</p>
          <section className="mt-4">
            <h2 className="font-semibold">Description</h2>
            <p className="mt-2">{job.description}</p>
          </section>

          <section className="mt-6">
            <AnalyzeButton jobId={job.id} />
          </section>
        </article>
      )}
    </main>
  );
}
