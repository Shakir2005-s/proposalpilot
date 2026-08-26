import { Router } from 'express';
import { analyzeJob } from '../controllers/analysis.controller';
import rateLimiter from '../middleware/rateLimiter';

const router = Router();

router.post('/:id/analyze', rateLimiter, analyzeJob);

export default router;
