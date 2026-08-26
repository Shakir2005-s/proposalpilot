import prisma from '../lib/prisma';

export async function analyzeJobStub(jobId: string) {
  const job = await prisma.job.findUnique({ where: { id: jobId } });
  if (!job) return null;

  return {
    status: 'stubbed',
    jobId: jobId,
    message: 'agent pipeline not yet implemented',
  } as const;
}
