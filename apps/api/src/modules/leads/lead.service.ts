import { prisma, LeadStatus, LeadPriority } from '@leadfinder/database';
import {
  CreateContactInput,
  UpdateContactInput,
} from '@leadfinder/shared';
import { NotFoundError, BadRequestError } from '../../utils/errors.util.js';

export interface LeadFilterParams {
  status?: LeadStatus;
  priority?: LeadPriority;
  category?: string;
  search?: string;
  page?: number;
  pageSize?: number;
}

export function formatLeadsAsCsv(
  leads: Array<{
    id: string;
    businessName: string;
    category: string;
    status: string;
    priority: string;
    totalScore: number;
    phone?: string | null;
    googleWebsite?: string | null;
    verifiedWebsite?: string | null;
    rating?: number | null;
    reviewsCount?: number | null;
    city: string;
    state?: string | null;
    country?: string | null;
    address: string;
    assignedTo?: { firstName: string; lastName: string } | null;
    createdAt: Date;
  }>
): string {
  const headers = [
    'Lead ID',
    'Business Name',
    'Category',
    'Status',
    'Priority',
    'Total Score',
    'Phone',
    'Google Website',
    'Verified Website',
    'Rating',
    'Reviews Count',
    'City',
    'State',
    'Country',
    'Address',
    'Assigned To',
    'Created At',
  ];

  const escapeCsv = (val: unknown) => {
    if (val === null || val === undefined) return '""';
    let str = String(val);
    // Prevent CSV formula injection in spreadsheet apps
    if (/^[=+\-@\t\r]/.test(str)) {
      str = `'${str}`;
    }
    return `"${str.replace(/"/g, '""')}"`;
  };

  const rows = leads.map((l) => [
    escapeCsv(l.id),
    escapeCsv(l.businessName),
    escapeCsv(l.category),
    escapeCsv(l.status),
    escapeCsv(l.priority),
    escapeCsv(l.totalScore),
    escapeCsv(l.phone || ''),
    escapeCsv(l.googleWebsite || ''),
    escapeCsv(l.verifiedWebsite || ''),
    escapeCsv(l.rating ?? ''),
    escapeCsv(l.reviewsCount ?? 0),
    escapeCsv(l.city),
    escapeCsv(l.state || ''),
    escapeCsv(l.country || ''),
    escapeCsv(l.address),
    escapeCsv(l.assignedTo ? `${l.assignedTo.firstName} ${l.assignedTo.lastName}` : 'Unassigned'),
    escapeCsv(l.createdAt.toISOString()),
  ]);

  return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
}

