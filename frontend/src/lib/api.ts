import {
  Job,
  Analysis,
  AnalyzeResponse,
  User,
  LoginResponse,
  RegisterResponse,
  JobsResponse,
  UserMemoryItem,
} from "./types";

const BASE =
  typeof window === "undefined"
    ? (process.env.INTERNAL_API_URL ?? "http://backend:3000")
    : (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001");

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

export async function getJobs(page = 1, limit = 10): Promise<JobsResponse> {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  const res = await fetch(`${BASE}/jobs?${params}`, {
    cache: "no-store",
    credentials: "include",
  });
  return handleResponse<JobsResponse>(res);
}

export async function getJob(id: string): Promise<Job> {
  const res = await fetch(`${BASE}/jobs/${encodeURIComponent(id)}`, {
    cache: "no-store",
    credentials: "include",
  });
  return handleResponse<Job>(res);
}

export async function analyzeJob(id: string): Promise<AnalyzeResponse> {
  const res = await fetch(`${BASE}/jobs/${encodeURIComponent(id)}/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({}),
  });
  return handleResponse<AnalyzeResponse>(res);
}

export async function getAnalysis(jobId: string): Promise<Analysis> {
  const res = await fetch(
    `${BASE}/jobs/${encodeURIComponent(jobId)}/analysis`,
    {
      cache: "no-store",
      credentials: "include",
    },
  );
  return handleResponse<Analysis>(res);
}

// Auth
export async function registerUser(data: {
  name: string;
  email: string;
  password: string;
}): Promise<RegisterResponse> {
  const res = await fetch(`${BASE}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(data),
  });
  return handleResponse<RegisterResponse>(res);
}

export async function loginUser(data: {
  email: string;
  password: string;
}): Promise<LoginResponse> {
  const res = await fetch(`${BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(data),
  });
  return handleResponse<LoginResponse>(res);
}

export async function logoutUser(): Promise<void> {
  const res = await fetch(`${BASE}/auth/logout`, {
    method: "POST",
    credentials: "include",
  });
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
}

export async function getMe(): Promise<User> {
  const res = await fetch(`${BASE}/auth/me`, {
    credentials: "include",
    cache: "no-store",
  });
  return handleResponse<User>(res);
}

// Profile data helpers for the actual Skill and PortfolioProject tables.
export async function getUserSkills() {
  const res = await fetch(`${BASE}/profile/me/skills`, {
    cache: "no-store",
    credentials: "include",
  });
  return handleResponse<{ id: string; userId: string; name: string }[]>(res);
}

export async function createUserSkill(name: string) {
  const res = await fetch(`${BASE}/profile/me/skills`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ name }),
  });
  return handleResponse<{ id: string; userId: string; name: string }>(res);
}

export async function deleteUserSkill(skillId: string) {
  const res = await fetch(
    `${BASE}/profile/me/skills/${encodeURIComponent(skillId)}`,
    {
      method: "DELETE",
      credentials: "include",
    },
  );
  if (res.status === 204) return true;
  return handleResponse<boolean>(res);
}

export async function getUserPortfolioProjects() {
  const res = await fetch(`${BASE}/profile/me/portfolio-projects`, {
    cache: "no-store",
    credentials: "include",
  });
  return handleResponse<
    {
      id: string;
      userId: string;
      title: string;
      description: string;
      url: string;
    }[]
  >(res);
}

export async function createUserPortfolioProject(project: {
  title: string;
  description?: string;
  url?: string;
}) {
  const res = await fetch(`${BASE}/profile/me/portfolio-projects`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(project),
  });
  return handleResponse<{
    id: string;
    userId: string;
    title: string;
    description: string;
    url: string;
  }>(res);
}

export async function updateUserPortfolioProject(
  projectId: string,
  project: { title?: string; description?: string; url?: string },
) {
  const res = await fetch(
    `${BASE}/profile/me/portfolio-projects/${encodeURIComponent(projectId)}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(project),
    },
  );
  return handleResponse<{
    id: string;
    userId: string;
    title: string;
    description: string;
    url: string;
  }>(res);
}

export async function deleteUserPortfolioProject(projectId: string) {
  const res = await fetch(
    `${BASE}/profile/me/portfolio-projects/${encodeURIComponent(projectId)}`,
    {
      method: "DELETE",
      credentials: "include",
    },
  );
  if (res.status === 204) return true;
  return handleResponse<boolean>(res);
}

// Memory (user preferences)
// Mirrors the backend's validation limits in memory.controller.ts.
export const MAX_MEMORY_KEY_LENGTH = 100;
export const MAX_MEMORY_VALUE_LENGTH = 2000;

export async function getUserMemory(): Promise<UserMemoryItem[]> {
  const res = await fetch(`${BASE}/users/me/memory`, {
    cache: "no-store",
    credentials: "include",
  });
  return handleResponse<UserMemoryItem[]>(res);
}

export async function upsertUserMemory(
  key: string,
  value: string,
): Promise<UserMemoryItem> {
  const res = await fetch(
    `${BASE}/users/me/memory/${encodeURIComponent(key)}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ value }),
    },
  );
  return handleResponse<UserMemoryItem>(res);
}

export async function deleteUserMemory(key: string): Promise<boolean> {
  const res = await fetch(
    `${BASE}/users/me/memory/${encodeURIComponent(key)}`,
    {
      method: "DELETE",
      credentials: "include",
    },
  );
  if (res.status === 204) return true;
  return handleResponse<boolean>(res);
}

// Admin
export async function createJobAdmin(data: {
  title: string;
  description: string;
  clientName: string;
  source: string;
}) {
  const res = await fetch(`${BASE}/admin/jobs`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(data),
  });
  return handleResponse<Job>(res);
}

export async function updateJobAdmin(
  id: string,
  data: {
    title?: string;
    description?: string;
    clientName?: string;
    source?: string;
  },
) {
  const res = await fetch(`${BASE}/admin/jobs/${encodeURIComponent(id)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(data),
  });
  return handleResponse<Job>(res);
}

export async function deleteJobAdmin(id: string) {
  const res = await fetch(`${BASE}/admin/jobs/${encodeURIComponent(id)}`, {
    method: "DELETE",
    credentials: "include",
  });
  if (res.status === 204) return true;
  return handleResponse<boolean>(res);
}
