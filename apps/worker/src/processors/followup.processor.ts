import { Worker, Job } from 'bullmq';
import { redisConnection } from '../config/redis.js';
import { QUEUE_NAMES } from '../queues/index.js';
import {
  prisma,
  FollowUpStatus,
  EmailDirection,
  EmailDraftStatus,
  LeadStatus,
} from '@leadfinder/database';

export interface FollowUpJobData {
  organizationId: string;
}

export function startFollowUpWorker(): Worker {
  const worker = new Worker<FollowUpJobData>(
    QUEUE_NAMES.FOLLOWUP,
    async (job: Job<FollowUpJobData>) => {
      const { organizationId } = job.data;
      const now = new Date();

      const dueItems = await prisma.followUp.findMany({
        where: {
          organizationId,
          status: FollowUpStatus.PENDING,
          scheduledAt: { lte: now },
        },
        include: {
          lead: {
            include: {
              contacts: { orderBy: { isPrimary: 'desc' } },
            },
          },
        },
        take: 50,
      });

      const suppressions = await prisma.suppression.findMany({
        where: { organizationId },
        select: { email: true, domain: true },
      });
      const suppressedEmails = new Set(
        suppressions.filter((s) => s.email).map((s) => s.email!.toLowerCase())
      );
      const suppressedDomains = new Set(
        suppressions.filter((s) => s.domain).map((s) => s.domain!.toLowerCase())
      );

      let cancelled = 0;
      let draftsQueued = 0;

      for (const item of dueItems) {
        const primaryEmail = (item.lead.contacts.find((c) => Boolean(c.email))?.email || '').toLowerCase();
        const domain = primaryEmail.includes('@') ? primaryEmail.split('@')[1] : '';

        const hasReply = await prisma.emailMessage.findFirst({
          where: { organizationId, leadId: item.leadId, direction: EmailDirection.INBOUND },
          select: { id: true },
        });

        const isSuppressed =
          item.lead.status === LeadStatus.DO_NOT_CONTACT ||
          (primaryEmail && suppressedEmails.has(primaryEmail)) ||
          (domain && suppressedDomains.has(domain));

        if (hasReply || isSuppressed) {
          await prisma.followUp.updateMany({
            where: { organizationId, leadId: item.leadId, status: FollowUpStatus.PENDING },
            data: {
              status: FollowUpStatus.CANCELLED,
              cancelReason: hasReply ? 'RECIPIENT_REPLIED' : 'SUPPRESSED',
            },
          });
          cancelled++;
          continue;
        }

        // Strict human-in-the-loop rule: queue DRAFT for human approval, never send automatically
        if (!item.emailDraftId) {
          await prisma.$transaction(async (tx) => {
            const subject = `Following up — ${item.lead.businessName}`;
            const bodyText = `Hi ${item.lead.contacts[0]?.name || `${item.lead.businessName} team`},\n\nWanted to briefly follow up on my previous message regarding ${item.lead.businessName}'s website. Let me know if you'd like to review a quick concept.\n\nReply "unsubscribe" anytime if you'd prefer not to hear from us.\n\nBest,\nLeadFinder`;
            const draft = await tx.emailDraft.create({
              data: {
                organizationId,
                leadId: item.leadId,
                subject,
                bodyText,
                bodyHtml: bodyText
                  .split('\n\n')
                  .map((p) => `<p>${p.replace(/\n/g, '<br />')}</p>`)
                  .join('\n'),
                status: EmailDraftStatus.DRAFT,
                metadata: {
                  recipientEmail: primaryEmail || null,
                  followUpId: item.id,
                  stepNumber: item.stepNumber,
                  generationMode: 'worker_followup_draft',
                },
              },
            });

            await tx.followUp.update({
              where: { id: item.id },
              data: { emailDraftId: draft.id },
            });
          });
          draftsQueued++;
        }
      }

      return { organizationId, evaluated: dueItems.length, cancelled, draftsQueued };
    },
    {
      connection: redisConnection,
      concurrency: 3,
    }
  );

  worker.on('failed', async (job, err) => {
    console.error(`[Worker:FollowUp] Dead-letter failure on job ${job?.id}:`, err.message);
    if (job && job.attemptsMade >= (job.opts.attempts || 3)) {
      try {
        await prisma.auditLog.create({
          data: {
            organizationId: job.data.organizationId,
            action: 'WORKER_DEAD_LETTER',
            entityType: 'FollowUpQueue',
            entityId: job.id || null,
            details: { error: err.message, attemptsMade: job.attemptsMade },
          },
        });
      } catch {
        // Ignore audit failures when DB offline
      }
    }
  });

  worker.on('error', (err) => {
    console.warn(`[Worker:FollowUp] Connection warning: ${err.message}`);
  });

  return worker;
}
