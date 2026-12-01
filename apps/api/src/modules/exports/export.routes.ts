import { Router } from 'express';
import { leadController } from '../leads/lead.controller.js';
import { requireAuth } from '../../middlewares/auth.middleware.js';

const router = Router();

router.use(requireAuth);

router.get('/leads', (req, res, next) => leadController.exportCsv(req, res, next));

export const exportRoutes = router;
