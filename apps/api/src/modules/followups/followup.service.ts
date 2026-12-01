import {
  prisma,
  FollowUpStatus,
  LeadStatus,
  EmailDirection,
  EmailDraftStatus,
} from '@leadfinder/database';
import { ScheduleFollowUpsInput, DEFAULT_FOLLOWUP_DAYS } from '@leadfinder/shared';
import { BadRequestError, NotFoundError } from '../../utils/errors.util.js';
import { checkSuppressionMatch } from '../email/email.service.js';

const OPT_OUT_PATTERNS = [
  /\bunsubscribe\b/i,
  /\bopt[\s-]?out\b/i,
  /\bremove me\b/i,
  /\bstop emailing\b/i,
  /\bdo not contact\b/i,
  /\btake me off\b/i,
];

const BOUNCE_SENDER_PATTERNS = [
  /mailer-daemon@/i,
  /postmaster@/i,
  /mail-daemon@/i,
];

const BOUNCE_CONTENT_PATTERNS = [
  /delivery status notification/i,
  /address not found/i,
  /undeliverable/i,
  /550\s+5\.1\.1/i,
  /mailbox unavailable/i,
  /user unknown/i,
];

export function computeFollowUpDates(
  baseDate: Date = new Date(),
  intervalsDays: readonly number[] = DEFAULT_FOLLOWUP_DAYS
): Array<{ stepNumber: number; dayOffset: number; scheduledAt: Date }> {
  const uniqueSorted = [...new Set(intervalsDays)].sort((a, b) => a - b);
  return uniqueSorted.map((dayOffset, index) => {
    const scheduledAt = new Date(baseDate.getTime() + dayOffset * 24 * 60 * 60 * 1000);
    return {
      stepNumber: index + 1,
      dayOffset,
      scheduledAt,
    };
  });
}

export function classifyInboundMessage(
  fromEmail: string,
  subject: string,
  bodyText: string
): 'OPT_OUT' | 'BOUNCE' | 'REPLY' {
  const combined = `${subject}\n${bodyText}`;

  if (
    BOUNCE_SENDER_PATTERNS.some((p) => p.test(fromEmail)) ||
    BOUNCE_CONTENT_PATTERNS.some((p) => p.test(combined))
  ) {
    return 'BOUNCE';
  }

  if (OPT_OUT_PATTERNS.some((p) => p.test(combined))) {
    return 'OPT_OUT';
  }

  return 'REPLY';
}

export class FollowUpService {
  async listFollowUps(organizationId: string, status?: FollowUpStatus, leadId?: string) {
    const where: any = { organizationId };
    if (status) where.status = status;
    if (leadId) where.leadId = leadId;

    return prisma.followUp.findMany({
      where,
      include: {
        lead: {
          select: {
            id: true,
            businessName: true,
            category: true,
            city: true,
            status: true,
            priority: true,
            totalScore: true,
          },
        },
        emailDraft: {
          select: { id: true, subject: true, status: true },
        },
      },
      orderBy: [{ scheduledAt: 'asc' }, { stepNumber: 'asc' }],
      take: 100,
    });
  }

  async scheduleCadence(
    organizationId: string,
    actorUserId: string,
    input: ScheduleFollowUpsInput
  ) {
    const lead = await prisma.lead.findFirst({
      where: { id: input.leadId, organizationId },
    });

    if (!lead) {
      throw new NotFoundError('Lead not found in this organization');
    }

    if (lead.status === LeadStatus.DO_NOT_CONTACT) {
      throw new BadRequestError('Cannot schedule follow-ups for a DO_NOT_CONTACT lead');
    }

    const baseDate = input.baseDate ? new Date(input.baseDate) : new Date();
    const schedule = computeFollowUpDates(baseDate, input.intervalsDays);

    return prisma.$transaction(async (tx) => {
      const created = [];
      for (const item of schedule) {
        const fu = await tx.followUp.create({
          data: {
            organizationId,
            leadId: lead.id,
            emailDraftId: input.emailDraftId || null,
            scheduledAt: item.scheduledAt,
            stepNumber: item.stepNumber,
            status: FollowUpStatus.PENDING,
          },
          include: {
            lead: { select: { id: true, businessName: true, city: true } },
          },
        });
        created.push(fu);
      }

      await tx.leadActivity.create({
        data: {
          organizationId,
          leadId: lead.id,
          actorId: actorUserId,
          type: 'FOLLOWUPS_SCHEDULED',
          description: `Scheduled ${created.length} follow-up touchpoints (Days: ${schedule
            .map((s) => s.dayOffset)
            .join(', ')})`,
          metadata: { intervalsDays: schedule.map((s) => s.dayOffset) },
        },
      });

      return created;
    });
  }

