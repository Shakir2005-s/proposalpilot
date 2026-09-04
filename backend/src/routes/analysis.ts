import { Router } from 'express';
import { analyzeJob } from '../controllers/analysis.controller';
import rateLimiter from '../middleware/rateLimiter';
import { authenticate } from '../auth/auth.middleware';

const router = Router();

router.post('/:id/analyze', authenticate, rateLimiter, analyzeJob);

export default router;
