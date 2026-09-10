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

const router = Router();

router.get('/:id/skills', getUserSkills);
router.post('/:id/skills', createUserSkill);
router.delete('/:id/skills/:skillId', deleteUserSkill);

router.get('/:id/portfolio-projects', getUserPortfolioProjects);
router.post('/:id/portfolio-projects', createUserPortfolioProject);
router.put('/:id/portfolio-projects/:projectId', updateUserPortfolioProject);
router.delete('/:id/portfolio-projects/:projectId', deleteUserPortfolioProject);

export default router;
