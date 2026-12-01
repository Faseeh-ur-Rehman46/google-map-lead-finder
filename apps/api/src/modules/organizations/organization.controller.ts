import { Request, Response, NextFunction } from 'express';
import { organizationService } from './organization.service.js';
import { sendSuccess } from '../../utils/response.util.js';

export class OrganizationController {
  async getCurrent(req: Request, res: Response, next: NextFunction) {
    try {
      const org = await organizationService.getCurrent(req.organizationId!);
      return sendSuccess(res, org);
    } catch (error) {
      next(error);
    }
  }

  async updateSettings(req: Request, res: Response, next: NextFunction) {
    try {
      const updated = await organizationService.updateSettings(req.organizationId!, req.body);
      return sendSuccess(res, updated, 'Organization updated successfully');
    } catch (error) {
      next(error);
    }
  }
}

export const organizationController = new OrganizationController();
