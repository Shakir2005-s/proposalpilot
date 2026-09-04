import { Request, Response, NextFunction } from 'express';
import { validateUuid } from '../utils/validation';
import { runProposalPilot } from '../composition/proposalPilot';

export async function analyzeJob(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;

    if (!validateUuid(id)) {
      return res.status(400).json({ error: 'Invalid job id' });
    }

    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const userId = req.user.userId;

    const result = await runProposalPilot(id, userId);

    if (result.status === 'failed') {
      if (result.errorMessage === 'User not found' || result.errorMessage === 'Job not found') {
        return res.status(404).json({ error: result.errorMessage });
      }
      return res.status(500).json({
        analysisId: result.analysisId || null,
        status: 'FAILED',
        error: result.errorMessage || 'Workflow failed',
      });
    }

    return res.json({
      analysisId: result.analysisId,
      status: 'COMPLETED',
    });
  } catch (err) {
    next(err);
  }
}
