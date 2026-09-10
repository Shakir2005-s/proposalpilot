
import 'dotenv/config';
import { fetchMockJobs } from './mockJobsApi';
import prisma from '../lib/prisma';
import { z } from 'zod';
import type { Job as PrismaJob } from '@prisma/client';
import type { Prisma } from '@prisma/client';

const JobSchema = z.object({
  title: z.string().min(1),
  description: z.string().min(1),
  clientName: z.string().min(1),
  source: z.string().min(1),
});

type JobInput = z.infer<typeof JobSchema>;

function normalize(job: JobInput): JobInput {
  return {
    title: job.title.trim(),
    description: job.description.trim(),
    clientName: job.clientName.trim(),
    source: job.source.trim().toLowerCase(),
  };
}

export type IngestionStats = {
  fetched: number;
  valid: number;
  invalid: number;
  duplicates: number;
  inserted: number;
  errors: number;
};

export async function runJobIngestion(): Promise<{ inserted: PrismaJob[]; stats: IngestionStats }> {
  console.info('Starting job ingestion');

  const records = fetchMockJobs();
  const stats: IngestionStats = { fetched: records.length, valid: 0, invalid: 0, duplicates: 0, inserted: 0, errors: 0 };
  const inserted: PrismaJob[] = [];

  for (const rec of records) {
    const parsed = JobSchema.safeParse(rec);
    if (!parsed.success) {
      stats.invalid += 1;
      console.warn('Skipped invalid record:', { title: rec.title ?? null, clientName: rec.clientName ?? null, errors: parsed.error.format() });
      continue;
    }

    stats.valid += 1;
    const jobData = normalize(parsed.data);

    try {
      // Use direct create and rely on DB unique constraint to ensure correctness across concurrent workers.
      const created = await prisma.job.create({ data: jobData as Prisma.JobCreateInput });
      inserted.push(created as PrismaJob);
      stats.inserted += 1;
      console.info('Inserted job', { id: created.id, title: created.title, clientName: created.clientName });
    } catch (err: unknown) {
      // Distinguish unique constraint (duplicate) from other DB errors.
      if (err && typeof err === 'object' && 'code' in err) {
        const e = err as Prisma.PrismaClientKnownRequestError;
        if (e.code === 'P2002') {
          stats.duplicates += 1;
          console.info('Duplicate detected by DB constraint, skipping', { title: jobData.title, clientName: jobData.clientName });
          continue;
        }
      }

      // For unexpected DB errors, fail fast — these are infrastructure issues.
      stats.errors += 1;
      console.error('Unexpected error during insert, aborting ingestion', err);
      throw err;
    }
  }

  console.info('Ingestion completed', { inserted: stats.inserted, invalid: stats.invalid, duplicates: stats.duplicates, errors: stats.errors });
  return { inserted, stats };
}

if (require.main === module) {
  (async () => {
    try {
      const result = await runJobIngestion();
      console.info(`Ingestion finished: inserted=${result.stats.inserted}, valid=${result.stats.valid}, invalid=${result.stats.invalid}, duplicates=${result.stats.duplicates}, errors=${result.stats.errors}`);
    } catch (err) {
      console.error('Job ingestion worker failed', err);
      process.exitCode = 1;
    } finally {
      await prisma.$disconnect();
    }
  })();
}
