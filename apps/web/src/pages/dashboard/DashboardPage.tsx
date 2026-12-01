import React, { useEffect, useState } from 'react';
import {
  Users2,
  Flame,
  Globe,
  Send,
  Sparkles,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import { StatCard } from '../../components/ui/StatCard';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { apiClient } from '../../lib/api';

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { organization } = useAuth();
  const [summary, setSummary] = useState<any | null>(null);

  useEffect(() => {
    async function loadSummary() {
      try {
        const res = await apiClient<any>('/analytics/overview');
        if (res.success && res.data?.summary) {
          setSummary(res.data.summary);
        }
      } catch {
        // Offline fallback keeps safe 0 counts
      }
    }
    loadSummary();
  }, []);

  return (
    <div className="space-y-6">
      {/* Top Banner / Welcome */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-6 rounded-3xl bg-gradient-to-r from-indigo-900 via-indigo-800 to-slate-900 text-white shadow-xl">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 backdrop-blur-md text-indigo-200 text-[11px] font-semibold mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            AI Lead Engine • Live Analytics Connected
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
            {organization?.name || 'LeadFinder'} Lead Engine
          </h1>
          <p className="text-xs text-indigo-200/80 mt-1 max-w-xl">
            Discover established businesses with weak or missing websites, qualify deterministically, and dispatch human-approved AI outreach.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <Button
            onClick={() => navigate('/discovery')}
            variant="ghost"
            size="sm"
            className="!bg-white !text-indigo-900 hover:!bg-indigo-50 font-semibold shadow-sm"
          >
            Launch Discovery <ArrowRight className="w-3.5 h-3.5 ml-1" />
          </Button>
        </div>
      </div>

      {/* Live KPI Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Discovered Leads"
          value={summary?.totalLeads ?? 0}
          change={`${summary?.locationsCount ?? 0} saved regions`}
          isPositive={true}
          icon={Users2}
          description="Places verified across configured regions"
        />
        <StatCard
          title="Hot Opportunities"
          value={summary?.hotLeads ?? 0}
          change={`${summary?.qualificationRate ?? 0}% qualified`}
          isPositive={true}
          icon={Flame}
          description="Score 80–100 high-conviction prospects"
        />
        <StatCard
          title="Website Opportunities"
          value={summary?.websiteOpportunities ?? 0}
          change={`${summary?.websitesVerifiedCount ?? 0} verified`}
          isPositive={(summary?.websiteOpportunities ?? 0) > 0}
          icon={Globe}
          description="Confirmed missing, broken, outdated, or basic sites"
        />
        <StatCard
          title="Pending Approval Drafts"
          value={summary?.pendingDrafts ?? 0}
          change={`${summary?.emailsSent ?? 0} sent`}
          isPositive={true}
          icon={Send}
          description="AI drafts awaiting human review before dispatch"
        />
      </div>

      {/* Main Grid: Scoring Breakdown & Platform Status */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Deterministic Lead Scoring Engine (0–100)</CardTitle>
              <CardDescription>
                Transparent, rule-based formula designed to prioritize high-value web design & SEO prospects.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Website Status Criteria
                    </span>
                    <Badge variant="purple" size="sm">Max 35 pts</Badge>
                  </div>
                  <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                    <li className="flex justify-between">
                      <span>• Verified Missing Website:</span>
                      <strong className="text-indigo-600 dark:text-indigo-400">+35 pts</strong>
                    </li>
                    <li className="flex justify-between">
                      <span>• Broken / Unreachable Website:</span>
                      <strong className="text-indigo-600 dark:text-indigo-400">+30 pts</strong>
                    </li>
                    <li className="flex justify-between">
                      <span>• Outdated / Insecure Website:</span>
                      <strong className="text-indigo-600 dark:text-indigo-400">+25 pts</strong>
                    </li>
                    <li className="flex justify-between">
                      <span>• Basic Free Builder:</span>
                      <strong className="text-indigo-600 dark:text-indigo-400">+15 pts</strong>
                    </li>
                  </ul>
                </div>

                <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Reputation & Contact Criteria
                    </span>
                    <Badge variant="purple" size="sm">Max 65 pts</Badge>
                  </div>
                  <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                    <li className="flex justify-between">
                      <span>• Rating ≥ 4.0:</span>
                      <strong className="text-emerald-600 dark:text-emerald-400">+20 pts</strong>
                    </li>
                    <li className="flex justify-between">
                      <span>• Reviews 50–99:</span>
                      <strong className="text-emerald-600 dark:text-emerald-400">+15 pts</strong>
                    </li>
                    <li className="flex justify-between">
                      <span>• Reviews 100+:</span>
                      <strong className="text-emerald-600 dark:text-emerald-400">+25 pts</strong>
                    </li>
                    <li className="flex justify-between">
                      <span>• Valid Phone/Contact:</span>
                      <strong className="text-emerald-600 dark:text-emerald-400">+10 pts</strong>
                    </li>
                    <li className="flex justify-between">
                      <span>• Confirmed Active Business:</span>
                      <strong className="text-emerald-600 dark:text-emerald-400">+10 pts</strong>
                    </li>
                  </ul>
                </div>
              </div>

              <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-3 items-center justify-between">
                <div className="flex items-center gap-2">
                  <Badge variant="danger">Hot Priority (80–100)</Badge>
                  <span className="text-xs text-slate-500">Immediate high-conviction outreach</span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="warning">Warm Priority (50–79)</Badge>
                  <span className="text-xs text-slate-500">Qualified opportunity</span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="slate">Cold Priority (0–49)</Badge>
                  <span className="text-xs text-slate-500">Low fit / modern site</span>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Discovery Quick Start</CardTitle>
              <CardDescription>
                Configure target industry categories and geographic radii for Places API discovery.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {['Restaurants', 'Clinics & Dental', 'Car Dealerships', 'Roofing & HVAC'].map((cat) => (
                  <button
                    key={cat}
                    onClick={() => navigate('/discovery')}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-indigo-500 hover:bg-indigo-50/30 dark:hover:bg-indigo-950/20 text-left transition-all group"
                  >
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                      {cat}
                    </p>
                    <span className="text-[10px] text-slate-400">Find in area →</span>
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Platform Subsystems</CardTitle>
              <CardDescription>Active LeadFinder modules</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {[
                { name: 'REST API & Auth', sub: 'Express + Argon2id + JWT', badge: 'Active' },
                { name: 'Google Places API (New)', sub: 'Field masks + Place ID dedupe', badge: 'Active' },
                { name: 'SSRF-Guarded Web Checker', sub: 'Independent search + Scoring', badge: 'Active' },
                { name: 'CRM & CSV Exports', sub: '10-stage pipeline + Bulk ops', badge: 'Active' },
                { name: 'AI Email & Reply Sync', sub: 'AES-256-GCM + Approval gate', badge: 'Active' },
                { name: 'BullMQ Automation Workers', sub: 'Discovery, Follow-up, Mail Sync', badge: 'Active' },
              ].map((svc) => (
                <div
                  key={svc.name}
                  className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-2 h-2 rounded-full bg-emerald-500" />
                    <div>
                      <p className="text-xs font-semibold">{svc.name}</p>
                      <p className="text-[10px] text-slate-400">{svc.sub}</p>
                    </div>
                  </div>
                  <Badge variant="success" size="sm">{svc.badge}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                Data Provenance & Policy
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                LeadFinder stores durable Place IDs with independent data provenance. Website checks verify domains independently. Every AI outreach email requires human approval before sending.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};
