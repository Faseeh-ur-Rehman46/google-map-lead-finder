import { Router } from 'express';
import { locationController } from './location.controller.js';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { validateBody } from '../../middlewares/validation.middleware.js';
import { createLocationSchema, updateLocationSchema } from '@leadfinder/shared';

const router = Router();

router.use(requireAuth);

router.get('/', (req, res, next) => locationController.list(req, res, next));
router.post('/', validateBody(createLocationSchema), (req, res, next) => locationController.create(req, res, next));
router.get('/:id', (req, res, next) => locationController.getById(req, res, next));
router.patch('/:id', validateBody(updateLocationSchema), (req, res, next) => locationController.update(req, res, next));
router.delete('/:id', (req, res, next) => locationController.delete(req, res, next));

export const locationRoutes = router;
