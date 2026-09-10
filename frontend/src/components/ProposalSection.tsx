"use client";
import { useState } from 'react';

export default function ProposalSection({ content }: { content: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section>
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-lg font-semibold">Generated Proposal</h2>
        <button
          onClick={handleCopy}
          className="px-3 py-1.5 text-sm border border-gray-300 rounded-md hover:bg-gray-50 transition-colors"
          aria-label="Copy proposal to clipboard"
        >
          {copied ? 'Copied!' : 'Copy'}
        </button>
      </div>
      <div className="p-5 bg-white border border-gray-200 rounded-lg shadow-sm">
        <div className="text-sm text-gray-800 whitespace-pre-line leading-relaxed">
          {content}
        </div>
      </div>
    </section>
  );
}
