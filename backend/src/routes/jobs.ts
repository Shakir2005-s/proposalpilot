import { Router } from 'express';
import { getJobs, getJobById, getLatestAnalysis } from '../controllers/jobs.controller';

const router = Router();

router.get('/', getJobs);
router.get('/:id', getJobById);
router.get('/:id/analysis', getLatestAnalysis);

export default router;
