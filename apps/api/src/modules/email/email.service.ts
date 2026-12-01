import jwt from 'jsonwebtoken';
import {
  prisma,
  EmailProvider,
  EmailDraftStatus,
  EmailDirection,
  FollowUpStatus,
  LeadStatus,
  WebsiteStatus,
} from '@leadfinder/database';
import {
  ConnectSmtpAccountInput,
  GenerateEmailDraftInput,
  CreateEmailDraftInput,
  UpdateEmailDraftInput,
  SendEmailDraftInput,
  AddSuppressionInput,
  RecordInboundReplyInput,
} from '@leadfinder/shared';
import { classifyInboundMessage } from '../followups/followup.service.js';
import { env } from '../../config/env.js';
import { encryptJson, decryptJson } from '../../utils/crypto.util.js';
import {
  AppError,
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from '../../utils/errors.util.js';
import {
  GmailCredentials,
  IEmailTransportAdapter,
  SmtpCredentials,
} from './adapters/email-provider.interface.js';
import { GmailOAuthAdapter } from './adapters/gmail.adapter.js';
import { SmtpEmailAdapter } from './adapters/smtp.adapter.js';
import { aiService } from '../ai/ai.service.js';

interface GmailOAuthState {
  organizationId: string;
  userId: string;
  purpose: 'gmail_oauth';
}

export function extractDomainFromEmail(email: string): string {
  const parts = email.toLowerCase().trim().split('@');
  return parts.length === 2 ? parts[1] : '';
}

export function checkSuppressionMatch(
  toEmail: string,
  leadStatus: string,
  suppressions: Array<{ email?: string | null; domain?: string | null; reason: string }>
): { suppressed: boolean; reason?: string } {
  if (leadStatus === LeadStatus.DO_NOT_CONTACT) {
    return { suppressed: true, reason: 'Lead is marked as DO_NOT_CONTACT' };
  }

  const normalizedEmail = toEmail.toLowerCase().trim();
  const domain = extractDomainFromEmail(normalizedEmail);

  for (const sup of suppressions) {
    if (sup.email && sup.email.toLowerCase().trim() === normalizedEmail) {
      return { suppressed: true, reason: `Email ${normalizedEmail} is suppressed (${sup.reason})` };
    }
    if (sup.domain && domain && sup.domain.toLowerCase().trim() === domain) {
      return { suppressed: true, reason: `Domain ${domain} is suppressed (${sup.reason})` };
    }
  }

  return { suppressed: false };
}

export class EmailService {
  // ─── Integration Status (Safe, No Secrets Exposed) ────────────────────────
  async getIntegrationStatus(organizationId: string) {
    let accountsCount = 0;
    try {
      accountsCount = await prisma.emailAccount.count({
        where: { organizationId, isActive: true },
      });
    } catch {
      // Graceful fallback when DB offline
    }

    const aiConfigured = Boolean(
      process.env.OPENAI_API_KEY || env.OPENAI_API_KEY || process.env.GEMINI_API_KEY || env.GEMINI_API_KEY
    );
    const aiProviderLabel =
      process.env.OPENAI_API_KEY || env.OPENAI_API_KEY
        ? `OpenAI (${env.OPENAI_MODEL})`
        : process.env.GEMINI_API_KEY || env.GEMINI_API_KEY
        ? `Google Gemini (${env.GEMINI_MODEL})`
        : 'Not Configured';

    return {
      openai: {
        configured: aiConfigured,
        model: aiProviderLabel,
        setupHint: aiConfigured
          ? `Live AI connected via ${aiProviderLabel}`
          : 'Set GEMINI_API_KEY or OPENAI_API_KEY in .env to enable live AI draft generation',
      },
      gmailOAuth: {
        configured: GmailOAuthAdapter.isConfigured(),
        redirectUri: env.GMAIL_REDIRECT_URI,
        setupHint: GmailOAuthAdapter.isConfigured()
          ? 'Gmail OAuth 2.0 ready'
          : 'Set GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, and GMAIL_REDIRECT_URI in .env',
      },
      smtp: {
        configured: true,
        setupHint: 'Connect an SMTP relay host with encrypted API/app credentials',
      },
      activeAccountsCount: accountsCount,
    };
  }

  // ─── Email Accounts ───────────────────────────────────────────────────────
  async listAccounts(organizationId: string) {
    return prisma.emailAccount.findMany({
      where: { organizationId },
      select: {
        id: true,
        organizationId: true,
        userId: true,
        provider: true,
        emailAddress: true,
        displayName: true,
        isDefault: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async connectSmtpAccount(
    organizationId: string,
    userId: string,
    input: ConnectSmtpAccountInput
  ) {
    const credentials: SmtpCredentials = {
      host: input.host,
      port: input.port,
      secure: input.secure,
      username: input.username,
      authSecret: input.authSecret,
    };

    const credentialsEncrypted = encryptJson(credentials as unknown as Record<string, unknown>);

    return prisma.$transaction(async (tx) => {
      if (input.isDefault) {
        await tx.emailAccount.updateMany({
          where: { organizationId, isDefault: true },
          data: { isDefault: false },
        });
      }

      const account = await tx.emailAccount.create({
        data: {
          organizationId,
          userId,
          provider: EmailProvider.SMTP,
          emailAddress: input.emailAddress.toLowerCase(),
          displayName: input.displayName || input.emailAddress,
          credentialsEncrypted,
          isDefault: input.isDefault,
          isActive: true,
        },
        select: {
          id: true,
          provider: true,
          emailAddress: true,
          displayName: true,
          isDefault: true,
          isActive: true,
          createdAt: true,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          userId,
          action: 'EMAIL_ACCOUNT_CONNECTED',
          entityType: 'EmailAccount',
          entityId: account.id,
          details: { provider: 'SMTP', emailAddress: account.emailAddress, host: input.host },
        },
      });

      return account;
    });
  }

  getGmailAuthorizationUrl(organizationId: string, userId: string): { authUrl: string } {
    const state = jwt.sign(
      { organizationId, userId, purpose: 'gmail_oauth' } satisfies GmailOAuthState,
      env.JWT_SECRET,
      { expiresIn: '15m' }
    );
    const authUrl = GmailOAuthAdapter.buildAuthorizationUrl(state);
    return { authUrl };
  }

  async handleGmailOAuthCallback(code: string, stateToken: string) {
    let state: GmailOAuthState;
    try {
      state = jwt.verify(stateToken, env.JWT_SECRET) as GmailOAuthState;
      if (state.purpose !== 'gmail_oauth') {
        throw new Error('Invalid state purpose');
      }
    } catch {
      throw new BadRequestError('Invalid or expired OAuth state parameter');
    }

    const { credentials, emailAddress } = await GmailOAuthAdapter.exchangeCodeForTokens(code);
    const credentialsEncrypted = encryptJson(credentials as unknown as Record<string, unknown>);

    return prisma.$transaction(async (tx) => {
      const existing = await tx.emailAccount.findFirst({
        where: {
          organizationId: state.organizationId,
          provider: EmailProvider.GMAIL,
          emailAddress: emailAddress.toLowerCase(),
        },
      });

      const account = existing
        ? await tx.emailAccount.update({
            where: { id: existing.id },
            data: {
              credentialsEncrypted,
              isActive: true,
            },
            select: {
              id: true,
              provider: true,
              emailAddress: true,
              displayName: true,
              isDefault: true,
              isActive: true,
              createdAt: true,
            },
          })
        : await tx.emailAccount.create({
            data: {
              organizationId: state.organizationId,
              userId: state.userId,
              provider: EmailProvider.GMAIL,
              emailAddress: emailAddress.toLowerCase(),
              displayName: emailAddress,
              credentialsEncrypted,
              isDefault: true,
              isActive: true,
            },
            select: {
              id: true,
              provider: true,
              emailAddress: true,
              displayName: true,
              isDefault: true,
              isActive: true,
              createdAt: true,
            },
          });

      await tx.auditLog.create({
        data: {
          organizationId: state.organizationId,
          userId: state.userId,
          action: 'EMAIL_ACCOUNT_CONNECTED',
          entityType: 'EmailAccount',
          entityId: account.id,
          details: { provider: 'GMAIL', emailAddress: account.emailAddress },
        },
      });

      return account;
    });
  }

  async disconnectAccount(organizationId: string, accountId: string, userId: string) {
    const account = await prisma.emailAccount.findFirst({
      where: { id: accountId, organizationId },
    });

    if (!account) {
      throw new NotFoundError('Email account not found');
    }

    return prisma.$transaction(async (tx) => {
      await tx.emailAccount.delete({ where: { id: accountId } });

      await tx.auditLog.create({
        data: {
          organizationId,
          userId,
          action: 'EMAIL_ACCOUNT_DISCONNECTED',
          entityType: 'EmailAccount',
          entityId: accountId,
          details: { provider: account.provider, emailAddress: account.emailAddress },
        },
      });

      return { disconnected: true };
    });
  }

  // ─── Suppressions ─────────────────────────────────────────────────────────
  async listSuppressions(organizationId: string) {
    return prisma.suppression.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async addSuppression(organizationId: string, input: AddSuppressionInput, actorUserId?: string) {
    const normalizedEmail = input.email ? input.email.toLowerCase().trim() : null;
    const normalizedDomain = input.domain ? input.domain.toLowerCase().trim() : null;

    return prisma.$transaction(async (tx) => {
      const suppression = await tx.suppression.create({
        data: {
          organizationId,
          email: normalizedEmail,
          domain: normalizedDomain,
          reason: input.reason || 'UNSUBSCRIBED',
        },
      });

      // Automatically mark matching leads as DO_NOT_CONTACT and cancel pending follow-ups
      if (normalizedEmail) {
        const matchingContacts = await tx.leadContact.findMany({
          where: {
            email: { equals: normalizedEmail, mode: 'insensitive' },
            lead: { organizationId },
          },
          select: { leadId: true },
        });
        const leadIds = [...new Set(matchingContacts.map((c) => c.leadId))];
        if (leadIds.length > 0) {
          await tx.lead.updateMany({
            where: { id: { in: leadIds }, organizationId },
            data: { status: LeadStatus.DO_NOT_CONTACT },
          });
          await tx.followUp.updateMany({
            where: {
              organizationId,
              leadId: { in: leadIds },
              status: FollowUpStatus.PENDING,
            },
            data: {
              status: FollowUpStatus.CANCELLED,
              cancelReason: `SUPPRESSED_${suppression.reason}`,
            },
          });
        }
      }

      await tx.auditLog.create({
        data: {
          organizationId,
          userId: actorUserId || null,
          action: 'SUPPRESSION_ADDED',
          entityType: 'Suppression',
          entityId: suppression.id,
          details: { email: normalizedEmail, domain: normalizedDomain, reason: suppression.reason },
        },
      });

      return suppression;
    });
  }

  async removeSuppression(organizationId: string, suppressionId: string) {
    const existing = await prisma.suppression.findFirst({
      where: { id: suppressionId, organizationId },
    });
    if (!existing) {
      throw new NotFoundError('Suppression record not found');
    }
    await prisma.suppression.delete({ where: { id: suppressionId } });
    return { deleted: true };
  }

  async assertNotSuppressed(organizationId: string, toEmail: string, leadStatus: string) {
    const domain = extractDomainFromEmail(toEmail);
    const normalizedEmail = toEmail.toLowerCase().trim();

    const suppressions = await prisma.suppression.findMany({
      where: {
        organizationId,
        OR: [
          { email: { equals: normalizedEmail, mode: 'insensitive' } },
          ...(domain ? [{ domain: { equals: domain, mode: 'insensitive' as const } }] : []),
        ],
      },
      select: { email: true, domain: true, reason: true },
    });

    const result = checkSuppressionMatch(normalizedEmail, leadStatus, suppressions);
    if (result.suppressed) {
      throw new AppError(
        `Sending blocked by suppression policy: ${result.reason}`,
        403,
        'RECIPIENT_SUPPRESSED'
      );
    }
  }

  // ─── Email Drafts (Human Approval Enforced) ───────────────────────────────
  async listDrafts(organizationId: string, status?: EmailDraftStatus) {
    const where: any = { organizationId };
    if (status) where.status = status;

    return prisma.emailDraft.findMany({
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
            contacts: {
              where: { email: { not: null } },
              orderBy: { isPrimary: 'desc' },
              take: 1,
            },
          },
        },
        emailAccount: {
          select: { id: true, emailAddress: true, provider: true, displayName: true },
        },
        approvedBy: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async getDraftById(organizationId: string, draftId: string) {
    const draft = await prisma.emailDraft.findFirst({
      where: { id: draftId, organizationId },
      include: {
        lead: {
          include: {
            contacts: { orderBy: { isPrimary: 'desc' } },
            websiteChecks: { orderBy: { createdAt: 'desc' }, take: 1 },
          },
        },
        emailAccount: {
          select: { id: true, emailAddress: true, provider: true, displayName: true, isActive: true },
        },
        approvedBy: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
      },
    });

    if (!draft) {
      throw new NotFoundError('Email draft not found');
    }
    return draft;
  }

  async generateDraft(organizationId: string, actorUserId: string, input: GenerateEmailDraftInput) {
    const [lead, org] = await Promise.all([
      prisma.lead.findFirst({
        where: { id: input.leadId, organizationId },
        include: {
          contacts: { orderBy: { isPrimary: 'desc' } },
          websiteChecks: { orderBy: { createdAt: 'desc' }, take: 1 },
        },
      }),
      prisma.organization.findUnique({ where: { id: organizationId } }),
    ]);

    if (!lead) {
      throw new NotFoundError('Lead not found in this organization');
    }

    const latestCheck = lead.websiteChecks[0];
    const websiteStatus: WebsiteStatus =
      latestCheck?.status ||
      (lead.googleWebsite ? WebsiteStatus.UNVERIFIED : WebsiteStatus.VERIFIED_MISSING);

    const primaryContact = lead.contacts[0];
    const recipientEmail = input.recipientEmail || primaryContact?.email || undefined;

    const generated = await aiService.generatePersonalizedEmail({
      businessName: lead.businessName,
      category: lead.category,
      city: lead.city,
      state: lead.state,
      rating: lead.rating,
      reviewsCount: lead.reviewsCount,
      websiteStatus,
      currentWebsite: lead.verifiedWebsite || lead.googleWebsite,
      contactName: primaryContact?.name || null,
      senderOrgName: org?.name || 'LeadFinder',
      tone: input.tone,
      customInstructions: input.customInstructions,
      allowTemplateFallback: input.allowTemplateFallback,
    });

    return prisma.$transaction(async (tx) => {
      const draft = await tx.emailDraft.create({
        data: {
          organizationId,
          leadId: lead.id,
          emailAccountId: input.emailAccountId || null,
          subject: generated.subject,
          bodyHtml: generated.bodyHtml,
          bodyText: generated.bodyText,
          status: EmailDraftStatus.DRAFT,
          metadata: {
            recipientEmail: recipientEmail || null,
            generationMode: generated.mode,
            model: generated.model,
            tone: input.tone,
          },
        },
        include: {
          lead: {
            select: { id: true, businessName: true, category: true, city: true, priority: true },
          },
        },
      });

      await tx.leadActivity.create({
        data: {
          organizationId,
          leadId: lead.id,
          actorId: actorUserId,
          type: 'EMAIL_DRAFT_CREATED',
          description: `Generated outreach draft "${draft.subject}" (${generated.mode})`,
          metadata: { draftId: draft.id, mode: generated.mode, model: generated.model },
        },
      });

      return draft;
    });
  }

  async createManualDraft(
    organizationId: string,
    actorUserId: string,
    input: CreateEmailDraftInput
  ) {
    const lead = await prisma.lead.findFirst({
      where: { id: input.leadId, organizationId },
    });
    if (!lead) {
      throw new NotFoundError('Lead not found in this organization');
    }

    return prisma.$transaction(async (tx) => {
      const draft = await tx.emailDraft.create({
        data: {
          organizationId,
          leadId: lead.id,
          emailAccountId: input.emailAccountId || null,
          subject: input.subject,
          bodyHtml: input.bodyHtml,
          bodyText: input.bodyText,
          status: EmailDraftStatus.DRAFT,
          metadata: {
            recipientEmail: input.recipientEmail || null,
            generationMode: 'manual',
          },
        },
      });

      await tx.leadActivity.create({
        data: {
          organizationId,
          leadId: lead.id,
          actorId: actorUserId,
          type: 'EMAIL_DRAFT_CREATED',
          description: `Created manual outreach draft "${draft.subject}"`,
          metadata: { draftId: draft.id, mode: 'manual' },
        },
      });

      return draft;
    });
  }

  async updateDraft(organizationId: string, draftId: string, input: UpdateEmailDraftInput) {
    const existing = await this.getDraftById(organizationId, draftId);

    if (existing.status === EmailDraftStatus.SENT) {
      throw new BadRequestError('Cannot edit an email draft that has already been sent');
    }

    const existingMeta = (existing.metadata as Record<string, unknown>) || {};
    const updatedMeta =
      input.recipientEmail !== undefined
        ? { ...existingMeta, recipientEmail: input.recipientEmail }
        : existingMeta;

    // Any content edit resets APPROVED status back to DRAFT so a human re-approves the final text
    const contentEdited =
      input.subject !== undefined || input.bodyHtml !== undefined || input.bodyText !== undefined;

    return prisma.emailDraft.update({
      where: { id: draftId },
      data: {
        subject: input.subject ?? existing.subject,
        bodyHtml: input.bodyHtml ?? existing.bodyHtml,
        bodyText: input.bodyText ?? existing.bodyText,
        emailAccountId:
          input.emailAccountId !== undefined ? input.emailAccountId : existing.emailAccountId,
        metadata: updatedMeta as any,
        ...(contentEdited && existing.status === EmailDraftStatus.APPROVED
          ? { status: EmailDraftStatus.DRAFT, approvedById: null, approvedAt: null }
          : {}),
      },
    });
  }

  async approveDraft(organizationId: string, draftId: string, approverUserId: string) {
    const existing = await this.getDraftById(organizationId, draftId);

    if (existing.status === EmailDraftStatus.SENT) {
      throw new BadRequestError('Draft has already been sent');
    }

    return prisma.$transaction(async (tx) => {
      const updated = await tx.emailDraft.update({
        where: { id: draftId },
        data: {
          status: EmailDraftStatus.APPROVED,
          approvedById: approverUserId,
          approvedAt: new Date(),
        },
        include: {
          approvedBy: {
            select: { id: true, firstName: true, lastName: true, email: true },
          },
        },
      });

      await tx.leadActivity.create({
        data: {
          organizationId,
          leadId: existing.leadId,
          actorId: approverUserId,
          type: 'EMAIL_DRAFT_APPROVED',
          description: `Human-approved outreach draft "${existing.subject}"`,
          metadata: { draftId },
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          userId: approverUserId,
          action: 'EMAIL_DRAFT_APPROVED',
          entityType: 'EmailDraft',
          entityId: draftId,
          details: { leadId: existing.leadId, subject: existing.subject },
        },
      });

      return updated;
    });
  }

  async rejectDraft(organizationId: string, draftId: string, actorUserId: string) {
    const existing = await this.getDraftById(organizationId, draftId);

    if (existing.status === EmailDraftStatus.SENT) {
      throw new BadRequestError('Cannot reject a draft that has already been sent');
    }

    return prisma.$transaction(async (tx) => {
      const updated = await tx.emailDraft.update({
        where: { id: draftId },
        data: {
          status: EmailDraftStatus.REJECTED,
          approvedById: null,
          approvedAt: null,
        },
      });

      await tx.leadActivity.create({
        data: {
          organizationId,
          leadId: existing.leadId,
          actorId: actorUserId,
          type: 'EMAIL_DRAFT_REJECTED',
          description: `Rejected outreach draft "${existing.subject}"`,
          metadata: { draftId },
        },
      });

      return updated;
    });
  }

  async deleteDraft(organizationId: string, draftId: string) {
    const existing = await this.getDraftById(organizationId, draftId);
    if (existing.status === EmailDraftStatus.SENT) {
      throw new BadRequestError('Sent email drafts cannot be deleted for audit compliance');
    }
    await prisma.emailDraft.delete({ where: { id: draftId } });
    return { deleted: true };
  }

  // ─── Sending Approved Drafts ──────────────────────────────────────────────
  private buildTransportAdapter(account: {
    id: string;
    provider: EmailProvider;
    credentialsEncrypted: string;
  }): IEmailTransportAdapter {
    if (account.provider === EmailProvider.GMAIL) {
      const creds = decryptJson<GmailCredentials>(account.credentialsEncrypted);
      return new GmailOAuthAdapter(creds, async (updated) => {
        await prisma.emailAccount.update({
          where: { id: account.id },
          data: {
            credentialsEncrypted: encryptJson(updated as unknown as Record<string, unknown>),
          },
        });
      });
    }

    const smtpCreds = decryptJson<SmtpCredentials>(account.credentialsEncrypted);
    return new SmtpEmailAdapter(smtpCreds);
  }

  async sendApprovedDraft(
    organizationId: string,
    draftId: string,
    actorUserId: string,
    input: SendEmailDraftInput = {},
    customAdapter?: IEmailTransportAdapter
  ) {
    const draft = await this.getDraftById(organizationId, draftId);

    // STRICT HUMAN-IN-THE-LOOP APPROVAL ENFORCEMENT
    if (draft.status === EmailDraftStatus.SENT) {
      throw new AppError('This draft has already been sent', 409, 'DRAFT_ALREADY_SENT');
    }
    if (draft.status !== EmailDraftStatus.APPROVED || !draft.approvedById) {
      throw new ForbiddenError(
        'Human approval is mandatory before sending. Approve this draft first via POST /api/v1/email/drafts/:id/approve.'
      );
    }

    const draftMeta = (draft.metadata as Record<string, any>) || {};
    const primaryContactEmail = draft.lead.contacts.find((c) => Boolean(c.email))?.email;
    const toEmail = input.toEmail || draftMeta.recipientEmail || primaryContactEmail;

    if (!toEmail) {
      throw new BadRequestError(
        'No recipient email found for this lead. Add a contact email or provide toEmail when sending.'
      );
    }

    // STRICT SUPPRESSION & DO-NOT-CONTACT ENFORCEMENT
    await this.assertNotSuppressed(organizationId, toEmail, draft.lead.status);

    // Resolve sending EmailAccount
    const targetAccountId = input.emailAccountId || draft.emailAccountId;
    const emailAccount = targetAccountId
      ? await prisma.emailAccount.findFirst({
          where: { id: targetAccountId, organizationId, isActive: true },
        })
      : await prisma.emailAccount.findFirst({
          where: { organizationId, isActive: true },
          orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
        });

    if (!emailAccount) {
      throw new AppError(
        'No active email account connected. Connect a Gmail OAuth 2.0 or SMTP account in Integrations first.',
        422,
        'NO_EMAIL_ACCOUNT_CONNECTED'
      );
    }

    const adapter = customAdapter || this.buildTransportAdapter(emailAccount);

    const sendResult = await adapter.sendEmail({
      fromEmail: emailAccount.emailAddress,
      fromName: emailAccount.displayName || undefined,
      toEmail,
      subject: draft.subject,
      bodyHtml: draft.bodyHtml,
      bodyText: draft.bodyText,
      replyTo: emailAccount.emailAddress,
    });

    const sentAt = new Date();

    return prisma.$transaction(async (tx) => {
      await tx.emailDraft.update({
        where: { id: draft.id },
        data: {
          status: EmailDraftStatus.SENT,
          emailAccountId: emailAccount.id,
        },
      });

      const message = await tx.emailMessage.create({
        data: {
          organizationId,
          leadId: draft.leadId,
          emailDraftId: draft.id,
          emailAccountId: emailAccount.id,
          messageId: sendResult.messageId,
          threadId: sendResult.threadId || sendResult.messageId,
          direction: EmailDirection.OUTBOUND,
          fromEmail: emailAccount.emailAddress,
          toEmail,
          subject: draft.subject,
          bodyHtml: draft.bodyHtml,
          bodyText: draft.bodyText,
          sentAt,
        },
      });

      // Transition lead to CONTACTED if still NEW or QUALIFIED
      if (draft.lead.status === LeadStatus.NEW || draft.lead.status === LeadStatus.QUALIFIED) {
        await tx.lead.update({
          where: { id: draft.leadId },
          data: { status: LeadStatus.CONTACTED },
        });
      }

      await tx.leadActivity.create({
        data: {
          organizationId,
          leadId: draft.leadId,
          actorId: actorUserId,
          type: 'EMAIL_SENT',
          description: `Sent approved email "${draft.subject}" to ${toEmail} via ${emailAccount.provider}`,
          metadata: {
            draftId: draft.id,
            messageId: sendResult.messageId,
            threadId: sendResult.threadId,
            provider: emailAccount.provider,
          },
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          userId: actorUserId,
          action: 'EMAIL_SENT',
          entityType: 'EmailMessage',
          entityId: message.id,
          details: {
            draftId: draft.id,
            leadId: draft.leadId,
            toEmail,
            provider: emailAccount.provider,
          },
        },
      });

      return { message, providerResult: sendResult };
    });
  }

  // ─── Email Messages & Thread History ──────────────────────────────────────
  async listMessages(organizationId: string, leadId?: string) {
    const where: any = { organizationId };
    if (leadId) where.leadId = leadId;

    return prisma.emailMessage.findMany({
      where,
      include: {
        lead: {
          select: { id: true, businessName: true, category: true, city: true },
        },
        emailAccount: {
          select: { id: true, emailAddress: true, provider: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  // ─── Reply Synchronization & Opt-Out / Bounce Handling ────────────────────
  async recordInboundReply(
    organizationId: string,
    input: RecordInboundReplyInput,
    emailAccountId?: string
  ) {
    const classification = classifyInboundMessage(input.fromEmail, input.subject, input.bodyText);

    // Resolve matching lead & outbound thread
    let targetLeadId = input.leadId;
    let resolvedAccountId = emailAccountId;
    let latestOutboundId: string | undefined;

    if (input.threadId) {
      const outbound = await prisma.emailMessage.findFirst({
        where: {
          organizationId,
          threadId: input.threadId,
          direction: EmailDirection.OUTBOUND,
        },
        orderBy: { createdAt: 'desc' },
      });
      if (outbound) {
        targetLeadId = targetLeadId || outbound.leadId;
        resolvedAccountId = resolvedAccountId || outbound.emailAccountId;
        latestOutboundId = outbound.id;
      }
    }

    if (!targetLeadId) {
      const contact = await prisma.leadContact.findFirst({
        where: {
          email: { equals: input.fromEmail, mode: 'insensitive' },
          lead: { organizationId },
        },
      });
      if (contact) {
        targetLeadId = contact.leadId;
      }
    }

    if (!targetLeadId) {
      throw new NotFoundError('Could not match inbound message to any lead in this organization');
    }

    if (!resolvedAccountId) {
      const defaultAcc = await prisma.emailAccount.findFirst({
        where: { organizationId, isActive: true },
        orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
      });
      if (!defaultAcc) {
        throw new BadRequestError('No active email account found to associate inbound message');
      }
      resolvedAccountId = defaultAcc.id;
    }

    const now = new Date();

    return prisma.$transaction(async (tx) => {
      const inboundMessage = await tx.emailMessage.create({
        data: {
          organizationId,
          leadId: targetLeadId!,
          emailAccountId: resolvedAccountId!,
          messageId: input.messageId || `inbound-${Date.now().toString(36)}`,
          threadId: input.threadId || null,
          direction: EmailDirection.INBOUND,
          fromEmail: input.fromEmail.toLowerCase(),
          toEmail: (input.toEmail || 'inbox').toLowerCase(),
          subject: input.subject,
          bodyText: input.bodyText,
          bodyHtml: input.bodyHtml || `<p>${input.bodyText.replace(/\n/g, '<br />')}</p>`,
          repliedAt: classification === 'REPLY' ? now : null,
          bouncedAt: classification === 'BOUNCE' ? now : null,
        },
      });

      // Stamp outbound message if matched
      if (latestOutboundId) {
        await tx.emailMessage.update({
          where: { id: latestOutboundId },
          data:
            classification === 'BOUNCE'
              ? { bouncedAt: now }
              : { repliedAt: now },
        });
      }

      // Cancel all PENDING follow-ups for this lead immediately
      const cancelReason =
        classification === 'OPT_OUT'
          ? 'RECIPIENT_OPTED_OUT'
          : classification === 'BOUNCE'
          ? 'EMAIL_BOUNCED'
          : 'RECIPIENT_REPLIED';

      const cancelled = await tx.followUp.updateMany({
        where: {
          organizationId,
          leadId: targetLeadId!,
          status: FollowUpStatus.PENDING,
        },
        data: {
          status: FollowUpStatus.CANCELLED,
          cancelReason,
        },
      });

      if (classification === 'OPT_OUT' || classification === 'BOUNCE') {
        await tx.suppression.create({
          data: {
            organizationId,
            email: input.fromEmail.toLowerCase(),
            reason: classification === 'OPT_OUT' ? 'UNSUBSCRIBED' : 'BOUNCED',
          },
        });

        await tx.lead.update({
          where: { id: targetLeadId! },
          data: { status: LeadStatus.DO_NOT_CONTACT },
        });
      } else {
        const currentLead = await tx.lead.findUnique({ where: { id: targetLeadId! } });
        if (
          currentLead &&
          ![LeadStatus.MEETING, LeadStatus.PROPOSAL, LeadStatus.WON, LeadStatus.DO_NOT_CONTACT].includes(
            currentLead.status as any
          )
        ) {
          await tx.lead.update({
            where: { id: targetLeadId! },
            data: { status: LeadStatus.INTERESTED },
          });
        }
      }

      await tx.leadActivity.create({
        data: {
          organizationId,
          leadId: targetLeadId!,
          type:
            classification === 'OPT_OUT'
              ? 'RECIPIENT_UNSUBSCRIBED'
              : classification === 'BOUNCE'
              ? 'EMAIL_BOUNCED'
              : 'EMAIL_REPLY_RECEIVED',
          description: `Inbound ${classification.toLowerCase()} from ${input.fromEmail}. Cancelled ${cancelled.count} pending follow-up(s).`,
          metadata: {
            inboundMessageId: inboundMessage.id,
            classification,
            cancelledFollowUps: cancelled.count,
          },
        },
      });

      return {
        inboundMessage,
        classification,
        cancelledFollowUps: cancelled.count,
      };
    });
  }

  async syncGmailReplies(organizationId: string) {
    const gmailAccounts = await prisma.emailAccount.findMany({
      where: {
        organizationId,
        provider: EmailProvider.GMAIL,
        isActive: true,
      },
    });

    if (gmailAccounts.length === 0) {
      return {
        accountsChecked: 0,
        threadsChecked: 0,
        newRepliesRecorded: 0,
        message: 'No active Gmail OAuth accounts connected for reply synchronization.',
      };
    }

    let threadsChecked = 0;
    let newRepliesRecorded = 0;

    for (const account of gmailAccounts) {
      const creds = decryptJson<GmailCredentials>(account.credentialsEncrypted);
      const adapter = new GmailOAuthAdapter(creds, async (updated) => {
        await prisma.emailAccount.update({
          where: { id: account.id },
          data: {
            credentialsEncrypted: encryptJson(updated as unknown as Record<string, unknown>),
          },
        });
      });

      const outboundThreads = await prisma.emailMessage.findMany({
        where: {
          organizationId,
          emailAccountId: account.id,
          direction: EmailDirection.OUTBOUND,
          threadId: { not: null },
        },
        select: { threadId: true, leadId: true },
        distinct: ['threadId'],
        take: 50,
      });

      for (const item of outboundThreads) {
        if (!item.threadId) continue;
        threadsChecked++;

        const threadMessages = await adapter.fetchThreadMessages(item.threadId);
        for (const msg of threadMessages) {
          // Skip messages sent from our own connected Gmail address
          if (msg.from.toLowerCase().includes(account.emailAddress.toLowerCase())) {
            continue;
          }

          // Deduplicate by messageId
          const alreadySynced = await prisma.emailMessage.findFirst({
            where: { organizationId, messageId: msg.messageId },
            select: { id: true },
          });
          if (alreadySynced) continue;

          // Extract email address from "Name <email@domain.com>" header
          const emailMatch = msg.from.match(/<([^>]+)>/);
          const senderEmail = (emailMatch ? emailMatch[1] : msg.from).trim();

          if (!senderEmail.includes('@')) continue;

          await this.recordInboundReply(
            organizationId,
            {
              leadId: item.leadId,
              threadId: item.threadId,
              fromEmail: senderEmail,
              toEmail: account.emailAddress,
              subject: msg.subject || '(No Subject)',
              bodyText: msg.bodyText || msg.snippet || '(Empty body)',
              messageId: msg.messageId,
            },
            account.id
          );
          newRepliesRecorded++;
        }
      }
    }

    return {
      accountsChecked: gmailAccounts.length,
      threadsChecked,
      newRepliesRecorded,
    };
  }
}

export const emailService = new EmailService();
