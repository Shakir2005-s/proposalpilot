import { Request, Response, NextFunction } from 'express';
import prisma from '../lib/prisma';
import { validateUuid } from '../utils/validation';

async function ensureUserExists(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  return Boolean(user);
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

// GET /users/:id/skills
export async function getUserSkills(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    if (!validateUuid(id)) {
      return res.status(400).json({ error: 'Invalid user id' });
    }
    if (!(await ensureUserExists(id))) {
      return res.status(404).json({ error: 'User not found' });
    }

    const skills = await prisma.skill.findMany({
      where: { userId: id },
      orderBy: { name: 'asc' },
    });
    res.json(skills);
  } catch (err) {
    next(err);
  }
}

// POST /users/:id/skills
export async function createUserSkill(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const { name } = req.body || {};

    if (!validateUuid(id)) {
      return res.status(400).json({ error: 'Invalid user id' });
    }
    if (!(await ensureUserExists(id))) {
      return res.status(404).json({ error: 'User not found' });
    }
    if (typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Skill name is required' });
    }

    const trimmed = name.trim();
    const existing = await prisma.skill.findFirst({
      where: { userId: id, name: trimmed },
    });
    if (existing) {
      return res.status(409).json({ error: 'Skill already exists' });
    }

    const skill = await prisma.skill.create({
      data: { userId: id, name: trimmed },
    });
    res.status(201).json(skill);
  } catch (err) {
    next(err);
  }
}

// DELETE /users/:id/skills/:skillId
export async function deleteUserSkill(req: Request, res: Response, next: NextFunction) {
  try {
    const { id, skillId } = req.params;
    if (!validateUuid(id) || !validateUuid(skillId)) {
      return res.status(400).json({ error: 'Invalid user id or skill id' });
    }
    if (!(await ensureUserExists(id))) {
      return res.status(404).json({ error: 'User not found' });
    }

    const skill = await prisma.skill.findUnique({ where: { id: skillId } });
    if (!skill || skill.userId !== id) {
      return res.status(404).json({ error: 'Skill not found' });
    }

    await prisma.skill.delete({ where: { id: skillId } });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}

// GET /users/:id/portfolio-projects
export async function getUserPortfolioProjects(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    if (!validateUuid(id)) {
      return res.status(400).json({ error: 'Invalid user id' });
    }
    if (!(await ensureUserExists(id))) {
      return res.status(404).json({ error: 'User not found' });
    }

    const projects = await prisma.portfolioProject.findMany({
      where: { userId: id },
      orderBy: { createdAt: 'desc' },
    });
    res.json(projects);
  } catch (err) {
    next(err);
  }
}

// POST /users/:id/portfolio-projects
export async function createUserPortfolioProject(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const { title, description, url } = req.body || {};

    if (!validateUuid(id)) {
      return res.status(400).json({ error: 'Invalid user id' });
    }
    if (!(await ensureUserExists(id))) {
      return res.status(404).json({ error: 'User not found' });
    }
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
        userId: id,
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

// PUT /users/:id/portfolio-projects/:projectId
export async function updateUserPortfolioProject(req: Request, res: Response, next: NextFunction) {
  try {
    const { id, projectId } = req.params;
    const { title, description, url } = req.body || {};

    if (!validateUuid(id) || !validateUuid(projectId)) {
      return res.status(400).json({ error: 'Invalid user id or project id' });
    }
    if (!(await ensureUserExists(id))) {
      return res.status(404).json({ error: 'User not found' });
    }

    const existing = await prisma.portfolioProject.findUnique({ where: { id: projectId } });
    if (!existing || existing.userId !== id) {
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

// DELETE /users/:id/portfolio-projects/:projectId
export async function deleteUserPortfolioProject(req: Request, res: Response, next: NextFunction) {
  try {
    const { id, projectId } = req.params;
    if (!validateUuid(id) || !validateUuid(projectId)) {
      return res.status(400).json({ error: 'Invalid user id or project id' });
    }
    if (!(await ensureUserExists(id))) {
      return res.status(404).json({ error: 'User not found' });
    }

    const project = await prisma.portfolioProject.findUnique({ where: { id: projectId } });
    if (!project || project.userId !== id) {
      return res.status(404).json({ error: 'Portfolio project not found' });
    }

    await prisma.portfolioProject.delete({ where: { id: projectId } });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}
