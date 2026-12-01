import { createQueue, QUEUE_NAMES } from '../queues/index.js';
import { prisma } from '@leadfinder/database';

/**
 * Registers idempotent repeatable jobs for active organizations:
 * - Follow-up queue evaluation every 15 minutes
 * - Gmail reply synchronization every 10 minutes
 */
export async function registerScheduledAutomations() {
  const followUpQueue = createQueue(QUEUE_NAMES.FOLLOWUP);
  const mailSyncQueue = createQueue(QUEUE_NAMES.MAIL_SYNC);

  try {
    const organizations = await prisma.organization.findMany({
      select: { id: true },
      take: 100,
    });

    for (const org of organizations) {
      await followUpQueue.add(
        'evaluate-due-followups',
        { organizationId: org.id },
        {
          jobId: `followup-cron-${org.id}`,
          repeat: { pattern: '*/15 * * * *' },
        }
      );

      await mailSyncQueue.add(
        'sync-gmail-replies',
        { organizationId: org.id },
        {
          jobId: `mailsync-cron-${org.id}`,
          repeat: { pattern: '*/10 * * * *' },
        }
      );
    }

    console.log(
      `[Scheduler] Registered repeatable follow-up & reply-sync jobs for ${organizations.length} organization(s).`
    );
  } catch (err: any) {
    console.warn(`[Scheduler] Deferred repeatable job registration: ${err.message}`);
  } finally {
    await followUpQueue.close();
    await mailSyncQueue.close();
  }
}
