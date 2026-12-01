import { prisma } from '@leadfinder/database';
import { NotFoundError } from '../../utils/errors.util.js';

export class OrganizationService {
  async getCurrent(organizationId: string) {
    const org = await prisma.organization.findUnique({
      where: { id: organizationId },
      include: {
        _count: {
          select: {
            memberships: true,
            leads: true,
            locations: true,
          },
        },
      },
    });

    if (!org) {
      throw new NotFoundError('Organization not found');
    }

    return org;
  }

  async updateSettings(organizationId: string, data: { name?: string; settings?: Record<string, unknown> }) {
    const updated = await prisma.organization.update({
      where: { id: organizationId },
      data: {
        name: data.name,
        settings: data.settings ? JSON.stringify(data.settings) : undefined,
      },
    });

    return updated;
  }
}

export const organizationService = new OrganizationService();
