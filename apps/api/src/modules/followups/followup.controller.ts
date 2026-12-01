import { Request, Response, NextFunction } from 'express';
import { followUpService } from './followup.service.js';
import { sendSuccess } from '../../utils/response.util.js';
import { FollowUpStatus } from '@leadfinder/database';

export class FollowUpController {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const status = req.query.status as FollowUpStatus | undefined;
      const leadId = req.query.leadId as string | undefined;
      const followUps = await followUpService.listFollowUps(req.organizationId!, status, leadId);
      return sendSuccess(res, followUps);
    } catch (error) {
      next(error);
    }
  }

  async schedule(req: Request, res: Response, next: NextFunction) {
    try {
      const items = await followUpService.scheduleCadence(
        req.organizationId!,
        req.user!.userId,
        req.body
      );
      return sendSuccess(res, items, 'Follow-up sequence scheduled', 201);
    } catch (error) {
      next(error);
    }
  }

  async cancel(req: Request, res: Response, next: NextFunction) {
    try {
      const updated = await followUpService.cancelFollowUp(
        req.organizationId!,
        req.params.id,
        req.body.reason || 'MANUAL_CANCEL',
        req.user!.userId
      );
      return sendSuccess(res, updated, 'Follow-up cancelled');
    } catch (error) {
      next(error);
    }
  }

  async processDue(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await followUpService.processDueFollowUps(req.organizationId!);
      return sendSuccess(res, result, 'Due follow-ups processed');
    } catch (error) {
      next(error);
    }
  }
}

export const followUpController = new FollowUpController();
