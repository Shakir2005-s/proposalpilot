import 'dotenv/config';
import { createConsoleLogger } from '../llm/logger';
import { runResearch } from './researchAgent';
import { runPortfolio } from './portfolioAgent';
import { runFitScore } from './fitScoreAgent';
import { runWriter } from './writerAgent';

const logger = createConsoleLogger('[Supervisor]');

export type FinalResult = {
  jobId: string;
  research: unknown;
  portfolio: unknown;
  fitScore: unknown;
  proposal: unknown;
};

function getMockJob(jobId: string) {
  if (jobId === 'mock-job-1') {
    return {
      id: 'mock-job-1',
      title: 'Frontend Engineer (React + TypeScript)',
      description: 'Build React apps',
      clientName: 'MockClient',
    };
  }
  throw new Error(`Unknown jobId: ${jobId}`);
}

export async function runProposalPilot(jobId: string): Promise<FinalResult> {
  logger.info('Supervisor starting', { jobId });
  const job = getMockJob(jobId);

  // Run research and portfolio in parallel
  logger.info('[Step 1] researchAgent started');
  logger.info('[Step 1] portfolioAgent started');
  const [researchRes, portfolioRes] = await Promise.all([
    runResearch({ jobId, payload: job }),
    runPortfolio({ jobId, payload: job }),
  ]);
  logger.info('[Step 1] researchAgent completed');
  logger.info('[Step 1] portfolioAgent completed');

  logger.info('[Step 2] fitScoreAgent started');
  const fitScoreRes = await runFitScore({ jobId, payload: { research: researchRes.data, portfolio: portfolioRes.data } });
  logger.info('[Step 2] fitScoreAgent completed');

  logger.info('[Step 3] writerAgent started');
  const writerRes = await runWriter({ jobId, payload: { research: researchRes.data, portfolio: portfolioRes.data, fitScore: fitScoreRes.data } });
  logger.info('[Step 3] writerAgent completed');

  const final: FinalResult = {
    jobId,
    research: researchRes.data,
    portfolio: portfolioRes.data,
    fitScore: fitScoreRes.data,
    proposal: writerRes.data,
  };

  logger.info('ProposalPilot completed successfully', { jobId });
  return final;
}

if (require.main === module) {
  (async () => {
    try {
      const out = await runProposalPilot('mock-job-1');
      console.log('Final Result:', JSON.stringify(out, null, 2));
    } catch (err) {
      console.error('Supervisor run failed', err);
      process.exitCode = 1;
    }
  })();
}

export default runProposalPilot;
