import { Router } from 'express';
import { leadScoringController } from './scoring.controller.js';
import { requireAuth } from '../../middlewares/auth.middleware.js';

const router = Router();

router.use(requireAuth);

router.post('/calculate/:leadId', (req, res, next) => leadScoringController.calculate(req, res, next));
router.get('/:leadId', (req, res, next) => leadScoringController.getScore(req, res, next));

export const scoringRoutes = router;
