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

// Profile data helpers for the actual Skill and PortfolioProject tables.
export async function getUserSkills(userId?: string) {
  const resolved = userId ?? getDefaultUserId();
  const res = await fetch(`${BASE}/profile/${encodeURIComponent(resolved)}/skills`, { cache: 'no-store' });
  return handleResponse<{ id: string; userId: string; name: string }[]>(res);
}

export async function createUserSkill(name: string, userId?: string) {
  const resolved = userId ?? getDefaultUserId();
  const res = await fetch(`${BASE}/profile/${encodeURIComponent(resolved)}/skills`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  return handleResponse<{ id: string; userId: string; name: string }>(res);
}

export async function deleteUserSkill(skillId: string, userId?: string) {
  const resolved = userId ?? getDefaultUserId();
  const res = await fetch(`${BASE}/profile/${encodeURIComponent(resolved)}/skills/${encodeURIComponent(skillId)}`, {
    method: 'DELETE',
  });
  if (res.status === 204) return true;
  return handleResponse<boolean>(res);
}

export async function getUserPortfolioProjects(userId?: string) {
  const resolved = userId ?? getDefaultUserId();
  const res = await fetch(`${BASE}/profile/${encodeURIComponent(resolved)}/portfolio-projects`, { cache: 'no-store' });
  return handleResponse<{ id: string; userId: string; title: string; description: string; url: string }[]>(res);
}

export async function createUserPortfolioProject(project: { title: string; description?: string; url?: string }, userId?: string) {
  const resolved = userId ?? getDefaultUserId();
  const res = await fetch(`${BASE}/profile/${encodeURIComponent(resolved)}/portfolio-projects`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(project),
  });
  return handleResponse<{ id: string; userId: string; title: string; description: string; url: string }>(res);
}

export async function updateUserPortfolioProject(projectId: string, project: { title?: string; description?: string; url?: string }, userId?: string) {
  const resolved = userId ?? getDefaultUserId();
  const res = await fetch(`${BASE}/profile/${encodeURIComponent(resolved)}/portfolio-projects/${encodeURIComponent(projectId)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(project),
  });
  return handleResponse<{ id: string; userId: string; title: string; description: string; url: string }>(res);
}

export async function deleteUserPortfolioProject(projectId: string, userId?: string) {
  const resolved = userId ?? getDefaultUserId();
  const res = await fetch(`${BASE}/profile/${encodeURIComponent(resolved)}/portfolio-projects/${encodeURIComponent(projectId)}`, {
    method: 'DELETE',
  });
  if (res.status === 204) return true;
  return handleResponse<boolean>(res);
}
