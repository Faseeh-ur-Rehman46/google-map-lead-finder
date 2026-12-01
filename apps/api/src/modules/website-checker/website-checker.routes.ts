import { Router } from 'express';
import { websiteCheckerController } from './website-checker.controller.js';
import { requireAuth } from '../../middlewares/auth.middleware.js';

const router = Router();

router.use(requireAuth);

router.post('/verify/:leadId', (req, res, next) => websiteCheckerController.verifyLead(req, res, next));
router.post('/batch', (req, res, next) => websiteCheckerController.verifyBatch(req, res, next));
router.get('/stats/overview', (req, res, next) => websiteCheckerController.getStats(req, res, next));
router.get('/:leadId', (req, res, next) => websiteCheckerController.getChecksByLead(req, res, next));

export const websiteCheckerRoutes = router;
