export type Job = {
  id: string;
  title: string;
  description: string;
  clientName: string;
  source: string;
  createdAt: string;
};

export type JobsResponse = {
  jobs: Job[];
  total: number;
  page: number;
  totalPages: number;
};

export type User = {
  id: string;
  name: string;
  email: string;
  role: 'USER' | 'ADMIN';
  createdAt: string;
  updatedAt: string;
};

export type LoginResponse = User;
export type RegisterResponse = User;

export type UserMemoryItem = {
  id: string;
  userId: string;
  key: string;
  value: string;
  createdAt: string;
  updatedAt: string;
};

export type PortfolioProject = {
  id: string;
  userId: string;
  title: string;
  description: string;
  url: string;
  createdAt: string;
  updatedAt: string;
};

export type AnalysisPortfolioMatch = {
  id: string;
  analysisId: string;
  portfolioProjectId: string;
  relevanceReason: string;
  portfolioProject: PortfolioProject;
  createdAt: string;
  updatedAt: string;
};

export type Research = {
  id: string;
  analysisId: string;
  summary: string;
  sources: { title: string; url: string; snippet?: string }[];
  createdAt: string;
  updatedAt: string;
};

export type FitAssessment = {
  id: string;
  analysisId: string;
  score: number;
  recommendation: string;
  strengths: string[];
  gaps: string[];
  createdAt: string;
  updatedAt: string;
};

export type Proposal = {
  id: string;
  analysisId: string;
  provider?: string | null;
  model?: string | null;
  content?: string | null;
  // Optional fields to support provider-level failures or status reporting
  status?: 'COMPLETED' | 'FAILED' | 'PENDING';
  errorMessage?: string | null;
  createdAt: string;
};

export type Analysis = {
  id: string;
  userId: string;
  jobId: string;
  status: 'RUNNING' | 'COMPLETED' | 'FAILED';
  errorMessage: string | null;
  createdAt: string;
  research: Research | null;
  fitAssessment: FitAssessment | null;
  proposal: Proposal | null;
  proposals: Proposal[];
  analysisMatches: AnalysisPortfolioMatch[];
};

export type AnalyzeResponse = {
  analysisId: string;
  status: 'COMPLETED';
} | {
  analysisId: string | null;
  status: 'FAILED';
  error: string;
};
