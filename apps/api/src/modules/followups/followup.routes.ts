import { Router } from 'express';
import { followUpController } from './followup.controller.js';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { validateBody } from '../../middlewares/validation.middleware.js';
import { scheduleFollowUpsSchema, cancelFollowUpSchema } from '@leadfinder/shared';

const router = Router();

router.use(requireAuth);

router.get('/', (req, res, next) => followUpController.list(req, res, next));
router.post('/schedule', validateBody(scheduleFollowUpsSchema), (req, res, next) =>
  followUpController.schedule(req, res, next)
);
router.post('/process-due', (req, res, next) => followUpController.processDue(req, res, next));
router.post('/:id/cancel', validateBody(cancelFollowUpSchema), (req, res, next) =>
  followUpController.cancel(req, res, next)
);

export const followUpRoutes = router;
