import { Router } from 'express';
import { aiController } from './ai.controller.js';
import { requireAuth } from '../../middlewares/auth.middleware.js';

const router = Router();

router.use(requireAuth);

router.post('/opportunity-report/:leadId', (req, res, next) =>
  aiController.getOpportunityReport(req, res, next)
);

export const aiRoutes = router;
