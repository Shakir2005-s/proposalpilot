import 'dotenv/config';
import { createProposalPilot } from '../agents/supervisor';
import { createGroqClientFromEnv } from '../llm/GroqClient';
import { createGeminiClientFromEnv } from '../llm/GeminiClient';
import { createPostgresMemoryStore } from '../memory/PostgresMemoryStore';

// Primary LLM (Groq). Optionally initialize Gemini when configured.
const llm = createGroqClientFromEnv();
let secondaryLlm;
try {
  if (process.env.GEMINI_API_KEY) {
    secondaryLlm = createGeminiClientFromEnv();
  }
} catch (err) {
  // If Gemini is not configured, we prefer to run with only Groq.
}

const memory = createPostgresMemoryStore();
const proposalPilot = createProposalPilot({ llm, secondaryLlm, memory });

export const { runProposalPilot } = proposalPilot;

if (require.main === module) {
  const jobId = process.argv[2] || 'mock-job-1';
  const userId = process.argv[3] || '00000000-0000-0000-0000-000000000000';
  runProposalPilot(jobId, userId)
    .then((result) => console.log('Final Result:', JSON.stringify(result, null, 2)))
    .catch((err) => {
      console.error('Supervisor run failed', err);
      process.exitCode = 1;
    });
}
