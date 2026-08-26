import prisma from '../src/lib/prisma';

async function main() {
  const jobs = await prisma.job.findMany({
    orderBy: { createdAt: 'asc' },
  });
  console.log(JSON.stringify(jobs, null, 2));
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
