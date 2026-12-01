import { Request, Response, NextFunction } from 'express';
import { emailService } from './email.service.js';
import { sendSuccess } from '../../utils/response.util.js';
import { env } from '../../config/env.js';
import { EmailDraftStatus } from '@leadfinder/database';

export class EmailController {
  // Status
  async getStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const status = await emailService.getIntegrationStatus(req.organizationId!);
      return sendSuccess(res, status);
    } catch (error) {
      next(error);
    }
  }

  // Accounts
  async listAccounts(req: Request, res: Response, next: NextFunction) {
    try {
      const accounts = await emailService.listAccounts(req.organizationId!);
      return sendSuccess(res, accounts);
    } catch (error) {
      next(error);
    }
  }

  async connectSmtp(req: Request, res: Response, next: NextFunction) {
    try {
      const account = await emailService.connectSmtpAccount(
        req.organizationId!,
        req.user!.userId,
        req.body
      );
      return sendSuccess(res, account, 'SMTP account connected with encrypted credentials', 201);
    } catch (error) {
      next(error);
    }
  }

  async getGmailOAuthUrl(req: Request, res: Response, next: NextFunction) {
    try {
      const result = emailService.getGmailAuthorizationUrl(req.organizationId!, req.user!.userId);
      return sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  }

  async handleGmailCallback(req: Request, res: Response, next: NextFunction) {
    try {
      const code = String(req.query.code || '');
      const state = String(req.query.state || '');
      if (!code || !state) {
        return res.redirect(`${env.APP_URL}/integrations?gmail=error&reason=missing_params`);
      }

      await emailService.handleGmailOAuthCallback(code, state);
      return res.redirect(`${env.APP_URL}/integrations?gmail=connected`);
    } catch (error) {
      next(error);
    }
  }

  async disconnectAccount(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await emailService.disconnectAccount(
        req.organizationId!,
        req.params.id,
        req.user!.userId
      );
      return sendSuccess(res, result, 'Email account disconnected');
    } catch (error) {
      next(error);
    }
  }

  // Drafts
  async listDrafts(req: Request, res: Response, next: NextFunction) {
    try {
      const status = req.query.status as EmailDraftStatus | undefined;
      const drafts = await emailService.listDrafts(req.organizationId!, status);
      return sendSuccess(res, drafts);
    } catch (error) {
      next(error);
    }
  }

  async getDraft(req: Request, res: Response, next: NextFunction) {
    try {
      const draft = await emailService.getDraftById(req.organizationId!, req.params.id);
      return sendSuccess(res, draft);
    } catch (error) {
      next(error);
    }
  }

  async generateDraft(req: Request, res: Response, next: NextFunction) {
    try {
      const draft = await emailService.generateDraft(
        req.organizationId!,
        req.user!.userId,
        req.body
      );
      return sendSuccess(res, draft, 'Email draft generated and queued for human review', 201);
    } catch (error) {
      next(error);
    }
  }

  async createDraft(req: Request, res: Response, next: NextFunction) {
    try {
      const draft = await emailService.createManualDraft(
        req.organizationId!,
        req.user!.userId,
        req.body
      );
      return sendSuccess(res, draft, 'Email draft created', 201);
    } catch (error) {
      next(error);
    }
  }

  async updateDraft(req: Request, res: Response, next: NextFunction) {
    try {
      const draft = await emailService.updateDraft(req.organizationId!, req.params.id, req.body);
      return sendSuccess(res, draft, 'Email draft updated');
    } catch (error) {
      next(error);
    }
  }

  async approveDraft(req: Request, res: Response, next: NextFunction) {
    try {
      const draft = await emailService.approveDraft(
        req.organizationId!,
        req.params.id,
        req.user!.userId
      );
      return sendSuccess(res, draft, 'Email draft approved for sending');
    } catch (error) {
      next(error);
    }
  }

  async rejectDraft(req: Request, res: Response, next: NextFunction) {
    try {
      const draft = await emailService.rejectDraft(
        req.organizationId!,
        req.params.id,
        req.user!.userId
      );
      return sendSuccess(res, draft, 'Email draft rejected');
    } catch (error) {
      next(error);
    }
  }

  async deleteDraft(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await emailService.deleteDraft(req.organizationId!, req.params.id);
      return sendSuccess(res, result, 'Email draft deleted');
    } catch (error) {
      next(error);
    }
  }

  async sendDraft(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await emailService.sendApprovedDraft(
        req.organizationId!,
        req.params.id,
        req.user!.userId,
        req.body
      );
      return sendSuccess(res, result, 'Approved email sent successfully');
    } catch (error) {
      next(error);
    }
  }

  // Messages
  async listMessages(req: Request, res: Response, next: NextFunction) {
    try {
      const leadId = req.query.leadId as string | undefined;
      const messages = await emailService.listMessages(req.organizationId!, leadId);
      return sendSuccess(res, messages);
    } catch (error) {
      next(error);
    }
  }

  // Suppressions
  async listSuppressions(req: Request, res: Response, next: NextFunction) {
    try {
      const suppressions = await emailService.listSuppressions(req.organizationId!);
      return sendSuccess(res, suppressions);
    } catch (error) {
      next(error);
    }
  }

  async addSuppression(req: Request, res: Response, next: NextFunction) {
    try {
      const suppression = await emailService.addSuppression(
        req.organizationId!,
        req.body,
        req.user!.userId
      );
      return sendSuccess(res, suppression, 'Suppression added', 201);
    } catch (error) {
      next(error);
    }
  }

  async removeSuppression(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await emailService.removeSuppression(req.organizationId!, req.params.id);
      return sendSuccess(res, result, 'Suppression removed');
    } catch (error) {
      next(error);
    }
  }

  // Reply Sync & Inbound Processing
  async syncReplies(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await emailService.syncGmailReplies(req.organizationId!);
      return sendSuccess(res, result, 'Reply synchronization completed');
    } catch (error) {
      next(error);
    }
  }

  async recordInbound(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await emailService.recordInboundReply(req.organizationId!, req.body);
      return sendSuccess(res, result, 'Inbound message processed', 201);
    } catch (error) {
      next(error);
    }
  }
}

export const emailController = new EmailController();
