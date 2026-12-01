import { Request, Response, NextFunction } from 'express';
import { analyticsService } from './analytics.service.js';
import { sendSuccess } from '../../utils/response.util.js';

export class AnalyticsController {
  async overview(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await analyticsService.getOverview(req.organizationId!);
      return sendSuccess(res, data);
    } catch (error) {
      next(error);
    }
  }

  async discovery(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await analyticsService.getDiscoveryAnalytics(req.organizationId!);
      return sendSuccess(res, data);
    } catch (error) {
      next(error);
    }
  }

  async email(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await analyticsService.getEmailAnalytics(req.organizationId!);
      return sendSuccess(res, data);
    } catch (error) {
      next(error);
    }
  }

  async campaigns(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await analyticsService.getCampaignAnalytics(req.organizationId!);
      return sendSuccess(res, data);
    } catch (error) {
      next(error);
    }
  }
}

export const analyticsController = new AnalyticsController();
