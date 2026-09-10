import { Job, JobListResponse, AnalyzeResponse } from './types';

const BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000';

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`HTTP ${res.status} - ${text}`);
  }
  return (await res.json()) as T;
}

export async function getJobs(): Promise<JobListResponse> {
  const res = await fetch(`${BASE}/jobs`, { cache: 'no-store' });
  return handleResponse<JobListResponse>(res);
}

export async function getJob(id: string): Promise<Job> {
  const res = await fetch(`${BASE}/jobs/${encodeURIComponent(id)}`, { cache: 'no-store' });
  return handleResponse<Job>(res);
}

export async function analyzeJob(id: string): Promise<AnalyzeResponse> {
  const res = await fetch(`${BASE}/jobs/${encodeURIComponent(id)}/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  return handleResponse<AnalyzeResponse>(res);
}
