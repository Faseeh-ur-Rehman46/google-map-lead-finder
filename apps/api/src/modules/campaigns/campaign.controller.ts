import { Request, Response, NextFunction } from 'express';
import { campaignService } from './campaign.service.js';
import { sendSuccess } from '../../utils/response.util.js';

export class CampaignController {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const campaigns = await campaignService.listCampaigns(req.organizationId!);
      return sendSuccess(res, campaigns);
    } catch (error) {
      next(error);
    }
  }

  async getById(req: Request, res: Response, next: NextFunction) {
    try {
      const campaign = await campaignService.getCampaignById(req.organizationId!, req.params.id);
      return sendSuccess(res, campaign);
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const campaign = await campaignService.createCampaign(req.organizationId!, req.body);
      return sendSuccess(res, campaign, 'Campaign created successfully', 201);
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const campaign = await campaignService.updateCampaign(
        req.organizationId!,
        req.params.id,
        req.body
      );
      return sendSuccess(res, campaign, 'Campaign updated');
    } catch (error) {
      next(error);
    }
  }

  async delete(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await campaignService.deleteCampaign(req.organizationId!, req.params.id);
      return sendSuccess(res, result, 'Campaign deleted');
    } catch (error) {
      next(error);
    }
  }

  async enrollLeads(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await campaignService.enrollLeads(
        req.organizationId!,
        req.params.id,
        req.body.leadIds
      );
      return sendSuccess(res, result, `Enrolled ${result.enrolledCount} lead(s) into campaign`, 201);
    } catch (error) {
      next(error);
    }
  }

  async removeLead(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await campaignService.removeLead(
        req.organizationId!,
        req.params.id,
        req.params.leadId
      );
      return sendSuccess(res, result, 'Lead removed from campaign');
    } catch (error) {
      next(error);
    }
  }
}

export const campaignController = new CampaignController();
