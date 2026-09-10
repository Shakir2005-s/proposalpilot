import { Router } from 'express';
import {
  getUserSkills,
  createUserSkill,
  deleteUserSkill,
  getUserPortfolioProjects,
  createUserPortfolioProject,
  updateUserPortfolioProject,
  deleteUserPortfolioProject,
} from '../controllers/profile.controller';
import { authenticate } from '../auth/auth.middleware';

const router = Router();

// Authenticated /me endpoints
router.get('/me/skills', authenticate, getUserSkills);
router.post('/me/skills', authenticate, createUserSkill);
router.delete('/me/skills/:skillId', authenticate, deleteUserSkill);

router.get('/me/portfolio-projects', authenticate, getUserPortfolioProjects);
router.post('/me/portfolio-projects', authenticate, createUserPortfolioProject);
router.put('/me/portfolio-projects/:projectId', authenticate, updateUserPortfolioProject);
router.delete('/me/portfolio-projects/:projectId', authenticate, deleteUserPortfolioProject);

// Legacy endpoints (deprecated, kept for backward compatibility)
router.get('/:id/skills', authenticate, getUserSkills);
router.post('/:id/skills', authenticate, createUserSkill);
router.delete('/:id/skills/:skillId', authenticate, deleteUserSkill);

router.get('/:id/portfolio-projects', authenticate, getUserPortfolioProjects);
router.post('/:id/portfolio-projects', authenticate, createUserPortfolioProject);
router.put('/:id/portfolio-projects/:projectId', authenticate, updateUserPortfolioProject);
router.delete('/:id/portfolio-projects/:projectId', authenticate, deleteUserPortfolioProject);

export default router;
