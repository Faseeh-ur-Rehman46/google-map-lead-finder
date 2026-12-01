import {
  prisma,
  LeadStatus,
  LeadPriority,
  WebsiteStatus,
  EmailDirection,
  EmailDraftStatus,
  FollowUpStatus,
  JobStatus,
} from '@leadfinder/database';

export function safeRatePercent(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  return Number(((numerator / denominator) * 100).toFixed(1));
}

export function computeConversionMetrics(input: {
  totalLeads: number;
  hotLeads: number;
  warmLeads: number;
  contactedOrBeyond: number;
  interestedOrBeyond: number;
  meetingsOrBeyond: number;
  wonLeads: number;
}) {
  const qualifiedTotal = input.hotLeads + input.warmLeads;
  return {
    qualificationRate: safeRatePercent(qualifiedTotal, input.totalLeads),
    contactRate: safeRatePercent(input.contactedOrBeyond, input.totalLeads),
    interestRate: safeRatePercent(input.interestedOrBeyond, input.contactedOrBeyond),
    meetingRate: safeRatePercent(input.meetingsOrBeyond, input.contactedOrBeyond),
    winRate: safeRatePercent(input.wonLeads, input.totalLeads),
    closeRateFromContacted: safeRatePercent(input.wonLeads, input.contactedOrBeyond),
  };
}

export function computeEmailMetrics(input: {
  outboundSent: number;
  repliedCount: number;
  bouncedCount: number;
  openedCount: number;
}) {
  return {
    replyRate: safeRatePercent(input.repliedCount, input.outboundSent),
    bounceRate: safeRatePercent(input.bouncedCount, input.outboundSent),
    openRate: safeRatePercent(input.openedCount, input.outboundSent),
    deliveryRate: safeRatePercent(
      Math.max(input.outboundSent - input.bouncedCount, 0),
      input.outboundSent
    ),
  };
}

const PIPELINE_ORDER: LeadStatus[] = [
  LeadStatus.NEW,
  LeadStatus.QUALIFIED,
  LeadStatus.CONTACTED,
  LeadStatus.FOLLOW_UP,
  LeadStatus.INTERESTED,
  LeadStatus.MEETING,
  LeadStatus.PROPOSAL,
  LeadStatus.WON,
  LeadStatus.LOST,
  LeadStatus.DO_NOT_CONTACT,
];

const CONTACTED_STAGES = new Set<string>([
  LeadStatus.CONTACTED,
  LeadStatus.FOLLOW_UP,
  LeadStatus.INTERESTED,
  LeadStatus.MEETING,
  LeadStatus.PROPOSAL,
  LeadStatus.WON,
  LeadStatus.LOST,
]);

const INTERESTED_STAGES = new Set<string>([
  LeadStatus.INTERESTED,
  LeadStatus.MEETING,
  LeadStatus.PROPOSAL,
  LeadStatus.WON,
]);

const MEETING_STAGES = new Set<string>([
  LeadStatus.MEETING,
  LeadStatus.PROPOSAL,
  LeadStatus.WON,
]);

const OPPORTUNITY_WEBSITE_STATUSES = new Set<string>([
  WebsiteStatus.VERIFIED_MISSING,
  WebsiteStatus.BROKEN,
  WebsiteStatus.OUTDATED,
  WebsiteStatus.BASIC,
]);

