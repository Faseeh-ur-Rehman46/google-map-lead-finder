import { Request, Response, NextFunction } from 'express';
import { discoveryService } from './discovery.service.js';
import { sendSuccess } from '../../utils/response.util.js';

export class DiscoveryController {
  async search(req: Request, res: Response, next: NextFunction) {
    try {
      const results = await discoveryService.search(req.organizationId!, req.body);
      return sendSuccess(res, results);
    } catch (error) {
      next(error);
    }
  }

  async import(req: Request, res: Response, next: NextFunction) {
    try {
      const results = await discoveryService.importPlaces(req.organizationId!, req.body);
      return sendSuccess(res, results, 'Places successfully imported to CRM pipeline', 201);
    } catch (error) {
      next(error);
    }
  }

  async startJob(req: Request, res: Response, next: NextFunction) {
    try {
      const job = await discoveryService.createDiscoveryJob(req.organizationId!, req.body);
      return sendSuccess(res, job, 'Discovery job queued successfully', 202);
    } catch (error) {
      next(error);
    }
  }

  async getJob(req: Request, res: Response, next: NextFunction) {
    try {
      const job = await discoveryService.getJob(req.organizationId!, req.params.id);
      return sendSuccess(res, job);
    } catch (error) {
      next(error);
    }
  }

  async listJobs(req: Request, res: Response, next: NextFunction) {
    try {
      const jobs = await discoveryService.listJobs(req.organizationId!);
      return sendSuccess(res, jobs);
    } catch (error) {
      next(error);
    }
  }

  async cancelJob(req: Request, res: Response, next: NextFunction) {
    try {
      const job = await discoveryService.cancelJob(req.organizationId!, req.params.id);
      return sendSuccess(res, job, 'Discovery job cancelled');
    } catch (error) {
      next(error);
    }
  }

  async listConfigs(req: Request, res: Response, next: NextFunction) {
    try {
      const configs = await discoveryService.listConfigs(req.organizationId!);
      return sendSuccess(res, configs);
    } catch (error) {
      next(error);
    }
  }

  async createConfig(req: Request, res: Response, next: NextFunction) {
    try {
      const config = await discoveryService.createConfig(req.organizationId!, req.body);
      return sendSuccess(res, config, 'Search configuration created', 201);
    } catch (error) {
      next(error);
    }
  }

  async deleteConfig(req: Request, res: Response, next: NextFunction) {
    try {
      await discoveryService.deleteConfig(req.organizationId!, req.params.id);
      return sendSuccess(res, { deleted: true }, 'Search configuration deleted');
    } catch (error) {
      next(error);
    }
  }

  async updateConfig(req: Request, res: Response, next: NextFunction) {
    try {
      const updated = await discoveryService.updateConfig(
        req.organizationId!,
        req.params.id,
        req.body
      );
      return sendSuccess(res, updated, 'Search configuration updated');
    } catch (error) {
      next(error);
    }
  }

  async runConfigNow(req: Request, res: Response, next: NextFunction) {
    try {
      const job = await discoveryService.runConfigNow(req.organizationId!, req.params.id);
      return sendSuccess(res, job, 'Scheduled discovery triggered immediately', 202);
    } catch (error) {
      next(error);
    }
  }

  async multiLocation(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await discoveryService.startMultiLocationDiscovery(
        req.organizationId!,
        req.body
      );
      return sendSuccess(
        res,
        result,
        `Queued multi-location discovery across ${result.locationsQueued} region(s)`,
        202
      );
    } catch (error) {
      next(error);
    }
  }
}

export const discoveryController = new DiscoveryController();
