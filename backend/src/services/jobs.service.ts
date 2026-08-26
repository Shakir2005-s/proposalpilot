import prisma from '../lib/prisma';

export async function getJobs() {
  return prisma.job.findMany();
}

export async function getJobById(id: string) {
  return prisma.job.findUnique({ where: { id } });
}
