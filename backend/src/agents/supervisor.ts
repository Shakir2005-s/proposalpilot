import prisma from '../lib/prisma';
import { createConsoleLogger } from '../llm/logger';
import type { LLMProvider } from '../llm/types';
import type { MemoryStore } from '../memory/types';
import { createResearchAgent } from './researchAgent';
import { createPortfolioAgent } from './portfolioAgent';
import { createFitScoreAgent, type FitScoreOutput } from './fitScoreAgent';
import { createWriterAgent } from './writerAgent';
import { formatMemoryForPrompt } from '../memory/formatMemory';

const logger = createConsoleLogger('[Supervisor]');

export type FinalResult = {
  analysisId: string;
  status: 'completed' | 'failed';
  errorMessage?: string;
};

function safeErrorMessage(err: unknown): string {
  if (err instanceof Error) {
    const msg = err.message;
    if (msg && !msg.includes('ECONNREFUSED') && !msg.includes('GROQ') && !msg.includes('key')) {
      return msg;
    }
  }
  return 'Internal workflow error';
}

export function createProposalPilot({ llm, secondaryLlm, memory }: { llm: LLMProvider; secondaryLlm?: LLMProvider; memory?: MemoryStore }) {
  const researchAgent = createResearchAgent({ llm });
  const portfolioAgent = createPortfolioAgent({ llm });
  const fitScoreAgent = createFitScoreAgent({ llm });

  async function persistWriterResults(analysisId: string, input: {
    userId: string;
    job: any;
    research: any;
    portfolio: any;
    fitScore: FitScoreOutput;
  }): Promise<void> {
    const providers = [
      {
        provider: llm.getProviderName ? llm.getProviderName() : 'groq',
        model: llm.getModelName ? llm.getModelName() : 'default',
        llm,
      },
    ];

    if (secondaryLlm) {
      providers.push({
        provider: secondaryLlm.getProviderName ? secondaryLlm.getProviderName() : 'gemini',
        model: secondaryLlm.getModelName ? secondaryLlm.getModelName() : 'default',
        llm: secondaryLlm,
      });
    }

    // Build ONE shared writer context after the Fit Score stage. Both providers
    // receive the exact same job, research, portfolio, fit score and user
    // memory so they are evaluated against identical input.
    let userMemory = '';
    if (memory) {
      const items = await memory.getAllForUser(input.userId);
      userMemory = formatMemoryForPrompt(items);
    }

    const writerContext = {
      userId: input.userId,
      job: input.job,
      research: input.research,
      portfolio: input.portfolio,
      fitScore: input.fitScore,
      userMemory,
    };

    // Run each provider independently and in parallel. A failure in one does
    // not cancel the other.
    const results = await Promise.allSettled(
      providers.map(async ({ provider, model, llm: providerLlm }) => {
        const writerAgentResult = await createWriterAgent({ llm: providerLlm }).runWriter({
          jobId: input.job.id,
          payload: writerContext,
        });

        return {
          provider,
          model,
          content: writerAgentResult.data.proposalText,
        };
      }),
    );

    // Persist EVERY provider outcome as its own Proposal row. Failed providers
    // are represented with status FAILED rather than being discarded.
    for (let i = 0; i < results.length; i++) {
      const result = results[i];
      const { provider, model } = providers[i];
      const fulfilled = result.status === 'fulfilled';
      await prisma.proposal.create({
        data: {
          analysisId,
          provider,
          model,
          status: fulfilled ? 'COMPLETED' : 'FAILED',
          content: fulfilled ? result.value.content : '',
          ...(fulfilled ? {} : { errorMessage: safeErrorMessage(result.reason) }),
        },
      });
    }

    // Only when EVERY provider fails should the overall analysis be considered
    // failed. A single failed provider must not invalidate a successful one.
    const successful = results.filter((result) => result.status === 'fulfilled');
    if (successful.length === 0) {
      throw new Error('Proposal generation failed');
    }
  }

  async function runProposalPilot(jobId: string, userId: string): Promise<FinalResult> {
    logger.info('Supervisor starting', { jobId, userId });

    // Validate user exists
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      return { analysisId: '', status: 'failed', errorMessage: 'User not found' };
    }

    // Validate job exists
    const job = await prisma.job.findUnique({ where: { id: jobId } });
    if (!job) {
      return { analysisId: '', status: 'failed', errorMessage: 'Job not found' };
    }

    // Fetch user's portfolio projects for validation
    const portfolioProjects = await prisma.portfolioProject.findMany({
      where: { userId },
    });

    // Fetch user's skills for portfolio matching
    const skills = await prisma.skill.findMany({
      where: { userId },
    });

    // Create Analysis with RUNNING status
    const analysis = await prisma.analysis.create({
      data: {
        userId,
        jobId,
        status: 'RUNNING',
        errorMessage: null,
      },
    });

    const analysisId = analysis.id;
    logger.info('Analysis created', { analysisId });

    try {
      // Stage 1: Research + Portfolio concurrently
      logger.info('[Step 1] Research and Portfolio started concurrently');
      const [researchSettled, portfolioSettled] = await Promise.allSettled([
        researchAgent.runResearch({ jobId, payload: { job } }),
        portfolioAgent.runPortfolio({ jobId, payload: { job, portfolioProjects, skills } }),
      ]);
      logger.info('[Step 1] Research and Portfolio completed');

      // Check for stage 1 failures
      if (researchSettled.status === 'rejected' || portfolioSettled.status === 'rejected') {
        const parts: string[] = [];
        if (researchSettled.status === 'rejected') {
          parts.push('Research stage failed');
          logger.error('[Step 1] Research failed', { error: safeErrorMessage(researchSettled.reason) });
        }
        if (portfolioSettled.status === 'rejected') {
          parts.push('Portfolio matching failed');
          logger.error('[Step 1] Portfolio failed', { error: safeErrorMessage(portfolioSettled.reason) });
        }
        const errorMsg = parts.join('; ');
        await prisma.analysis.update({
          where: { id: analysisId },
          data: { status: 'FAILED', errorMessage: errorMsg },
        });
        return { analysisId, status: 'failed', errorMessage: errorMsg };
      }

      const researchResult = researchSettled.value;
      const portfolioResult = portfolioSettled.value;

      // Persist Research
      await prisma.research.create({
        data: {
          analysisId,
          summary: researchResult.data.summary,
          sources: researchResult.data.sources,
        },
      });
      logger.info('[Step 1] Research persisted');

      // Validate and persist Portfolio Matches
      const validProjectIds = new Set(portfolioProjects.map((p) => p.id));
      const validMatches = portfolioResult.data.matches.filter(
        (m) => validProjectIds.has(m.portfolioProjectId)
      );

      if (validMatches.length > 0) {
        await prisma.analysisPortfolioMatch.createMany({
          data: validMatches.map((m) => ({
            analysisId,
            portfolioProjectId: m.portfolioProjectId,
            relevanceReason: m.relevanceReason,
          })),
        });
      }
      logger.info('[Step 1] Portfolio matches persisted', { count: validMatches.length });

      // Stage 2: Fit Score
      let fitResult: FitScoreOutput;
      try {
        logger.info('[Step 2] Fit Score started');
        const fitAgentResult = await fitScoreAgent.runFitScore({
          jobId,
          payload: {
            job,
            skills,
            research: researchResult.data,
            portfolio: portfolioResult.data,
          },
        });
        fitResult = fitAgentResult.data;

        await prisma.fitAssessment.create({
          data: {
            analysisId,
            score: fitResult.score,
            recommendation: fitResult.recommendation,
            strengths: fitResult.strengths,
            gaps: fitResult.gaps,
          },
        });
        logger.info('[Step 2] Fit Assessment persisted');
      } catch (err) {
        const errorMsg = 'Fit assessment failed';
        logger.error('[Step 2] Failure', { error: safeErrorMessage(err) });
        await prisma.analysis.update({
          where: { id: analysisId },
          data: { status: 'FAILED', errorMessage: errorMsg },
        });
        return { analysisId, status: 'failed', errorMessage: errorMsg };
      }

      // Stage 3: Writer (only if score meets threshold)
      if (fitResult!.score >= 70) {
        try {
          logger.info('[Step 3] Writer started');
          await persistWriterResults(analysisId, {
            userId,
            job,
            research: researchResult.data,
            portfolio: portfolioResult.data,
            fitScore: fitResult,
          });
          logger.info('[Step 3] Proposal persisted');
        } catch (err) {
          const errorMsg = 'Proposal generation failed';
          logger.error('[Step 3] Failure', { error: safeErrorMessage(err) });
          await prisma.analysis.update({
            where: { id: analysisId },
            data: { status: 'FAILED', errorMessage: errorMsg },
          });
          return { analysisId, status: 'failed', errorMessage: errorMsg };
        }
      } else {
        logger.info('[Step 3] Skipped: fit score below threshold', { score: fitResult!.score });
      }

      // Mark Analysis as COMPLETED
      await prisma.analysis.update({
        where: { id: analysisId },
        data: { status: 'COMPLETED', errorMessage: null },
      });
      logger.info('ProposalPilot completed successfully', { analysisId });

      return { analysisId, status: 'completed' };
    } catch (err) {
      const errorMsg = safeErrorMessage(err);
      logger.error('Pipeline failure', { analysisId, error: errorMsg });
      await prisma.analysis.update({
        where: { id: analysisId },
        data: { status: 'FAILED', errorMessage: errorMsg },
      });
      return { analysisId, status: 'failed', errorMessage: errorMsg };
    }
  }

  return { runProposalPilot };
}
