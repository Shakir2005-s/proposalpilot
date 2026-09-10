import { getJob, getAnalysis } from "@/lib/api";
import ResultsContent from "@/components/ResultsContent";
import Protected from "@/components/Protected";

type Props = {
  params: Promise<{
    id: string;
  }>;
};

export default async function ResultsPage({ params }: Props) {
  const { id } = await params;

  let job = null;
  let analysis = null;
  let error = null;

  try {
    [job, analysis] = await Promise.all([
      getJob(id),
      getAnalysis(id).catch(() => null),
    ]);
  } catch (err) {
    error = err instanceof Error ? err.message : "Failed to load results";
  }

  return (
    <Protected>
      <ResultsContent
        jobId={id}
        initialJob={job}
        initialAnalysis={analysis}
        initialError={error}
      />
    </Protected>
  );
}
