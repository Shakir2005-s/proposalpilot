export type WebSearchResult = {
  title: string;
  url: string;
  snippet: string;
};

export async function webSearch(query: string, timeoutMs = 10000): Promise<WebSearchResult[]> {
  const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);

    if (!response.ok) {
      throw new Error(`Search request failed with status ${response.status}`);
    }

    const data = await response.json();

    const results: WebSearchResult[] = [];

    if (data.Abstract && data.AbstractURL) {
      results.push({
        title: data.Heading || 'Abstract',
        url: data.AbstractURL,
        snippet: (data.AbstractText || data.Abstract) as string,
      });
    }

    if (Array.isArray(data.RelatedTopics)) {
      for (const topic of data.RelatedTopics) {
        const text = topic.Text as string | undefined;
        const topicUrl = (topic.FirstURL || topic.Result) as string | undefined;
        if (text && topicUrl) {
          results.push({
            title: text.substring(0, 100),
            url: topicUrl,
            snippet: text,
          });
        }
      }
    }

    if (Array.isArray(data.Results)) {
      for (const result of data.Results) {
        const text = result.Text as string | undefined;
        const resultUrl = (result.FirstURL || result.Result) as string | undefined;
        if (text && resultUrl) {
          results.push({
            title: text.substring(0, 100),
            url: resultUrl,
            snippet: text,
          });
        }
      }
    }

    return results.slice(0, 10);
  } catch (err) {
    clearTimeout(timeout);
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Web search request timed out');
    }
    throw new Error(`Web search failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}
