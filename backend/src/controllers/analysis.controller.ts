import { Request, Response, NextFunction } from 'express';
import { validateUuid } from '../utils/validation';
import { runProposalPilot } from '../composition/proposalPilot';

export async function analyzeJob(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const { userId } = req.body || {};

    // Validate job UUID
    if (!validateUuid(id)) {
      return res.status(400).json({ error: 'Invalid job id' });
    }

    // Validate userId UUID
    if (!userId || typeof userId !== 'string' || !validateUuid(userId)) {
      return res.status(400).json({ error: 'Invalid or missing userId' });
    }

    // Run the proposal pilot workflow (validates user+job, creates Analysis, runs pipeline)
    const result = await runProposalPilot(id, userId);

    if (result.status === 'failed') {
      if (result.errorMessage === 'User not found' || result.errorMessage === 'Job not found') {
        return res.status(404).json({ error: result.errorMessage });
      }
      // Workflow failure — return analysis info with the error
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
