import { Router } from 'express';
import { getJobs, getJobById, getLatestAnalysis } from '../controllers/jobs.controller';
import { authenticate } from '../auth/auth.middleware';

const router = Router();

router.get('/', getJobs);
router.get('/:id', getJobById);
router.get('/:id/analysis', authenticate, getLatestAnalysis);

export default router;
