import type { FitAssessment } from '@/lib/types';

export default function FitScoreCard({ assessment }: { assessment: FitAssessment }) {
  const scoreColor =
    assessment.score >= 70
      ? 'text-green-700 bg-green-50 border-green-200'
      : assessment.score >= 40
        ? 'text-amber-700 bg-amber-50 border-amber-200'
        : 'text-red-700 bg-red-50 border-red-200';

  return (
    <section className="flex items-center gap-6 p-5 border rounded-lg" aria-label="Fit score">
      <div className={`flex items-center justify-center w-16 h-16 rounded-full border-2 text-2xl font-bold ${scoreColor}`}>
        {assessment.score}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm text-gray-500">Fit Score</p>
        <p className="text-sm text-gray-600 mt-0.5 line-clamp-2">{assessment.recommendation}</p>
      </div>
    </section>
  );
}