  async cancelFollowUp(
    organizationId: string,
    followUpId: string,
    reason: string,
    actorUserId?: string
  ) {
    const existing = await prisma.followUp.findFirst({
      where: { id: followUpId, organizationId },
    });

    if (!existing) {
      throw new NotFoundError('Follow-up not found');
    }

    if (existing.status !== FollowUpStatus.PENDING) {
      throw new BadRequestError(`Cannot cancel follow-up in status ${existing.status}`);
    }

    return prisma.$transaction(async (tx) => {
      const updated = await tx.followUp.update({
        where: { id: followUpId },
        data: {
          status: FollowUpStatus.CANCELLED,
          cancelReason: reason,
        },
      });

      await tx.leadActivity.create({
        data: {
          organizationId,
          leadId: existing.leadId,
          actorId: actorUserId || null,
          type: 'FOLLOWUP_CANCELLED',
          description: `Cancelled follow-up step ${existing.stepNumber} (${reason})`,
          metadata: { followUpId, reason },
        },
      });

      return updated;
    });
  }

  async cancelPendingForLead(
    organizationId: string,
    leadId: string,
    reason: string,
    actorUserId?: string
  ) {
    return prisma.$transaction(async (tx) => {
      const result = await tx.followUp.updateMany({
        where: {
          organizationId,
          leadId,
          status: FollowUpStatus.PENDING,
        },
        data: {
          status: FollowUpStatus.CANCELLED,
          cancelReason: reason,
        },
      });

      if (result.count > 0) {
        await tx.leadActivity.create({
          data: {
            organizationId,
            leadId,
            actorId: actorUserId || null,
            type: 'FOLLOWUPS_AUTO_CANCELLED',
            description: `Automatically cancelled ${result.count} pending follow-up(s): ${reason}`,
            metadata: { cancelledCount: result.count, reason },
          },
        });
      }

      return { cancelledCount: result.count };
    });
  }

  /**
   * Evaluates due follow-ups. Per strict human-in-the-loop rules, never auto-sends
   * unapproved outreach: either auto-cancels if lead replied/opted-out, or queues
   * an unapproved follow-up EmailDraft for human approval.
   */
  async processDueFollowUps(organizationId: string) {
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
      select: { email: true, domain: true, reason: true },
    });

    let cancelledCount = 0;
    let draftsQueued = 0;

    for (const item of dueItems) {
      const primaryEmail = item.lead.contacts.find((c) => Boolean(c.email))?.email || '';

      // 1. Check for existing inbound reply
      const hasReply = await prisma.emailMessage.findFirst({
        where: {
          organizationId,
          leadId: item.leadId,
          direction: EmailDirection.INBOUND,
        },
        select: { id: true },
      });

      if (hasReply) {
        await this.cancelPendingForLead(organizationId, item.leadId, 'RECIPIENT_REPLIED');
        cancelledCount++;
        continue;
      }

      // 2. Check suppression / DO_NOT_CONTACT
      const supCheck = checkSuppressionMatch(primaryEmail, item.lead.status, suppressions);
      if (supCheck.suppressed) {
        await this.cancelPendingForLead(
          organizationId,
          item.leadId,
          supCheck.reason || 'SUPPRESSED'
        );
        cancelledCount++;
        continue;
      }

      // 3. Prepare human-approval follow-up draft if not already attached
      if (!item.emailDraftId) {
        await prisma.$transaction(async (tx) => {
          const subject = `Following up — ${item.lead.businessName}`;
          const bodyText = `Hi ${item.lead.contacts[0]?.name || `${item.lead.businessName} team`},\n\nJust floating this to the top of your inbox in case my previous note was buried. Would you be open to a quick 10-minute chat this week about upgrading ${item.lead.businessName}'s online presence?\n\nIf now isn't a good time or you'd prefer not to hear from us, just reply and I'll remove you right away.\n\nBest regards,\nLeadFinder Team`;
          const bodyHtml = bodyText
            .split('\n\n')
            .map((p) => `<p>${p.replace(/\n/g, '<br />')}</p>`)
            .join('\n');

          const draft = await tx.emailDraft.create({
            data: {
              organizationId,
              leadId: item.leadId,
              subject,
              bodyText,
              bodyHtml,
              status: EmailDraftStatus.DRAFT,
              metadata: {
                recipientEmail: primaryEmail || null,
                followUpId: item.id,
                stepNumber: item.stepNumber,
                generationMode: 'followup_queue_draft',
              },
            },
          });

          await tx.followUp.update({
            where: { id: item.id },
            data: { emailDraftId: draft.id },
          });

          if (item.lead.status === LeadStatus.CONTACTED) {
            await tx.lead.update({
              where: { id: item.leadId },
              data: { status: LeadStatus.FOLLOW_UP },
            });
          }

          await tx.leadActivity.create({
            data: {
              organizationId,
              leadId: item.leadId,
              type: 'FOLLOWUP_DRAFT_READY',
              description: `Follow-up step ${item.stepNumber} draft queued for human approval`,
              metadata: { followUpId: item.id, draftId: draft.id },
            },
          });
        });

        draftsQueued++;
      }
    }

    return {
      evaluated: dueItems.length,
      cancelledCount,
      draftsQueued,
    };
  }
}

export const followUpService = new FollowUpService();
