import { prisma, CampaignStatus } from '@leadfinder/database';
import { CreateCampaignInput, UpdateCampaignInput } from '@leadfinder/shared';
import { BadRequestError, NotFoundError } from '../../utils/errors.util.js';

export class CampaignService {
  async listCampaigns(organizationId: string) {
    return prisma.campaign.findMany({
      where: { organizationId },
      include: {
        _count: {
          select: { campaignLeads: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getCampaignById(organizationId: string, campaignId: string) {
    const campaign = await prisma.campaign.findFirst({
      where: { id: campaignId, organizationId },
      include: {
        campaignLeads: {
          include: {
            lead: {
              select: {
                id: true,
                businessName: true,
                category: true,
                city: true,
                status: true,
                priority: true,
                totalScore: true,
              },
            },
          },
          orderBy: { addedAt: 'desc' },
        },
      },
    });

    if (!campaign) {
      throw new NotFoundError('Campaign not found');
    }

    return campaign;
  }

  async createCampaign(organizationId: string, input: CreateCampaignInput) {
    return prisma.campaign.create({
      data: {
        organizationId,
        name: input.name,
        description: input.description || null,
        status: (input.status as CampaignStatus) || CampaignStatus.DRAFT,
        settings: (input.settings || {}) as any,
      },
      include: {
        _count: { select: { campaignLeads: true } },
      },
    });
  }

  async updateCampaign(organizationId: string, campaignId: string, input: UpdateCampaignInput) {
    await this.getCampaignById(organizationId, campaignId);
    return prisma.campaign.update({
      where: { id: campaignId },
      data: {
        name: input.name,
        description: input.description,
        status: input.status as CampaignStatus | undefined,
        settings: input.settings as any,
      },
      include: {
        _count: { select: { campaignLeads: true } },
      },
    });
  }

  async deleteCampaign(organizationId: string, campaignId: string) {
    await this.getCampaignById(organizationId, campaignId);
    await prisma.campaign.delete({ where: { id: campaignId } });
    return { deleted: true };
  }

  async enrollLeads(organizationId: string, campaignId: string, leadIds: string[]) {
    await this.getCampaignById(organizationId, campaignId);

    const validLeads = await prisma.lead.findMany({
      where: { id: { in: leadIds }, organizationId },
      select: { id: true },
    });

    if (validLeads.length === 0) {
      throw new BadRequestError('No valid leads found in this organization to enroll');
    }

    const result = await prisma.campaignLead.createMany({
      data: validLeads.map((l) => ({
        campaignId,
        leadId: l.id,
        status: 'ENROLLED',
      })),
      skipDuplicates: true,
    });

    return {
      enrolledCount: result.count,
      submittedCount: leadIds.length,
    };
  }

  async removeLead(organizationId: string, campaignId: string, leadId: string) {
    await this.getCampaignById(organizationId, campaignId);
    await prisma.campaignLead.deleteMany({
      where: { campaignId, leadId },
    });
    return { removed: true };
  }
}

export const campaignService = new CampaignService();
