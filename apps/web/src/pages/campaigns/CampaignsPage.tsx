import React, { useState, useEffect } from 'react';
import { Send, Plus, Trash2, Users, CheckCircle2 } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { apiClient } from '../../lib/api';
import { useToast } from '../../contexts/ToastContext';

export const CampaignsPage: React.FC = () => {
  const { showToast } = useToast();
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [leads, setLeads] = useState<any[]>([]);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [enrollCampaign, setEnrollCampaign] = useState<any | null>(null);
  const [selectedLeadIds, setSelectedLeadIds] = useState<Set<string>>(new Set());

  const loadData = async () => {
    try {
      const [campRes, leadsRes] = await Promise.all([
        apiClient<any[]>('/campaigns'),
        apiClient<any[]>('/leads?pageSize=50'),
      ]);
      if (campRes.success && campRes.data) setCampaigns(campRes.data);
      if (leadsRes.success && leadsRes.data) setLeads(leadsRes.data);
    } catch {
      // Fallback
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const res = await apiClient<any>('/campaigns', {
        method: 'POST',
        body: JSON.stringify({ name, description, status: 'DRAFT' }),
      });
      if (res.success) {
        showToast('success', 'Campaign Created', `Created "${name}"`);
        setIsCreateOpen(false);
        setName('');
        setDescription('');
        loadData();
      } else {
        showToast('error', 'Failed', res.message);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStatusChange = async (id: string, status: string) => {
    const res = await apiClient<any>(`/campaigns/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (res.success) {
      showToast('success', 'Campaign Updated', `Status set to ${status}`);
      loadData();
    }
  };

  const handleDelete = async (id: string) => {
    const res = await apiClient<any>(`/campaigns/${id}`, { method: 'DELETE' });
    if (res.success) {
      showToast('info', 'Campaign Deleted', 'Removed campaign');
      loadData();
    }
  };

  const toggleLeadSelection = (id: string) => {
    const next = new Set(selectedLeadIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedLeadIds(next);
  };

  const handleEnrollSubmit = async () => {
    if (!enrollCampaign || selectedLeadIds.size === 0) return;
    const res = await apiClient<any>(`/campaigns/${enrollCampaign.id}/leads`, {
      method: 'POST',
      body: JSON.stringify({ leadIds: Array.from(selectedLeadIds) }),
    });
    if (res.success && res.data) {
      showToast('success', 'Leads Enrolled', `Enrolled ${res.data.enrolledCount} lead(s) into "${enrollCampaign.name}"`);
      setEnrollCampaign(null);
      setSelectedLeadIds(new Set());
      loadData();
    } else {
      showToast('error', 'Enrollment Failed', res.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Outreach Campaigns
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Organize target prospects into industry or city campaigns and track engagement.
          </p>
        </div>
        <Button size="sm" onClick={() => setIsCreateOpen(true)}>
          <Plus className="w-3.5 h-3.5 mr-1" /> Create Campaign
        </Button>
      </div>

      {/* Create Modal */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-1">
              Create Outreach Campaign
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Group leads for structured multi-step outreach tracking.
            </p>

            <form onSubmit={handleCreate} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Campaign Name</label>
                <input
                  type="text"
                  placeholder="e.g. Dallas Restaurants Missing Websites Q4"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Description</label>
                <textarea
                  rows={3}
                  placeholder="Target criteria, pitch focus, and goals..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <Button type="button" variant="ghost" size="sm" onClick={() => setIsCreateOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" isLoading={isSubmitting}>
                  Create Campaign
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Enroll Leads Modal */}
      {enrollCampaign && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Enroll Leads into "{enrollCampaign.name}"
              </h3>
              <p className="text-xs text-slate-500">Select leads from your CRM to enroll</p>
            </div>

            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
              {leads.length === 0 ? (
                <p className="text-xs text-slate-500 p-4 text-center">No leads in CRM yet.</p>
              ) : (
                leads.map((l) => (
                  <label
                    key={l.id}
                    className="flex items-center justify-between p-2.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={selectedLeadIds.has(l.id)}
                        onChange={() => toggleLeadSelection(l.id)}
                        className="rounded accent-indigo-600"
                      />
                      <span className="font-semibold">{l.businessName}</span>
                      <span className="text-slate-400">({l.city})</span>
                    </div>
                    <Badge variant="purple" size="sm">Score {l.totalScore}</Badge>
                  </label>
                ))
              )}
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setEnrollCampaign(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={selectedLeadIds.size === 0}
                onClick={handleEnrollSubmit}
              >
                <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Enroll {selectedLeadIds.size} Lead(s)
              </Button>
            </div>
          </div>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Active & Draft Campaigns ({campaigns.length})</CardTitle>
          <CardDescription>Multi-tenant isolated outreach initiatives</CardDescription>
        </CardHeader>
        <CardContent>
          {campaigns.length === 0 ? (
            <EmptyState
              icon={Send}
              title="No campaigns created yet"
              description="Create campaigns to organize leads by industry (e.g., Dallas Dentists Q1, Austin Roofers Missing Websites)."
              actionText="Create First Campaign"
              onAction={() => setIsCreateOpen(true)}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {campaigns.map((c) => (
                <div
                  key={c.id}
                  className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/30 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">{c.name}</h4>
                      <select
                        value={c.status}
                        onChange={(e) => handleStatusChange(c.id, e.target.value)}
                        className="text-[11px] font-semibold px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                      >
                        <option value="DRAFT">DRAFT</option>
                        <option value="ACTIVE">ACTIVE</option>
                        <option value="PAUSED">PAUSED</option>
                        <option value="COMPLETED">COMPLETED</option>
                      </select>
                    </div>
                    {c.description && (
                      <p className="text-xs text-slate-500 mt-1">{c.description}</p>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-200/60 dark:border-slate-700/60">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                      <Users className="w-3.5 h-3.5" /> {c._count?.campaignLeads || 0} enrolled
                    </span>
                    <div className="flex items-center gap-2">
                      <Button size="sm" variant="outline" onClick={() => setEnrollCampaign(c)}>
                        Enroll Leads
                      </Button>
                      <button
                        onClick={() => handleDelete(c.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
