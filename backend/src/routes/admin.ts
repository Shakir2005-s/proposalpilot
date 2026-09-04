import { Router } from 'express';
import { createJob, updateJob, deleteJob } from '../controllers/admin.controller';
import { authenticate, authorizeRoles } from '../auth/auth.middleware';

const router = Router();

router.post('/jobs', authenticate, authorizeRoles('ADMIN'), createJob);
router.put('/jobs/:id', authenticate, authorizeRoles('ADMIN'), updateJob);
router.delete('/jobs/:id', authenticate, authorizeRoles('ADMIN'), deleteJob);

export default router;
