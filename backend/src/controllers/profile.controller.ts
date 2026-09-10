import { Request, Response, NextFunction } from 'express';
import prisma from '../lib/prisma';
import { validateUuid } from '../utils/validation';

function getUserId(req: Request): string | null {
  // Legacy routes: userId from URL param
  if (req.params.id && validateUuid(req.params.id)) {
    return req.params.id;
  }
  // /me routes: userId from authenticated user
  if (req.user) {
    return req.user.userId;
  }
  return null;
}

function isValidUrl(value: string): boolean {
  if (!value) return true;
  try {
    new URL(value);
    return true;
  } catch {
    return false;
  }
}

// GET /profile/me/skills or GET /profile/:id/skills
export async function getUserSkills(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(400).json({ error: 'Invalid user id' });
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Ownership check: authenticated user can only access their own data
    if (req.user && req.user.userId !== userId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const skills = await prisma.skill.findMany({
      where: { userId },
      orderBy: { name: 'asc' },
    });
    res.json(skills);
  } catch (err) {
    next(err);
  }
}

// POST /profile/me/skills or POST /profile/:id/skills
export async function createUserSkill(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(400).json({ error: 'Invalid user id' });
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (req.user && req.user.userId !== userId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const { name } = req.body || {};
    if (typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Skill name is required' });
    }

    const trimmed = name.trim();
    const existing = await prisma.skill.findFirst({
      where: { userId, name: trimmed },
    });
    if (existing) {
      return res.status(409).json({ error: 'Skill already exists' });
    }

    const skill = await prisma.skill.create({
      data: { userId, name: trimmed },
    });
    res.status(201).json(skill);
  } catch (err) {
    next(err);
  }
}

// DELETE /profile/me/skills/:skillId or DELETE /profile/:id/skills/:skillId
export async function deleteUserSkill(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(400).json({ error: 'Invalid user id' });
    }

    const { skillId } = req.params;
    if (!validateUuid(skillId)) {
      return res.status(400).json({ error: 'Invalid skill id' });
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (req.user && req.user.userId !== userId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const skill = await prisma.skill.findUnique({ where: { id: skillId } });
    if (!skill || skill.userId !== userId) {
      return res.status(404).json({ error: 'Skill not found' });
    }

    await prisma.skill.delete({ where: { id: skillId } });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}

// GET /profile/me/portfolio-projects or GET /profile/:id/portfolio-projects
export async function getUserPortfolioProjects(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(400).json({ error: 'Invalid user id' });
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (req.user && req.user.userId !== userId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const projects = await prisma.portfolioProject.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
    res.json(projects);
  } catch (err) {
    next(err);
  }
}

// POST /profile/me/portfolio-projects or POST /profile/:id/portfolio-projects
export async function createUserPortfolioProject(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(400).json({ error: 'Invalid user id' });
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (req.user && req.user.userId !== userId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const { title, description, url } = req.body || {};
    if (typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ error: 'Project title is required' });
    }
    if (typeof url !== 'undefined' && url !== null && typeof url !== 'string') {
      return res.status(400).json({ error: 'Project URL must be a string' });
    }
    const trimmedUrl = typeof url === 'string' ? url.trim() : '';
    if (trimmedUrl && !isValidUrl(trimmedUrl)) {
      return res.status(400).json({ error: 'Project URL is invalid' });
    }

    const project = await prisma.portfolioProject.create({
      data: {
        userId,
        title: title.trim(),
        description: typeof description === 'string' ? description.trim() : '',
        url: trimmedUrl,
      },
    });
    res.status(201).json(project);
  } catch (err) {
    next(err);
  }
}

// PUT /profile/me/portfolio-projects/:projectId or PUT /profile/:id/portfolio-projects/:projectId
export async function updateUserPortfolioProject(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(400).json({ error: 'Invalid user id' });
    }

    const { projectId } = req.params;
    if (!validateUuid(projectId)) {
      return res.status(400).json({ error: 'Invalid project id' });
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (req.user && req.user.userId !== userId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const { title, description, url } = req.body || {};
    const existing = await prisma.portfolioProject.findUnique({ where: { id: projectId } });
    if (!existing || existing.userId !== userId) {
      return res.status(404).json({ error: 'Portfolio project not found' });
    }
    if (typeof title !== 'undefined' && (typeof title !== 'string' || !title.trim())) {
      return res.status(400).json({ error: 'Project title is required' });
    }
    if (typeof url !== 'undefined' && url !== null && typeof url !== 'string') {
      return res.status(400).json({ error: 'Project URL must be a string' });
    }
    const nextUrl = typeof url === 'string' ? url.trim() : existing.url;
    if (nextUrl && !isValidUrl(nextUrl)) {
      return res.status(400).json({ error: 'Project URL is invalid' });
    }

    const updated = await prisma.portfolioProject.update({
      where: { id: projectId },
      data: {
        title: typeof title === 'string' ? title.trim() : existing.title,
        description: typeof description === 'string' ? description.trim() : existing.description,
        url: nextUrl,
      },
    });
    res.json(updated);
  } catch (err) {
    next(err);
  }
}

// DELETE /profile/me/portfolio-projects/:projectId or DELETE /profile/:id/portfolio-projects/:projectId
export async function deleteUserPortfolioProject(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(400).json({ error: 'Invalid user id' });
    }

    const { projectId } = req.params;
    if (!validateUuid(projectId)) {
      return res.status(400).json({ error: 'Invalid project id' });
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (req.user && req.user.userId !== userId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const project = await prisma.portfolioProject.findUnique({ where: { id: projectId } });
    if (!project || project.userId !== userId) {
      return res.status(404).json({ error: 'Portfolio project not found' });
    }

    await prisma.portfolioProject.delete({ where: { id: projectId } });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}
