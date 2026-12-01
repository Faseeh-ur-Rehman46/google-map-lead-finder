import { Request, Response, NextFunction } from 'express';
import { userService } from './user.service.js';
import { sendSuccess } from '../../utils/response.util.js';

export class UserController {
  async getMembers(req: Request, res: Response, next: NextFunction) {
    try {
      const members = await userService.getOrganizationMembers(req.organizationId!);
      return sendSuccess(res, members);
    } catch (error) {
      next(error);
    }
  }

  async updateProfile(req: Request, res: Response, next: NextFunction) {
    try {
      const updated = await userService.updateProfile(req.user!.userId, req.body);
      return sendSuccess(res, updated, 'Profile updated successfully');
    } catch (error) {
      next(error);
    }
  }
}

export const userController = new UserController();
