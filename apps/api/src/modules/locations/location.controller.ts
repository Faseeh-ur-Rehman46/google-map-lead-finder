import { Request, Response, NextFunction } from 'express';
import { locationService } from './location.service.js';
import { sendSuccess } from '../../utils/response.util.js';

export class LocationController {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const locations = await locationService.listLocations(req.organizationId!);
      return sendSuccess(res, locations);
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const loc = await locationService.createLocation(req.organizationId!, req.body);
      return sendSuccess(res, loc, 'Location created successfully', 201);
    } catch (error) {
      next(error);
    }
  }

  async getById(req: Request, res: Response, next: NextFunction) {
    try {
      const loc = await locationService.getLocationById(req.organizationId!, req.params.id);
      return sendSuccess(res, loc);
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const updated = await locationService.updateLocation(req.organizationId!, req.params.id, req.body);
      return sendSuccess(res, updated, 'Location updated successfully');
    } catch (error) {
      next(error);
    }
  }

  async delete(req: Request, res: Response, next: NextFunction) {
    try {
      await locationService.deleteLocation(req.organizationId!, req.params.id);
      return sendSuccess(res, { deleted: true }, 'Location deleted successfully');
    } catch (error) {
      next(error);
    }
  }
}

export const locationController = new LocationController();