export class LeadService {
  async listLeads(organizationId: string, params: LeadFilterParams) {
    const page = Math.max(params.page || 1, 1);
    const pageSize = Math.min(Math.max(params.pageSize || 20, 1), 100);
    const skip = (page - 1) * pageSize;

    const where: any = { organizationId };

    if (params.status) {
      where.status = params.status;
    }
    if (params.priority) {
      where.priority = params.priority;
    }
    if (params.category) {
      where.category = params.category;
    }
    if (params.search) {
      where.OR = [
        { businessName: { contains: params.search, mode: 'insensitive' } },
        { city: { contains: params.search, mode: 'insensitive' } },
        { address: { contains: params.search, mode: 'insensitive' } },
      ];
    }

    const [leads, total] = await Promise.all([
      prisma.lead.findMany({
        where,
        skip,
        take: pageSize,
        orderBy: [{ totalScore: 'desc' }, { createdAt: 'desc' }],
        include: {
          placeReference: {
            select: { placeId: true, source: true },
          },
          assignedTo: {
            select: { id: true, firstName: true, lastName: true, email: true },
          },
          score: true,
          _count: {
            select: { contacts: true, emailDrafts: true, notes: true },
          },
        },
      }),
      prisma.lead.count({ where }),
    ]);

    return {
      leads,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  async getLeadById(organizationId: string, id: string) {
    const lead = await prisma.lead.findFirst({
      where: { id, organizationId },
      include: {
        placeReference: true,
        assignedTo: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
        contacts: { orderBy: { isPrimary: 'desc' } },
        websiteChecks: { orderBy: { createdAt: 'desc' } },
        score: true,
        notes: {
          include: { author: { select: { firstName: true, lastName: true, email: true } } },
          orderBy: { createdAt: 'desc' },
        },
        activities: { orderBy: { createdAt: 'desc' } },
        emailDrafts: { orderBy: { createdAt: 'desc' } },
      },
    });

    if (!lead) {
      throw new NotFoundError('Lead not found in this organization');
    }
    return lead;
  }

  async updateLead(organizationId: string, id: string, data: any) {
    await this.getLeadById(organizationId, id);
    return prisma.lead.update({
      where: { id },
      data: {
        businessName: data.businessName,
        category: data.category,
        address: data.address,
        city: data.city,
        state: data.state,
        country: data.country,
        phone: data.phone,
        googleWebsite: data.googleWebsite,
        verifiedWebsite: data.verifiedWebsite,
      },
    });
  }

  async updateStatus(organizationId: string, id: string, status: LeadStatus, actorId?: string) {
    const lead = await this.getLeadById(organizationId, id);
    const prevStatus = lead.status;

    return prisma.$transaction(async (tx) => {
      const updated = await tx.lead.update({
        where: { id },
        data: { status },
      });

      await tx.leadActivity.create({
        data: {
          organizationId,
          leadId: id,
          actorId: actorId || null,
          type: 'STATUS_CHANGED',
          description: `Lead status changed from ${prevStatus} to ${status}`,
          metadata: { from: prevStatus, to: status },
        },
      });

      return updated;
    });
  }

  private async verifyOrgMember(organizationId: string, userId: string) {
    const membership = await prisma.membership.findUnique({
      where: {
        organizationId_userId: { organizationId, userId },
      },
      include: {
        user: { select: { firstName: true, lastName: true } },
      },
    });

    if (!membership) {
      throw new BadRequestError('Target assignee is not a member of this organization');
    }

    return `${membership.user.firstName} ${membership.user.lastName}`;
  }

  async assignLead(organizationId: string, id: string, userId: string | null, actorId?: string) {
    await this.getLeadById(organizationId, id);

    let assigneeName = 'Unassigned';
    if (userId) {
      assigneeName = await this.verifyOrgMember(organizationId, userId);
    }

    return prisma.$transaction(async (tx) => {
      const updated = await tx.lead.update({
        where: { id },
        data: { assignedToUserId: userId },
        include: {
          assignedTo: {
            select: { id: true, firstName: true, lastName: true, email: true },
          },
        },
      });

      await tx.leadActivity.create({
        data: {
          organizationId,
          leadId: id,
          actorId: actorId || null,
          type: 'LEAD_ASSIGNED',
          description: `Lead assigned to ${assigneeName}`,
          metadata: { assignedToUserId: userId },
        },
      });

      return updated;
    });
  }

  // Lead Contacts
  async addContact(organizationId: string, leadId: string, input: CreateContactInput, actorId?: string) {
    await this.getLeadById(organizationId, leadId);

    return prisma.$transaction(async (tx) => {
      if (input.isPrimary) {
        await tx.leadContact.updateMany({
          where: { leadId, isPrimary: true },
          data: { isPrimary: false },
        });
      }

      const contact = await tx.leadContact.create({
        data: {
          leadId,
          name: input.name,
          role: input.role || null,
          email: input.email || null,
          phone: input.phone || null,
          isPrimary: input.isPrimary ?? false,
        },
      });

      await tx.leadActivity.create({
        data: {
          organizationId,
          leadId,
          actorId: actorId || null,
          type: 'CONTACT_ADDED',
          description: `Added contact ${contact.name} (${contact.role || 'Member'})`,
          metadata: { contactId: contact.id },
        },
      });

      return contact;
    });
  }

  async updateContact(organizationId: string, leadId: string, contactId: string, input: UpdateContactInput) {
    await this.getLeadById(organizationId, leadId);

    const existing = await prisma.leadContact.findFirst({
      where: { id: contactId, leadId },
    });
    if (!existing) {
      throw new NotFoundError('Contact not found for this lead');
    }

    return prisma.$transaction(async (tx) => {
      if (input.isPrimary) {
        await tx.leadContact.updateMany({
          where: { leadId, isPrimary: true, id: { not: contactId } },
          data: { isPrimary: false },
        });
      }

      return tx.leadContact.update({
        where: { id: contactId },
        data: {
          name: input.name,
          role: input.role,
          email: input.email,
          phone: input.phone,
          isPrimary: input.isPrimary,
        },
      });
    });
  }

  async deleteContact(organizationId: string, leadId: string, contactId: string) {
    await this.getLeadById(organizationId, leadId);

    const existing = await prisma.leadContact.findFirst({
      where: { id: contactId, leadId },
    });
    if (!existing) {
      throw new NotFoundError('Contact not found for this lead');
    }

    return prisma.leadContact.delete({
      where: { id: contactId },
    });
  }

  // Lead Notes
  async addNote(organizationId: string, leadId: string, authorId: string, content: string) {
    await this.getLeadById(organizationId, leadId);

    return prisma.$transaction(async (tx) => {
      const note = await tx.leadNote.create({
        data: {
          leadId,
          authorId,
          content,
        },
        include: {
          author: {
            select: { firstName: true, lastName: true, email: true },
          },
        },
      });

      await tx.leadActivity.create({
        data: {
          organizationId,
          leadId,
          actorId: authorId,
          type: 'NOTE_ADDED',
          description: `Added a note: "${content.slice(0, 60)}${content.length > 60 ? '...' : ''}"`,
          metadata: { noteId: note.id },
        },
      });

      return note;
    });
  }

  // Activities
  async getActivities(organizationId: string, leadId: string) {
    await this.getLeadById(organizationId, leadId);
    return prisma.leadActivity.findMany({
      where: { leadId, organizationId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  // Bulk operations
  async bulkUpdateStatus(organizationId: string, leadIds: string[], status: LeadStatus, actorId?: string) {
    return prisma.$transaction(async (tx) => {
      const matchingLeads = await tx.lead.findMany({
        where: { id: { in: leadIds }, organizationId },
        select: { id: true },
      });
      const validIds = matchingLeads.map((l) => l.id);

      if (validIds.length === 0) {
        return { updatedCount: 0 };
      }

      const result = await tx.lead.updateMany({
        where: { id: { in: validIds }, organizationId },
        data: { status },
      });

      await tx.leadActivity.createMany({
        data: validIds.map((leadId) => ({
          organizationId,
          leadId,
          actorId: actorId || null,
          type: 'STATUS_CHANGED',
          description: `Bulk status update to ${status}`,
          metadata: { bulk: true, to: status },
        })),
      });

      return { updatedCount: result.count };
    });
  }

  async bulkAssign(organizationId: string, leadIds: string[], userId: string | null, actorId?: string) {
    let assigneeName = 'Unassigned';
    if (userId) {
      assigneeName = await this.verifyOrgMember(organizationId, userId);
    }

    return prisma.$transaction(async (tx) => {
      const matchingLeads = await tx.lead.findMany({
        where: { id: { in: leadIds }, organizationId },
        select: { id: true },
      });
      const validIds = matchingLeads.map((l) => l.id);

      if (validIds.length === 0) {
        return { updatedCount: 0 };
      }

      const result = await tx.lead.updateMany({
        where: { id: { in: validIds }, organizationId },
        data: { assignedToUserId: userId },
      });

      await tx.leadActivity.createMany({
        data: validIds.map((leadId) => ({
          organizationId,
          leadId,
          actorId: actorId || null,
          type: 'LEAD_ASSIGNED',
          description: `Bulk assigned to ${assigneeName}`,
          metadata: { bulk: true, assignedToUserId: userId },
        })),
      });

      return { updatedCount: result.count };
    });
  }

  async bulkDelete(organizationId: string, leadIds: string[]) {
    const result = await prisma.lead.deleteMany({
      where: {
        id: { in: leadIds },
        organizationId,
      },
    });

    return { deletedCount: result.count };
  }

  // CSV Export
  async exportLeadsCsv(organizationId: string, params: LeadFilterParams): Promise<string> {
    const where: any = { organizationId };
    if (params.status) where.status = params.status;
    if (params.priority) where.priority = params.priority;
    if (params.category) where.category = params.category;

    const leads = await prisma.lead.findMany({
      where,
      orderBy: { totalScore: 'desc' },
      include: {
        score: true,
        assignedTo: { select: { firstName: true, lastName: true } },
      },
      take: 1000,
    });

    return formatLeadsAsCsv(leads);
  }
}

export const leadService = new LeadService();
