import type { Research } from '@/lib/types';

export default function ResearchSection({ research }: { research: Research }) {
  return (
    <section>
      <h2 className="text-lg font-semibold mb-3">Research</h2>
      <div className="p-4 bg-gray-50 border border-gray-200 rounded-lg space-y-3">
        <p className="text-sm text-gray-700 whitespace-pre-line">{research.summary}</p>
        {research.sources && research.sources.length > 0 && (
          <div>
            <h3 className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">Sources</h3>
            <ul className="space-y-1">
              {research.sources.map((source, i) => (
                <li key={i} className="text-sm">
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-600 hover:underline"
                  >
                    {source.title}
                  </a>
                  {source.snippet && (
                    <span className="text-gray-500 ml-2">— {source.snippet}</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
