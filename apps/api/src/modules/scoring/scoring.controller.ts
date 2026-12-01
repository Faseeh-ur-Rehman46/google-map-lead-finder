import { Request, Response, NextFunction } from 'express';
import { leadScoringService } from './scoring.service.js';
import { sendSuccess } from '../../utils/response.util.js';

export class LeadScoringController {
  async calculate(req: Request, res: Response, next: NextFunction) {
    try {
      const score = await leadScoringService.calculateLeadScore(req.organizationId!, req.params.leadId);
      return sendSuccess(res, score, 'Lead score calculated successfully');
    } catch (error) {
      next(error);
    }
  }

  async getScore(req: Request, res: Response, next: NextFunction) {
    try {
      const score = await leadScoringService.getLeadScore(req.organizationId!, req.params.leadId);
      return sendSuccess(res, score);
    } catch (error) {
      next(error);
    }
  }
}

export const leadScoringController = new LeadScoringController();
