import { Router } from 'express';
import { leadController } from './lead.controller.js';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { validateBody } from '../../middlewares/validation.middleware.js';
import {
  createContactSchema,
  updateContactSchema,
  createNoteSchema,
  updateLeadStatusSchema,
  assignLeadSchema,
  bulkStatusSchema,
  bulkAssignSchema,
  bulkDeleteSchema,
} from '@leadfinder/shared';

const router = Router();

router.use(requireAuth);

// Bulk operations
router.post('/bulk/status', validateBody(bulkStatusSchema), (req, res, next) =>
  leadController.bulkStatus(req, res, next)
);
router.post('/bulk/assign', validateBody(bulkAssignSchema), (req, res, next) =>
  leadController.bulkAssign(req, res, next)
);
router.post('/bulk/delete', validateBody(bulkDeleteSchema), (req, res, next) =>
  leadController.bulkDelete(req, res, next)
);

// Standard Lead CRUD
router.get('/', (req, res, next) => leadController.list(req, res, next));
router.get('/:id', (req, res, next) => leadController.getById(req, res, next));
router.patch('/:id', (req, res, next) => leadController.update(req, res, next));
router.patch('/:id/status', validateBody(updateLeadStatusSchema), (req, res, next) =>
  leadController.updateStatus(req, res, next)
);
router.patch('/:id/assign', validateBody(assignLeadSchema), (req, res, next) =>
  leadController.assign(req, res, next)
);

// Contacts
router.post('/:id/contacts', validateBody(createContactSchema), (req, res, next) =>
  leadController.addContact(req, res, next)
);
router.patch('/:id/contacts/:contactId', validateBody(updateContactSchema), (req, res, next) =>
  leadController.updateContact(req, res, next)
);
router.delete('/:id/contacts/:contactId', (req, res, next) =>
  leadController.deleteContact(req, res, next)
);

// Notes & Activities
router.post('/:id/notes', validateBody(createNoteSchema), (req, res, next) =>
  leadController.addNote(req, res, next)
);
router.get('/:id/activities', (req, res, next) => leadController.getActivities(req, res, next));

export const leadRoutes = router;
