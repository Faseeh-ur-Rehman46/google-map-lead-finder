import { Router } from 'express';
import { discoveryController } from './discovery.controller.js';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { validateBody } from '../../middlewares/validation.middleware.js';
import {
  discoverySearchQuerySchema,
  startDiscoveryJobSchema,
  importPlacesSchema,
  searchConfigSchema,
  multiLocationDiscoverySchema,
  updateSearchConfigSchema,
} from '@leadfinder/shared';

const router = Router();

router.use(requireAuth);

// Manual real-time discovery search
router.post('/search', validateBody(discoverySearchQuerySchema), (req, res, next) =>
  discoveryController.search(req, res, next)
);

// Batch import discovered places into CRM leads
router.post('/import', validateBody(importPlacesSchema), (req, res, next) =>
  discoveryController.import(req, res, next)
);

// Asynchronous discovery job management
router.post('/jobs', validateBody(startDiscoveryJobSchema), (req, res, next) =>
  discoveryController.startJob(req, res, next)
);
router.get('/jobs', (req, res, next) => discoveryController.listJobs(req, res, next));
router.get('/jobs/:id', (req, res, next) => discoveryController.getJob(req, res, next));
router.post('/jobs/:id/cancel', (req, res, next) => discoveryController.cancelJob(req, res, next));

// Automated search configurations & multi-location discovery
router.post('/multi-location', validateBody(multiLocationDiscoverySchema), (req, res, next) =>
  discoveryController.multiLocation(req, res, next)
);
router.get('/configs', (req, res, next) => discoveryController.listConfigs(req, res, next));
router.post('/configs', validateBody(searchConfigSchema), (req, res, next) =>
  discoveryController.createConfig(req, res, next)
);
router.patch('/configs/:id', validateBody(updateSearchConfigSchema), (req, res, next) =>
  discoveryController.updateConfig(req, res, next)
);
router.post('/configs/:id/run', (req, res, next) => discoveryController.runConfigNow(req, res, next));
router.delete('/configs/:id', (req, res, next) => discoveryController.deleteConfig(req, res, next));

export const discoveryRoutes = router;
