import { Request, Response, NextFunction } from 'express';
import { aiService } from './ai.service.js';
import { sendSuccess } from '../../utils/response.util.js';

export class AiController {
  async getOpportunityReport(req: Request, res: Response, next: NextFunction) {
    try {
      const report = await aiService.generateOpportunityReport(req.organizationId!, req.params.leadId);
      return sendSuccess(res, report, 'Opportunity report generated successfully');
    } catch (error) {
      next(error);
    }
  }
}

export const aiController = new AiController();
