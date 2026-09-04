import { Request, Response, NextFunction } from 'express';
import prisma from '../lib/prisma';

// POST /admin/jobs - Create a job (admin only)
export async function createJob(req: Request, res: Response, next: NextFunction) {
  try {
    const { title, description, clientName, source } = req.body || {};

    if (typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ error: 'Job title is required' });
    }
    if (typeof description !== 'string' || !description.trim()) {
      return res.status(400).json({ error: 'Job description is required' });
    }
    if (typeof clientName !== 'string' || !clientName.trim()) {
      return res.status(400).json({ error: 'Client name is required' });
    }
    if (typeof source !== 'string' || !source.trim()) {
      return res.status(400).json({ error: 'Source is required' });
    }

    const job = await prisma.job.create({
      data: {
        title: title.trim(),
        description: description.trim(),
        clientName: clientName.trim(),
        source: source.trim(),
      },
    });

    res.status(201).json(job);
  } catch (err) {
    next(err);
  }
}

// PUT /admin/jobs/:id - Update a job (admin only)
export async function updateJob(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const { title, description, clientName, source } = req.body || {};

    const existing = await prisma.job.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: 'Job not found' });
    }

    const data: Record<string, string> = {};
    if (typeof title === 'string' && title.trim()) data.title = title.trim();
    if (typeof description === 'string' && description.trim()) data.description = description.trim();
    if (typeof clientName === 'string' && clientName.trim()) data.clientName = clientName.trim();
    if (typeof source === 'string' && source.trim()) data.source = source.trim();

    if (Object.keys(data).length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }

    const updated = await prisma.job.update({ where: { id }, data });
    res.json(updated);
  } catch (err) {
    next(err);
  }
}

// DELETE /admin/jobs/:id - Delete a job (admin only)
export async function deleteJob(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;

    const existing = await prisma.job.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: 'Job not found' });
    }

    await prisma.job.delete({ where: { id } });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}
