import prisma from '../lib/prisma';

export async function getUser(userId: string) {
  return prisma.user.findUnique({ where: { id: userId } });
}

export async function getJob(jobId: string) {
  return prisma.job.findUnique({ where: { id: jobId } });
}

export async function getUserPortfolioProjects(userId: string) {
  return prisma.portfolioProject.findMany({ where: { userId } });
}

export async function createAnalysis(userId: string, jobId: string) {
  return prisma.analysis.create({
    data: {
      userId,
      jobId,
      status: 'RUNNING',
      errorMessage: null,
    },
  });
}

export async function updateAnalysisStatus(
  analysisId: string,
  status: string,
  errorMessage: string | null = null
) {
  return prisma.analysis.update({
    where: { id: analysisId },
    data: { status, errorMessage },
  });
}
