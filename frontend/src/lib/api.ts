import { Job, Analysis, AnalyzeResponse } from './types';

const BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000';

function getDefaultUserId(): string {
  const id = process.env.NEXT_PUBLIC_DEFAULT_USER_ID;
  if (!id) {
    throw new Error(
      'NEXT_PUBLIC_DEFAULT_USER_ID is not configured. ' +
      'Add it to your .env.local with the UUID of an existing user.'
    );
  }
  return id;
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const text = await res.text();
    let message = `HTTP ${res.status}`;
    try {
      const body = JSON.parse(text);
      if (body.error) message = body.error;
    } catch {
      if (text) message = text;
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export async function getJobs(): Promise<Job[]> {
  const res = await fetch(`${BASE}/jobs`, { cache: 'no-store' });
  return handleResponse<Job[]>(res);
}

export async function getJob(id: string): Promise<Job> {
  const res = await fetch(`${BASE}/jobs/${encodeURIComponent(id)}`, { cache: 'no-store' });
  return handleResponse<Job>(res);
}

export async function analyzeJob(id: string, userId?: string): Promise<AnalyzeResponse> {
  const resolvedUserId = userId ?? getDefaultUserId();
  const res = await fetch(`${BASE}/jobs/${encodeURIComponent(id)}/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: resolvedUserId }),
  });
  return handleResponse<AnalyzeResponse>(res);
}

export async function getAnalysis(jobId: string): Promise<Analysis> {
  const res = await fetch(`${BASE}/jobs/${encodeURIComponent(jobId)}/analysis`, { cache: 'no-store' });
  return handleResponse<Analysis>(res);
}
