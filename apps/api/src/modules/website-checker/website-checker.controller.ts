import { Request, Response, NextFunction } from 'express';
import { websiteCheckerService } from './website-checker.service.js';
import { prisma, WebsiteStatus } from '@leadfinder/database';
import { sendSuccess } from '../../utils/response.util.js';

export class WebsiteCheckerController {
  async verifyLead(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await websiteCheckerService.verifyLeadWebsite(req.organizationId!, req.params.leadId);
      return sendSuccess(res, result, 'Website verification completed');
    } catch (error) {
      next(error);
    }
  }

  async verifyBatch(req: Request, res: Response, next: NextFunction) {
    try {
      const { leadIds } = req.body;
      const results: any[] = [];

      for (const id of leadIds) {
        try {
          const r = await websiteCheckerService.verifyLeadWebsite(req.organizationId!, id);
          results.push({ leadId: id, success: true, result: r });
        } catch (e: any) {
          results.push({ leadId: id, success: false, error: e.message });
        }
      }

      return sendSuccess(res, results, 'Batch website verification processed');
    } catch (error) {
      next(error);
    }
  }

  async getChecksByLead(req: Request, res: Response, next: NextFunction) {
    try {
      const checks = await prisma.websiteCheck.findMany({
        where: {
          leadId: req.params.leadId,
          lead: { organizationId: req.organizationId },
        },
        orderBy: { checkedAt: 'desc' },
      });
      return sendSuccess(res, checks);
    } catch (error) {
      next(error);
    }
  }

  async getStats(req: Request, res: Response, next: NextFunction) {
    try {
      const checks = await prisma.websiteCheck.findMany({
        where: {
          lead: { organizationId: req.organizationId },
        },
        select: { status: true },
      });

      const stats = {
        totalChecks: checks.length,
        verifiedMissing: checks.filter((c) => c.status === WebsiteStatus.VERIFIED_MISSING).length,
        broken: checks.filter((c) => c.status === WebsiteStatus.BROKEN).length,
        outdated: checks.filter((c) => c.status === WebsiteStatus.OUTDATED).length,
        basic: checks.filter((c) => c.status === WebsiteStatus.BASIC).length,
        professional: checks.filter((c) => c.status === WebsiteStatus.PROFESSIONAL).length,
        unverified: checks.filter((c) => c.status === WebsiteStatus.UNVERIFIED).length,
      };

      return sendSuccess(res, stats);
    } catch (error) {
      next(error);
    }
  }
}

export const websiteCheckerController = new WebsiteCheckerController();
