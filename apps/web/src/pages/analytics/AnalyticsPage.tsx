import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  Users,
  Globe,
  Mail,
  RefreshCw,
  Award,
  Compass,
  Send,
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { StatCard } from '../../components/ui/StatCard';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { apiClient } from '../../lib/api';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';

export const AnalyticsPage: React.FC = () => {
  const [overview, setOverview] = useState<any | null>(null);
  const [discoveryStats, setDiscoveryStats] = useState<any | null>(null);
  const [emailStats, setEmailStats] = useState<any | null>(null);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const loadAnalytics = async () => {
    setIsLoading(true);
    try {
      const [ovRes, discRes, emailRes, campRes] = await Promise.all([
        apiClient<any>('/analytics/overview'),
        apiClient<any>('/analytics/discovery'),
        apiClient<any>('/analytics/email'),
        apiClient<any[]>('/analytics/campaigns'),
      ]);
      if (ovRes.success && ovRes.data) setOverview(ovRes.data);
      if (discRes.success && discRes.data) setDiscoveryStats(discRes.data);
      if (emailRes.success && emailRes.data) setEmailStats(emailRes.data);
      if (campRes.success && campRes.data) setCampaigns(campRes.data);
    } catch {
      // Graceful offline fallback
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, []);

  const summary = overview?.summary || {
    totalLeads: 0,
    hotLeads: 0,
    qualifiedLeads: 0,
    qualificationRate: 0,
    websiteOpportunities: 0,
    emailsSent: 0,
    repliesReceived: 0,
    replyRate: 0,
    bounceRate: 0,
    dealsWon: 0,
    winRate: 0,
  };

  const priorityData = overview?.priorityDistribution || [
    { name: 'Hot (80–100)', count: 0, color: '#ef4444' },
    { name: 'Warm (50–79)', count: 0, color: '#f59e0b' },
    { name: 'Cold (0–49)', count: 0, color: '#64748b' },
  ];

  const pipelineFunnel = overview?.pipelineFunnel || [];
  const websiteOpportunityData = overview?.websiteOpportunities || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Analytics & Conversion Intelligence
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Live tenant-isolated metrics for discovery yield, deterministic qualification, website opportunities, outreach performance, and campaign ROI.
          </p>
        </div>
        <Button size="sm" variant="outline" isLoading={isLoading} onClick={loadAnalytics}>
          <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Refresh Metrics
        </Button>
      </div>

      {/* Top KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Discovered Leads"
          value={summary.totalLeads}
          change={`${summary.hotLeads} Hot`}
          isPositive={true}
          icon={Globe}
          description={`${summary.websiteOpportunities} weak/missing website opportunities`}
        />
        <StatCard
          title="Qualification Rate"
          value={`${summary.qualificationRate}%`}
          change={`${summary.qualifiedLeads} qualified`}
          isPositive={true}
          icon={TrendingUp}
          description="Hot + Warm leads / total leads"
        />
        <StatCard
          title="Outreach Reply Rate"
          value={`${summary.replyRate}%`}
          change={`${summary.emailsSent} sent`}
          isPositive={summary.replyRate > 0}
          icon={Mail}
          description={`${summary.repliesReceived} replies • ${summary.bounceRate}% bounce`}
        />
        <StatCard
          title="Deals Won"
          value={summary.dealsWon}
          change={`${summary.winRate}% win rate`}
          isPositive={summary.dealsWon > 0}
          icon={Award}
          description="Closed-won CRM conversions"
        />
      </div>

      {/* Charts Row 1: Priority Distribution & Website Opportunity Statuses */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Lead Priority Distribution</CardTitle>
            <CardDescription>Hot (80–100), Warm (50–79), and Cold (0–49) breakdown</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={priorityData}
                  dataKey="count"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={80}
                  label={({ name, value }) => `${name}: ${value}`}
                >
                  {priorityData.map((entry: any, idx: number) => (
                    <Cell key={idx} fill={entry.color || '#6366f1'} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Website Opportunity Breakdown</CardTitle>
            <CardDescription>Verified website classifications across analyzed leads</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            {websiteOpportunityData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={websiteOpportunityData}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="label" fontSize={10} stroke="#888" />
                  <YAxis fontSize={11} stroke="#888" allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#6366f1" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">
                No website verification records yet.
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Charts Row 2: CRM Conversion Funnel */}
      <Card>
        <CardHeader>
          <CardTitle>CRM Pipeline Conversion Funnel</CardTitle>
          <CardDescription>Distribution of prospects across all 10 lifecycle stages</CardDescription>
        </CardHeader>
        <CardContent className="h-64">
          {pipelineFunnel.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={pipelineFunnel}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="label" fontSize={10} stroke="#888" />
                <YAxis fontSize={11} stroke="#888" allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" fill="#4f46e5" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center text-xs text-slate-500">
              No leads in pipeline yet.
            </div>
          )}
        </CardContent>
      </Card>

      {/* Discovery & Email Performance Summaries */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Compass className="w-4 h-4 text-indigo-600" />
              Discovery Engine Performance
            </CardTitle>
            <CardDescription>Places scanned, imported, and background job completion</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Total Discovery Jobs</span>
              <strong>{discoveryStats?.totalJobs ?? 0}</strong>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Job Completion Rate</span>
              <strong>{discoveryStats?.completionRate ?? 0}%</strong>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Unique Place IDs Indexed</span>
              <strong>{discoveryStats?.uniquePlaceReferences ?? 0}</strong>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-slate-500">Active Scheduled Searches</span>
              <strong>{discoveryStats?.activeScheduledConfigs ?? 0}</strong>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Send className="w-4 h-4 text-indigo-600" />
              Email & Follow-up Performance
            </CardTitle>
            <CardDescription>Draft review queue, delivery health, and cadence state</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Drafts Pending / Approved / Sent</span>
              <strong>
                {emailStats?.drafts?.draft ?? 0} / {emailStats?.drafts?.approved ?? 0} /{' '}
                {emailStats?.drafts?.sent ?? 0}
              </strong>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Delivery Rate</span>
              <strong>{emailStats?.messages?.deliveryRate ?? 0}%</strong>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Follow-ups Pending / Cancelled</span>
              <strong>
                {emailStats?.followUps?.pending ?? 0} / {emailStats?.followUps?.cancelled ?? 0}
              </strong>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-slate-500">Active Suppressions / Opt-Outs</span>
              <strong>{emailStats?.suppressionsCount ?? 0}</strong>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Campaign Conversion Table */}
      <Card>
        <CardHeader>
          <CardTitle>Campaign Performance & Conversion Table</CardTitle>
          <CardDescription>Per-campaign enrollment, outreach replies, and closed deals</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {campaigns.length === 0 ? (
            <div className="p-8">
              <EmptyState
                icon={Users}
                title="No campaign analytics yet"
                description="Create a campaign and enroll CRM leads to compare outreach performance by campaign."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[10px] uppercase text-slate-500 font-semibold">
                  <tr>
                    <th className="p-3">Campaign</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Enrolled</th>
                    <th className="p-3">Avg Score</th>
                    <th className="p-3">Contacted</th>
                    <th className="p-3">Replied</th>
                    <th className="p-3">Reply Rate</th>
                    <th className="p-3">Won</th>
                    <th className="p-3">Conversion</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {campaigns.map((c) => (
                    <tr key={c.id}>
                      <td className="p-3 font-semibold text-slate-900 dark:text-slate-100">{c.name}</td>
                      <td className="p-3">
                        <Badge variant={c.status === 'ACTIVE' ? 'success' : 'slate'} size="sm">
                          {c.status}
                        </Badge>
                      </td>
                      <td className="p-3">{c.enrolledLeads}</td>
                      <td className="p-3 font-mono">{c.avgLeadScore}</td>
                      <td className="p-3">{c.contactedLeads}</td>
                      <td className="p-3">{c.repliedLeads}</td>
                      <td className="p-3 font-semibold text-indigo-600 dark:text-indigo-400">
                        {c.replyRate}%
                      </td>
                      <td className="p-3 font-semibold text-emerald-600 dark:text-emerald-400">
                        {c.wonLeads}
                      </td>
                      <td className="p-3 font-semibold">{c.conversionRate}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
