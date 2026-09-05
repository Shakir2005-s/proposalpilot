import prisma from '../lib/prisma';

export const DEFAULT_PAGE = 1;
export const DEFAULT_LIMIT = 10;
export const MAX_LIMIT = 50;

export async function getJobs(page: number = DEFAULT_PAGE, limit: number = DEFAULT_LIMIT) {
  const skip = (page - 1) * limit;
  const [jobs, total] = await prisma.$transaction([
    prisma.job.findMany({ skip, take: limit }),
    prisma.job.count(),
  ]);
  return {
    jobs,
    total,
    page,
    totalPages: Math.ceil(total / limit),
  };
}

export async function getJobById(id: string) {
  return prisma.job.findUnique({ where: { id } });
}