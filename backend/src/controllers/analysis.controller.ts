import { Request, Response, NextFunction } from 'express';
import { validateUuid } from '../utils/validation';
import * as analysisService from '../services/analysis.service';
import runProposalPilot from '../agents/supervisor';

export async function analyzeJob(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    // For now, the new agent pipeline supports a seeded mock job 'mock-job-1'.
    // If the incoming id matches that seeded job, run the agent pipeline and
    // return the generated result immediately (bypass UUID validation).
    if (id === 'mock-job-1') {
      const result = await runProposalPilot(id);
      return res.json({ status: 'ok', data: result });
    }

    if (!validateUuid(id)) {
      return res.status(400).json({ error: 'Invalid job id' });
    }

    const result = await analysisService.analyzeJobStub(id);
    if (!result) {
      return res.status(404).json({ error: 'Not Found' });
    }

    return res.json(result);
  } catch (err) {
    next(err);
  }
}
