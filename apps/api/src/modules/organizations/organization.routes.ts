import { Router } from 'express';
import { organizationController } from './organization.controller.js';
import { requireAuth, requireRoles } from '../../middlewares/auth.middleware.js';
import { USER_ROLE } from '@leadfinder/shared';

const router = Router();

router.use(requireAuth);

router.get('/current', (req, res, next) => organizationController.getCurrent(req, res, next));
router.patch('/current', requireRoles(USER_ROLE.OWNER, USER_ROLE.ADMIN), (req, res, next) =>
  organizationController.updateSettings(req, res, next)
);

export const organizationRoutes = router;
