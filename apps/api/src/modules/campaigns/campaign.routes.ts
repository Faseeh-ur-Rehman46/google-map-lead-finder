import { Router } from 'express';
import { campaignController } from './campaign.controller.js';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { validateBody } from '../../middlewares/validation.middleware.js';
import {
  createCampaignSchema,
  updateCampaignSchema,
  enrollCampaignLeadsSchema,
} from '@leadfinder/shared';

const router = Router();

router.use(requireAuth);

router.get('/', (req, res, next) => campaignController.list(req, res, next));
router.post('/', validateBody(createCampaignSchema), (req, res, next) =>
  campaignController.create(req, res, next)
);
router.get('/:id', (req, res, next) => campaignController.getById(req, res, next));
router.patch('/:id', validateBody(updateCampaignSchema), (req, res, next) =>
  campaignController.update(req, res, next)
);
router.delete('/:id', (req, res, next) => campaignController.delete(req, res, next));
router.post('/:id/leads', validateBody(enrollCampaignLeadsSchema), (req, res, next) =>
  campaignController.enrollLeads(req, res, next)
);
router.delete('/:id/leads/:leadId', (req, res, next) =>
  campaignController.removeLead(req, res, next)
);

export const campaignRoutes = router;