export class AnalyticsService {
  async getOverview(organizationId: string) {
    const [leads, websiteChecks, drafts, messages, discoveryJobsCount, locationsCount] =
      await Promise.all([
        prisma.lead.findMany({
          where: { organizationId },
          select: {
            id: true,
            category: true,
            status: true,
            priority: true,
            totalScore: true,
          },
        }),
        prisma.websiteCheck.findMany({
          where: { lead: { organizationId } },
          select: { leadId: true, status: true, checkedAt: true },
          orderBy: { checkedAt: 'desc' },
        }),
        prisma.emailDraft.findMany({
          where: { organizationId },
          select: { status: true },
        }),
        prisma.emailMessage.findMany({
          where: { organizationId },
          select: {
            direction: true,
            repliedAt: true,
            bouncedAt: true,
            openedAt: true,
          },
        }),
        prisma.discoveryJob.count({ where: { organizationId } }),
        prisma.location.count({ where: { organizationId } }),
      ]);

    const totalLeads = leads.length;
    const hotLeads = leads.filter((l) => l.priority === LeadPriority.HOT).length;
    const warmLeads = leads.filter((l) => l.priority === LeadPriority.WARM).length;
    const coldLeads = leads.filter((l) => l.priority === LeadPriority.COLD).length;
    const wonLeads = leads.filter((l) => l.status === LeadStatus.WON).length;
    const contactedOrBeyond = leads.filter((l) => CONTACTED_STAGES.has(l.status)).length;
    const interestedOrBeyond = leads.filter((l) => INTERESTED_STAGES.has(l.status)).length;
    const meetingsOrBeyond = leads.filter((l) => MEETING_STAGES.has(l.status)).length;

    // Deduplicate latest website check per lead
    const latestCheckByLead = new Map<string, WebsiteStatus>();
    for (const check of websiteChecks) {
      if (!latestCheckByLead.has(check.leadId)) {
        latestCheckByLead.set(check.leadId, check.status);
      }
    }

    const websiteCounts: Record<string, number> = {
      VERIFIED_MISSING: 0,
      BROKEN: 0,
      OUTDATED: 0,
      BASIC: 0,
      UNVERIFIED: 0,
      PROFESSIONAL: 0,
    };
    let websiteOpportunities = 0;

    for (const status of latestCheckByLead.values()) {
      websiteCounts[status] = (websiteCounts[status] || 0) + 1;
      if (OPPORTUNITY_WEBSITE_STATUSES.has(status)) {
        websiteOpportunities++;
      }
    }

    // Pipeline funnel
    const statusMap = new Map<string, number>();
    for (const l of leads) {
      statusMap.set(l.status, (statusMap.get(l.status) || 0) + 1);
    }
    const pipelineFunnel = PIPELINE_ORDER.map((status) => ({
      status,
      label: status.replace(/_/g, ' '),
      count: statusMap.get(status) || 0,
    }));

    // Category breakdown
    const categoryStats = new Map<string, { count: number; scoreSum: number; hotCount: number }>();
    for (const l of leads) {
      const existing = categoryStats.get(l.category) || { count: 0, scoreSum: 0, hotCount: 0 };
      existing.count++;
      existing.scoreSum += l.totalScore;
      if (l.priority === LeadPriority.HOT) existing.hotCount++;
      categoryStats.set(l.category, existing);
    }
    const categoryBreakdown = Array.from(categoryStats.entries())
      .map(([category, data]) => ({
        category,
        count: data.count,
        avgScore: data.count > 0 ? Math.round(data.scoreSum / data.count) : 0,
        hotCount: data.hotCount,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    // Email counts
    const outboundMessages = messages.filter((m) => m.direction === EmailDirection.OUTBOUND);
    const inboundMessages = messages.filter((m) => m.direction === EmailDirection.INBOUND);
    const repliedCount = Math.max(
      outboundMessages.filter((m) => Boolean(m.repliedAt)).length,
      inboundMessages.filter((m) => !m.bouncedAt).length
    );
    const bouncedCount = outboundMessages.filter((m) => Boolean(m.bouncedAt)).length;
    const openedCount = outboundMessages.filter((m) => Boolean(m.openedAt)).length;

    const conversion = computeConversionMetrics({
      totalLeads,
      hotLeads,
      warmLeads,
      contactedOrBeyond,
      interestedOrBeyond,
      meetingsOrBeyond,
      wonLeads,
    });

    const emailMetrics = computeEmailMetrics({
      outboundSent: outboundMessages.length,
      repliedCount,
      bouncedCount,
      openedCount,
    });

    return {
      summary: {
        totalLeads,
        hotLeads,
        warmLeads,
        coldLeads,
        qualifiedLeads: hotLeads + warmLeads,
        websiteOpportunities,
        websitesVerifiedCount: latestCheckByLead.size,
        pendingDrafts: drafts.filter((d) => d.status === EmailDraftStatus.DRAFT).length,
        approvedDrafts: drafts.filter((d) => d.status === EmailDraftStatus.APPROVED).length,
        emailsSent: outboundMessages.length,
        repliesReceived: repliedCount,
        dealsWon: wonLeads,
        discoveryJobsCount,
        locationsCount,
        ...conversion,
        ...emailMetrics,
      },
      priorityDistribution: [
        { name: 'Hot (80–100)', priority: LeadPriority.HOT, count: hotLeads, color: '#ef4444' },
        { name: 'Warm (50–79)', priority: LeadPriority.WARM, count: warmLeads, color: '#f59e0b' },
        { name: 'Cold (0–49)', priority: LeadPriority.COLD, count: coldLeads, color: '#64748b' },
      ],
      pipelineFunnel,
      websiteOpportunities: Object.entries(websiteCounts).map(([status, count]) => ({
        status,
        label: status.replace(/_/g, ' '),
        count,
      })),
      categoryBreakdown,
    };
  }

  async getDiscoveryAnalytics(organizationId: string) {
    const [jobs, placeRefsCount, activeConfigsCount] = await Promise.all([
      prisma.discoveryJob.findMany({
        where: { organizationId },
        orderBy: { createdAt: 'desc' },
        take: 30,
        include: {
          searchConfig: { select: { name: true, category: true } },
        },
      }),
      prisma.placeReference.count({ where: { organizationId } }),
      prisma.searchConfig.count({ where: { organizationId, isActive: true } }),
    ]);

    const completedJobs = jobs.filter((j) => j.status === JobStatus.COMPLETED);
    const failedJobs = jobs.filter((j) => j.status === JobStatus.FAILED);
    const totalFound = jobs.reduce((sum, j) => sum + j.totalFound, 0);
    const totalQualified = jobs.reduce((sum, j) => sum + j.totalQualified, 0);

    return {
      totalJobs: jobs.length,
      completedJobs: completedJobs.length,
      failedJobs: failedJobs.length,
      completionRate: safeRatePercent(completedJobs.length, jobs.length),
      totalPlacesFound: totalFound,
      totalLeadsImported: totalQualified,
      uniquePlaceReferences: placeRefsCount,
      activeScheduledConfigs: activeConfigsCount,
      recentJobs: jobs.slice(0, 10),
    };
  }

  async getEmailAnalytics(organizationId: string) {
    const [drafts, messages, followUps, suppressionsCount] = await Promise.all([
      prisma.emailDraft.findMany({
        where: { organizationId },
        select: { status: true },
      }),
      prisma.emailMessage.findMany({
        where: { organizationId },
        select: {
          direction: true,
          repliedAt: true,
          bouncedAt: true,
          openedAt: true,
          sentAt: true,
          createdAt: true,
        },
      }),
      prisma.followUp.findMany({
        where: { organizationId },
        select: { status: true, cancelReason: true },
      }),
      prisma.suppression.count({ where: { organizationId } }),
    ]);

    const outbound = messages.filter((m) => m.direction === EmailDirection.OUTBOUND);
    const inbound = messages.filter((m) => m.direction === EmailDirection.INBOUND);
    const repliedCount = Math.max(
      outbound.filter((m) => Boolean(m.repliedAt)).length,
      inbound.filter((m) => !m.bouncedAt).length
    );
    const bouncedCount = outbound.filter((m) => Boolean(m.bouncedAt)).length;
    const openedCount = outbound.filter((m) => Boolean(m.openedAt)).length;

    const rates = computeEmailMetrics({
      outboundSent: outbound.length,
      repliedCount,
      bouncedCount,
      openedCount,
    });

    return {
      drafts: {
        draft: drafts.filter((d) => d.status === EmailDraftStatus.DRAFT).length,
        approved: drafts.filter((d) => d.status === EmailDraftStatus.APPROVED).length,
        sent: drafts.filter((d) => d.status === EmailDraftStatus.SENT).length,
        rejected: drafts.filter((d) => d.status === EmailDraftStatus.REJECTED).length,
      },
      messages: {
        outboundSent: outbound.length,
        inboundReplies: repliedCount,
        bounced: bouncedCount,
        opened: openedCount,
        ...rates,
      },
      followUps: {
        pending: followUps.filter((f) => f.status === FollowUpStatus.PENDING).length,
        sent: followUps.filter((f) => f.status === FollowUpStatus.SENT).length,
        cancelled: followUps.filter((f) => f.status === FollowUpStatus.CANCELLED).length,
      },
      suppressionsCount,
    };
  }

  async getCampaignAnalytics(organizationId: string) {
    const campaigns = await prisma.campaign.findMany({
      where: { organizationId },
      include: {
        campaignLeads: {
          include: {
            lead: {
              select: {
                id: true,
                status: true,
                priority: true,
                totalScore: true,
                emailMessages: {
                  select: { direction: true, repliedAt: true },
                },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return campaigns.map((c) => {
      const enrolled = c.campaignLeads.length;
      const leads = c.campaignLeads.map((cl) => cl.lead);
      const contacted = leads.filter((l) => CONTACTED_STAGES.has(l.status)).length;
      const interested = leads.filter((l) => INTERESTED_STAGES.has(l.status)).length;
      const won = leads.filter((l) => l.status === LeadStatus.WON).length;
      const repliedLeads = leads.filter((l) =>
        l.emailMessages.some((m) => m.direction === EmailDirection.INBOUND || Boolean(m.repliedAt))
      ).length;
      const avgScore =
        enrolled > 0
          ? Math.round(leads.reduce((acc, l) => acc + l.totalScore, 0) / enrolled)
          : 0;

      return {
        id: c.id,
        name: c.name,
        status: c.status,
        enrolledLeads: enrolled,
        contactedLeads: contacted,
        repliedLeads,
        interestedLeads: interested,
        wonLeads: won,
        avgLeadScore: avgScore,
        replyRate: safeRatePercent(repliedLeads, contacted || enrolled),
        conversionRate: safeRatePercent(won, enrolled),
        createdAt: c.createdAt,
      };
    });
  }
}

export const analyticsService = new AnalyticsService();
