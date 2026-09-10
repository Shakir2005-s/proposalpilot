import { describe, it, expect } from 'vitest';
import { fetchMockJobs } from '../src/workers/mockJobsApi';

describe('fetchMockJobs', () => {
  it('returns a non-empty list of well-formed records', () => {
    const jobs = fetchMockJobs();
    expect(jobs.length).toBeGreaterThan(0);
    for (const job of jobs) {
      expect(typeof job.title).toBe('string');
      expect(job.title.length).toBeGreaterThan(0);
      expect(typeof job.description).toBe('string');
      expect(job.description.length).toBeGreaterThan(0);
      expect(typeof job.clientName).toBe('string');
      expect(job.clientName.length).toBeGreaterThan(0);
      expect(typeof job.source).toBe('string');
      expect(job.source.length).toBeGreaterThan(0);
    }
  });

  it('contains known fixtures', () => {
    const jobs = fetchMockJobs();
    const titles = jobs.map((j) => j.title);
    expect(titles).toContain('Senior Frontend Engineer');
    expect(titles).toContain('Backend Engineer');
  });
});
