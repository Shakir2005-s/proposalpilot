export type Job = {
  id: string;
  title: string;
  description: string;
  clientName: string;
  source: string;
  createdAt: string;
};

export type JobListResponse = Job[];

export type AnalysisStub = {
  status: 'stubbed';
  jobId: string;
  message: string;
};

export type FinalResult = {
  jobId: string;
  research: unknown;
  portfolio: unknown;
  fitScore: unknown;
  proposal: unknown;
};

export type AnalyzeOk = {
  status: 'ok';
  data: FinalResult;
};

export type AnalyzeResponse = AnalyzeOk | AnalysisStub;
