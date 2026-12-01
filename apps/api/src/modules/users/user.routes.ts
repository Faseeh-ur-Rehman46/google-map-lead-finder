import { Router } from 'express';
import { userController } from './user.controller.js';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { validateBody } from '../../middlewares/validation.middleware.js';
import { updateProfileSchema } from '@leadfinder/shared';

const router = Router();

router.use(requireAuth);

router.get('/', (req, res, next) => userController.getMembers(req, res, next));
router.patch('/profile', validateBody(updateProfileSchema), (req, res, next) =>
  userController.updateProfile(req, res, next)
);

export const userRoutes = router;
