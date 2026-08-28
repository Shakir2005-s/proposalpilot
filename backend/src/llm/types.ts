export type AgentName = string;

export interface AgentInput<T = unknown> {
  jobId: string;
  payload?: T;
}

export interface AgentResult<T = unknown> {
  agent: AgentName;
  data: T;
}

export type ToolResult<T = unknown> = {
  ok: true;
  data: T;
} | {
  ok: false;
  error: string;
};

export interface Logger {
  info(...args: unknown[]): void;
  warn(...args: unknown[]): void;
  error(...args: unknown[]): void;
}

export interface LLMResponse<T = unknown> {
  success: boolean;
  output: T | null;
}

export interface LLMProvider {
  generate<T = unknown>(prompt: string): Promise<LLMResponse<T>>;
}
