import { Router } from 'express';
import { emailController } from './email.controller.js';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { validateBody } from '../../middlewares/validation.middleware.js';
import {
  connectSmtpAccountSchema,
  generateEmailDraftSchema,
  createEmailDraftSchema,
  updateEmailDraftSchema,
  sendEmailDraftSchema,
  addSuppressionSchema,
  recordInboundReplySchema,
} from '@leadfinder/shared';

const router = Router();

// Public OAuth callback (authenticated via signed state JWT)
router.get('/oauth/google/callback', (req, res, next) =>
  emailController.handleGmailCallback(req, res, next)
);

// All remaining routes require JWT auth
router.use(requireAuth);

// Integration status
router.get('/status', (req, res, next) => emailController.getStatus(req, res, next));

// Email Accounts
router.get('/accounts', (req, res, next) => emailController.listAccounts(req, res, next));
router.post('/accounts/smtp', validateBody(connectSmtpAccountSchema), (req, res, next) =>
  emailController.connectSmtp(req, res, next)
);
router.get('/oauth/google/url', (req, res, next) =>
  emailController.getGmailOAuthUrl(req, res, next)
);
router.delete('/accounts/:id', (req, res, next) =>
  emailController.disconnectAccount(req, res, next)
);

// Email Drafts (Human Approval Flow)
router.get('/drafts', (req, res, next) => emailController.listDrafts(req, res, next));
router.post('/drafts/generate', validateBody(generateEmailDraftSchema), (req, res, next) =>
  emailController.generateDraft(req, res, next)
);
router.post('/drafts', validateBody(createEmailDraftSchema), (req, res, next) =>
  emailController.createDraft(req, res, next)
);
router.get('/drafts/:id', (req, res, next) => emailController.getDraft(req, res, next));
router.patch('/drafts/:id', validateBody(updateEmailDraftSchema), (req, res, next) =>
  emailController.updateDraft(req, res, next)
);
router.post('/drafts/:id/approve', (req, res, next) =>
  emailController.approveDraft(req, res, next)
);
router.post('/drafts/:id/reject', (req, res, next) => emailController.rejectDraft(req, res, next));
router.post('/drafts/:id/send', validateBody(sendEmailDraftSchema), (req, res, next) =>
  emailController.sendDraft(req, res, next)
);
router.delete('/drafts/:id', (req, res, next) => emailController.deleteDraft(req, res, next));

// Sent / Thread History & Reply Synchronization
router.get('/messages', (req, res, next) => emailController.listMessages(req, res, next));
router.post('/sync-replies', (req, res, next) => emailController.syncReplies(req, res, next));
router.post('/inbound', validateBody(recordInboundReplySchema), (req, res, next) =>
  emailController.recordInbound(req, res, next)
);

// Suppressions & Opt-Outs
router.get('/suppressions', (req, res, next) => emailController.listSuppressions(req, res, next));
router.post('/suppressions', validateBody(addSuppressionSchema), (req, res, next) =>
  emailController.addSuppression(req, res, next)
);
router.delete('/suppressions/:id', (req, res, next) =>
  emailController.removeSuppression(req, res, next)
);

export const emailRoutes = router;
