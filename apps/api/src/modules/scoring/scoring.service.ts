import { prisma, WebsiteStatus, LeadPriority } from '@leadfinder/database';
import { SCORING_RULES, LeadScoreBreakdown } from '@leadfinder/shared';
import { NotFoundError } from '../../utils/errors.util.js';

export class LeadScoringService {
  computeDeterministicBreakdown(lead: any, latestWebsiteCheck?: any): LeadScoreBreakdown {
    let websiteScore = 0;
    const websiteStatus: WebsiteStatus = latestWebsiteCheck?.status || WebsiteStatus.UNVERIFIED;

    // 1. Website Opportunity Score (Max 35)
    switch (websiteStatus) {
      case WebsiteStatus.VERIFIED_MISSING:
        websiteScore = SCORING_RULES.WEBSITE.VERIFIED_MISSING; // 35
        break;
      case WebsiteStatus.BROKEN:
        websiteScore = SCORING_RULES.WEBSITE.BROKEN; // 30
        break;
      case WebsiteStatus.OUTDATED:
        websiteScore = SCORING_RULES.WEBSITE.OUTDATED; // 25
        break;
      case WebsiteStatus.BASIC:
        websiteScore = SCORING_RULES.WEBSITE.BASIC; // 15
        break;
      case WebsiteStatus.UNVERIFIED:
        // If not formally verified but Google website field is empty, award preliminary missing score
        websiteScore = !lead.googleWebsite ? 35 : 0;
        break;
      case WebsiteStatus.PROFESSIONAL:
      default:
        websiteScore = 0;
        break;
    }

    // 2. Rating Score (Max 20)
    let ratingScore = 0;
    if ((lead.rating || 0) >= 4.0) {
      ratingScore = SCORING_RULES.RATING_4_OR_ABOVE; // 20
    }

    // 3. Reviews Volume Score (Max 25)
    let reviewsScore = 0;
    const reviews = lead.reviewsCount || 0;
    if (reviews >= 100) {
      reviewsScore = SCORING_RULES.REVIEWS_100_PLUS; // 25
    } else if (reviews >= 50) {
      reviewsScore = SCORING_RULES.REVIEWS_50_TO_99; // 15
    }

    // 4. Contact Channel Score (Max 10)
    let contactScore = 0;
    if (lead.phone || lead.contacts?.length > 0) {
      contactScore = SCORING_RULES.VALID_CONTACT_CHANNEL; // 10
    }

    // 5. Confirmed Active Business Score (Max 10)
    const activeScore = SCORING_RULES.CONFIRMED_ACTIVE; // 10

    // Sum deterministic total (capped at 100)
    const totalScore = Math.min(websiteScore + ratingScore + reviewsScore + contactScore + activeScore, 100);

    // Classify Priority
    let priority: LeadPriority;
    if (totalScore >= 80) {
      priority = LeadPriority.HOT;
    } else if (totalScore >= 50) {
      priority = LeadPriority.WARM;
    } else {
      priority = LeadPriority.COLD;
    }

    return {
      websiteScore,
      websiteStatus,
      ratingScore,
      reviewsScore,
      contactScore,
      activeScore,
      totalScore,
      priority,
    };
  }

  async calculateLeadScore(organizationId: string, leadId: string) {
    const lead = await prisma.lead.findFirst({
      where: { id: leadId, organizationId },
      include: {
        websiteChecks: { orderBy: { createdAt: 'desc' }, take: 1 },
        contacts: true,
      },
    });

    if (!lead) {
      throw new NotFoundError('Lead not found');
    }

    const latestCheck = lead.websiteChecks[0];
    const breakdown = this.computeDeterministicBreakdown(lead, latestCheck);

    // Upsert LeadScore record
    const leadScore = await prisma.leadScore.upsert({
      where: { leadId: lead.id },
      create: {
        leadId: lead.id,
        totalScore: breakdown.totalScore,
        priority: breakdown.priority,
        breakdown: breakdown as any,
        calculatedAt: new Date(),
      },
      update: {
        totalScore: breakdown.totalScore,
        priority: breakdown.priority,
        breakdown: breakdown as any,
        calculatedAt: new Date(),
      },
    });

    // Update Lead table summary fields
    await prisma.lead.update({
      where: { id: lead.id },
      data: {
        totalScore: breakdown.totalScore,
        priority: breakdown.priority,
      },
    });

    return leadScore;
  }

  async getLeadScore(organizationId: string, leadId: string) {
    const score = await prisma.leadScore.findFirst({
      where: { leadId, lead: { organizationId } },
      include: { lead: true },
    });

    if (!score) {
      // If score hasn't been calculated yet, calculate now
      return this.calculateLeadScore(organizationId, leadId);
    }

    return score;
  }
}

export const leadScoringService = new LeadScoringService();
