import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as jobsService from '../services/jobs.service';
import { validateUuid } from '../utils/validation';
import prisma from '../lib/prisma';

const getJobsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(jobsService.DEFAULT_PAGE),
  limit: z.coerce.number().int().min(1).max(jobsService.MAX_LIMIT).default(jobsService.DEFAULT_LIMIT),
});

export async function getJobs(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = getJobsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      const message = parsed.error.errors[0]?.message || 'Validation failed';
      return res.status(400).json({ error: message });
    }

    const { page, limit } = parsed.data;
    const jobs = await jobsService.getJobs(page, limit);
    res.json(jobs);
  } catch (err) {
    next(err);
  }
}

export async function getJobById(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    if (!validateUuid(id)) {
      return res.status(400).json({ error: 'Invalid job id' });
    }

    const job = await jobsService.getJobById(id);
    if (!job) {
      return res.status(404).json({ error: 'Not Found' });
    }

    res.json(job);
  } catch (err) {
    next(err);
  }
}

export async function getLatestAnalysis(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    if (!validateUuid(id)) {
      return res.status(400).json({ error: 'Invalid job id' });
    }

    const job = await jobsService.getJobById(id);
    if (!job) {
      return res.status(404).json({ error: 'Not Found' });
    }

    const whereClause: Record<string, string> = { jobId: id };

    // If authenticated, only return the user's own analysis
    if (req.user) {
      whereClause.userId = req.user.userId;
    }

    const analysis = await prisma.analysis.findFirst({
      where: whereClause,
      orderBy: { createdAt: 'desc' },
      include: {
        research: true,
        fitAssessment: true,
        proposals: true,
        analysisMatches: {
          include: { portfolioProject: true },
        },
      },
    });

    if (!analysis) {
      return res.status(404).json({ error: 'No analysis found for this job' });
    }

    const proposals = Array.isArray(analysis.proposals) ? analysis.proposals : [];

    const analysisWithLegacyProposal = {
      ...analysis,
      proposal: proposals[0] ?? (analysis as any).proposal ?? null,
      proposals,
    };

    res.json(analysisWithLegacyProposal);
  } catch (err) {
    next(err);
  }
}
