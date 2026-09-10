import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { webSearch } from '../src/tools/webSearch';

function mockResponse(body: unknown, ok = true, status = 200) {
  return {
    ok,
    status,
    json: vi.fn().mockResolvedValue(body),
  } as unknown as Response;
}

const originalFetch = global.fetch;

beforeEach(() => {
  vi.restoreAllMocks();
});

afterEach(() => {
  global.fetch = originalFetch;
});

describe('webSearch', () => {
  it('builds a DuckDuckGo URL with the encoded query and parses Abstract results', async () => {
    let capturedUrl = '';
    global.fetch = vi.fn(async (input: unknown) => {
      capturedUrl = String(input);
      return mockResponse({
        Abstract: 'Company overview',
        AbstractURL: 'https://duckduckgo.com/Abstract',
        Heading: 'Acme Corp',
        AbstractText: 'Abstract text here',
        RelatedTopics: [],
        Results: [],
      });
    }) as unknown as typeof fetch;

    const results = await webSearch('some query!', 1000);

    expect(capturedUrl).toContain(encodeURIComponent('some query!'));
    expect(results).toEqual([
      {
        title: 'Acme Corp',
        url: 'https://duckduckgo.com/Abstract',
        snippet: 'Abstract text here',
      },
    ]);
  });

  it('parses RelatedTopics into results, truncating long titles to 100 chars', async () => {
    global.fetch = vi.fn(async () =>
      mockResponse({
        Abstract: '',
        AbstractURL: '',
        RelatedTopics: [
          { Text: 'Topic one details', FirstURL: 'https://t1.com' },
          { Text: 'Topic with a very long text', Result: 'https://topicshort.com' },
          { Text: 'Missing url' },
        ],
        Results: [],
      }),
    ) as unknown as typeof fetch;

    const results = await webSearch('q');

    expect(results).toEqual([
      { title: 'Topic one details', url: 'https://t1.com', snippet: 'Topic one details' },
      {
        title: 'Topic with a very long text',
        url: 'https://topicshort.com',
        snippet: 'Topic with a very long text',
      },
    ]);
  });

  it('parses Results (the t=1 style results) sources', async () => {
    global.fetch = vi.fn(async () =>
      mockResponse({
        Abstract: '',
        RelatedTopics: [],
        Results: [
          { Text: 'Result entry', FirstURL: 'https://r1.com' },
          { Text: 'Second', Result: 'https://r2.com' },
          { Text: 'Incomplete' },
        ],
      }),
    ) as unknown as typeof fetch;

    const results = await webSearch('q');

    expect(results).toEqual([
      { title: 'Result entry', url: 'https://r1.com', snippet: 'Result entry' },
      { title: 'Second', url: 'https://r2.com', snippet: 'Second' },
    ]);
  });

  it('limits returned results to a maximum of 10', async () => {
    const topics = Array.from({ length: 15 }, (_, i) => ({
      Text: `Item ${i}`,
      FirstURL: `https://item${i}.com`,
    }));
    global.fetch = vi.fn(async () =>
      mockResponse({ Abstract: '', RelatedTopics: topics, Results: [] }),
    ) as unknown as typeof fetch;

    const results = await webSearch('q');

    expect(results).toHaveLength(10);
  });

  it('returns empty array for an empty/malformed response body', async () => {
    global.fetch = vi.fn(async () => mockResponse({})) as unknown as typeof fetch;

    const results = await webSearch('q');
    expect(results).toEqual([]);
  });

  it('returns empty array when response has no usable fields', async () => {
    global.fetch = vi.fn(async () =>
      mockResponse({ Abstract: '', RelatedTopics: 'not-an-array', Results: null }),
    ) as unknown as typeof fetch;

    const results = await webSearch('q');
    expect(results).toEqual([]);
  });

  it('throws a controlled error on non-OK HTTP status', async () => {
    global.fetch = vi.fn(async () => mockResponse({}, false, 500)) as unknown as typeof fetch;

    await expect(webSearch('q')).rejects.toThrow(
      'Search request failed with status 500',
    );
  });

  it('throws a controlled error on network failure', async () => {
    global.fetch = vi.fn(async () => {
      throw new Error('fetch failed');
    }) as unknown as typeof fetch;

    await expect(webSearch('q')).rejects.toThrow('Web search failed: fetch failed');
  });

  it('returns "Web search request timed out" when the request is aborted', async () => {
    global.fetch = vi.fn(async () => {
      const abortError = new Error('The operation was aborted');
      abortError.name = 'AbortError';
      throw abortError;
    }) as unknown as typeof fetch;

    await expect(webSearch('q', 1000)).rejects.toThrow('Web search request timed out');
  });
});
