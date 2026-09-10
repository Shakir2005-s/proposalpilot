import type { AnalysisPortfolioMatch } from '@/lib/types';

export default function PortfolioMatchesSection({ matches }: { matches: AnalysisPortfolioMatch[] }) {
  if (matches.length === 0) {
    return (
      <section>
        <h2 className="text-lg font-semibold mb-3">Portfolio Matches</h2>
        <div className="p-4 border border-dashed border-gray-300 rounded-lg text-gray-500 text-sm">
          No portfolio matches were identified for this job.
        </div>
      </section>
    );
  }

  return (
    <section>
      <h2 className="text-lg font-semibold mb-3">Portfolio Matches</h2>
      <ul className="space-y-3">
        {matches.map((match) => (
          <li key={match.id} className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h3 className="font-medium text-blue-900">
                  {match.portfolioProject.title}
                </h3>
                <p className="text-sm text-blue-700 mt-1">{match.relevanceReason}</p>
                {match.portfolioProject.description && (
                  <p className="text-xs text-gray-500 mt-2 line-clamp-2">
                    {match.portfolioProject.description}
                  </p>
                )}
              </div>
              {match.portfolioProject.url && (
                <a
                  href={match.portfolioProject.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-blue-600 hover:underline shrink-0"
                >
                  View ↗
                </a>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
