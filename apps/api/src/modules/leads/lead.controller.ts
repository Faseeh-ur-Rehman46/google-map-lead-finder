import { Request, Response, NextFunction } from 'express';
import { leadService } from './lead.service.js';
import { sendSuccess } from '../../utils/response.util.js';

export class LeadController {
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await leadService.listLeads(req.organizationId!, {
        status: req.query.status as any,
        priority: req.query.priority as any,
        category: req.query.category as string,
        search: req.query.search as string,
        page: req.query.page ? parseInt(req.query.page as string, 10) : 1,
        pageSize: req.query.pageSize ? parseInt(req.query.pageSize as string, 10) : 20,
      });

      return sendSuccess(res, result.leads, undefined, 200, result.pagination);
    } catch (error) {
      next(error);
    }
  }

  async getById(req: Request, res: Response, next: NextFunction) {
    try {
      const lead = await leadService.getLeadById(req.organizationId!, req.params.id);
      return sendSuccess(res, lead);
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const updated = await leadService.updateLead(req.organizationId!, req.params.id, req.body);
      return sendSuccess(res, updated, 'Lead details updated');
    } catch (error) {
      next(error);
    }
  }

  async updateStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const updated = await leadService.updateStatus(
        req.organizationId!,
        req.params.id,
        req.body.status,
        req.user?.userId
      );
      return sendSuccess(res, updated, 'Lead status updated');
    } catch (error) {
      next(error);
    }
  }

  async assign(req: Request, res: Response, next: NextFunction) {
    try {
      const updated = await leadService.assignLead(
        req.organizationId!,
        req.params.id,
        req.body.userId,
        req.user?.userId
      );
      return sendSuccess(res, updated, 'Lead assigned successfully');
    } catch (error) {
      next(error);
    }
  }

  // Contacts
  async addContact(req: Request, res: Response, next: NextFunction) {
    try {
      const contact = await leadService.addContact(
        req.organizationId!,
        req.params.id,
        req.body,
        req.user?.userId
      );
      return sendSuccess(res, contact, 'Contact added to lead', 201);
    } catch (error) {
      next(error);
    }
  }

  async updateContact(req: Request, res: Response, next: NextFunction) {
    try {
      const updated = await leadService.updateContact(
        req.organizationId!,
        req.params.id,
        req.params.contactId,
        req.body
      );
      return sendSuccess(res, updated, 'Contact updated');
    } catch (error) {
      next(error);
    }
  }

  async deleteContact(req: Request, res: Response, next: NextFunction) {
    try {
      await leadService.deleteContact(req.organizationId!, req.params.id, req.params.contactId);
      return sendSuccess(res, { deleted: true }, 'Contact deleted');
    } catch (error) {
      next(error);
    }
  }

  // Notes
  async addNote(req: Request, res: Response, next: NextFunction) {
    try {
      const note = await leadService.addNote(
        req.organizationId!,
        req.params.id,
        req.user!.userId,
        req.body.content
      );
      return sendSuccess(res, note, 'Note added', 201);
    } catch (error) {
      next(error);
    }
  }

  // Activities
  async getActivities(req: Request, res: Response, next: NextFunction) {
    try {
      const activities = await leadService.getActivities(req.organizationId!, req.params.id);
      return sendSuccess(res, activities);
    } catch (error) {
      next(error);
    }
  }

  // Bulk operations
  async bulkStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await leadService.bulkUpdateStatus(
        req.organizationId!,
        req.body.leadIds,
        req.body.status,
        req.user?.userId
      );
      return sendSuccess(res, result, `Updated status for ${result.updatedCount} leads`);
    } catch (error) {
      next(error);
    }
  }

  async bulkAssign(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await leadService.bulkAssign(
        req.organizationId!,
        req.body.leadIds,
        req.body.userId,
        req.user?.userId
      );
      return sendSuccess(res, result, `Assigned ${result.updatedCount} leads`);
    } catch (error) {
      next(error);
    }
  }

  async bulkDelete(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await leadService.bulkDelete(req.organizationId!, req.body.leadIds);
      return sendSuccess(res, result, `Deleted ${result.deletedCount} leads`);
    } catch (error) {
      next(error);
    }
  }

  // Export CSV
  async exportCsv(req: Request, res: Response, next: NextFunction) {
    try {
      const csv = await leadService.exportLeadsCsv(req.organizationId!, {
        status: req.query.status as any,
        priority: req.query.priority as any,
        category: req.query.category as string,
      });

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="leads-export-${new Date().toISOString().slice(0, 10)}.csv"`
      );
      return res.status(200).send(csv);
    } catch (error) {
      next(error);
    }
  }
}

export const leadController = new LeadController();
