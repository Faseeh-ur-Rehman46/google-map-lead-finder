import { Router } from 'express';
import { analyticsController } from './analytics.controller.js';
import { requireAuth } from '../../middlewares/auth.middleware.js';

const router = Router();

router.use(requireAuth);

router.get('/overview', (req, res, next) => analyticsController.overview(req, res, next));
router.get('/discovery', (req, res, next) => analyticsController.discovery(req, res, next));
router.get('/email', (req, res, next) => analyticsController.email(req, res, next));
router.get('/campaigns', (req, res, next) => analyticsController.campaigns(req, res, next));

export const analyticsRoutes = router;
