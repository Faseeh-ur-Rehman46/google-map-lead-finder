import { Worker, Job } from 'bullmq';
import { redisConnection } from '../config/redis.js';
import { QUEUE_NAMES } from '../queues/index.js';
import { prisma, EmailProvider, EmailDirection } from '@leadfinder/database';

export interface MailSyncJobData {
  organizationId: string;
}

export function startMailSyncWorker(): Worker {
  const worker = new Worker<MailSyncJobData>(
    QUEUE_NAMES.MAIL_SYNC,
    async (job: Job<MailSyncJobData>) => {
      const { organizationId } = job.data;

      const accounts = await prisma.emailAccount.findMany({
        where: {
          organizationId,
          provider: EmailProvider.GMAIL,
          isActive: true,
        },
        select: { id: true, emailAddress: true },
      });

      const activeThreads = await prisma.emailMessage.count({
        where: {
          organizationId,
          direction: EmailDirection.OUTBOUND,
          threadId: { not: null },
        },
      });

      console.log(
        `[Worker:MailSync] Org ${organizationId}: ${accounts.length} Gmail account(s), ${activeThreads} outbound thread(s) tracked.`
      );

      return {
        organizationId,
        gmailAccounts: accounts.length,
        trackedThreads: activeThreads,
      };
    },
    {
      connection: redisConnection,
      concurrency: 2,
    }
  );

  worker.on('failed', async (job, err) => {
    console.error(`[Worker:MailSync] Job ${job?.id} failed:`, err.message);
  });

  worker.on('error', (err) => {
    console.warn(`[Worker:MailSync] Connection warning: ${err.message}`);
  });

  return worker;
}
