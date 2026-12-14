import React, { useState, useEffect } from 'react';
import {
  Users2,
  Filter,
  Download,
  Search,
  ExternalLink,
  Flame,
  Globe2,
  Phone,
  ArrowRight,
  Trash2,
  UserCheck,
  CheckSquare,
  Square,
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { useNavigate } from 'react-router-dom';
import { apiClient } from '../../lib/api';
import { useToast } from '../../contexts/ToastContext';
import { BUSINESS_CATEGORIES } from '@leadfinder/shared';

export const LeadsCrmPage: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState('ALL');
  const [selectedPriority, setSelectedPriority] = useState('ALL');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [leads, setLeads] = useState<any[]>([]);
  const [selectedLeads, setSelectedLeads] = useState<Set<string>>(new Set());
  const [members, setMembers] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const statusTabs = [
    { key: 'ALL', label: 'All Leads' },
    { key: 'NEW', label: 'New' },
    { key: 'QUALIFIED', label: 'Qualified' },
    { key: 'CONTACTED', label: 'Contacted' },
    { key: 'FOLLOW_UP', label: 'Follow-up' },
    { key: 'INTERESTED', label: 'Interested' },
    { key: 'MEETING', label: 'Meeting' },
    { key: 'PROPOSAL', label: 'Proposal' },
    { key: 'WON', label: 'Won' },
    { key: 'LOST', label: 'Lost' },
    { key: 'DO_NOT_CONTACT', label: 'Do Not Contact' },
  ];

  const loadLeads = async () => {
    setIsLoading(true);
    try {
      const queryParams = new URLSearchParams();
      if (activeTab !== 'ALL') queryParams.set('status', activeTab);
      if (selectedPriority !== 'ALL') queryParams.set('priority', selectedPriority);
      if (selectedCategory !== 'ALL') queryParams.set('category', selectedCategory);
      if (searchQuery) queryParams.set('search', searchQuery);

      const res = await apiClient<any[]>(`/leads?${queryParams.toString()}`);
      if (res.success && res.data) {
        setLeads(res.data);
      }
    } catch {
      // Fallback
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadLeads();
    setSelectedLeads(new Set());
  }, [activeTab, selectedPriority, selectedCategory]);

  useEffect(() => {
    async function loadMembers() {
      try {
        const res = await apiClient<any[]>('/users');
        if (res.success && res.data) setMembers(res.data);
      } catch {
        // Fallback
      }
    }
    loadMembers();
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadLeads();
  };

  const toggleSelectLead = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const next = new Set(selectedLeads);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedLeads(next);
  };

  const toggleSelectAll = () => {
    if (selectedLeads.size === leads.length) {
      setSelectedLeads(new Set());
    } else {
      setSelectedLeads(new Set(leads.map((l) => l.id)));
    }
  };

  // Bulk Actions
  const handleBulkStatusChange = async (newStatus: string) => {
    if (selectedLeads.size === 0) return;
    try {
      const res = await apiClient<any>('/leads/bulk/status', {
        method: 'POST',
        body: JSON.stringify({
          leadIds: Array.from(selectedLeads),
          status: newStatus,
        }),
      });

      if (res.success) {
        showToast('success', 'Status Updated', `Updated ${selectedLeads.size} leads to ${newStatus}`);
        loadLeads();
        setSelectedLeads(new Set());
      }
    } catch (err: any) {
      showToast('error', 'Error', err.message);
    }
  };

  const handleBulkAssign = async (userId: string) => {
    if (selectedLeads.size === 0) return;
    try {
      const res = await apiClient<any>('/leads/bulk/assign', {
        method: 'POST',
        body: JSON.stringify({
          leadIds: Array.from(selectedLeads),
          userId: userId || null,
        }),
      });

      if (res.success) {
        showToast('success', 'Leads Assigned', `Assigned ${selectedLeads.size} leads successfully`);
        loadLeads();
        setSelectedLeads(new Set());
      }
    } catch (err: any) {
      showToast('error', 'Error', err.message);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedLeads.size === 0) return;
    if (!confirm(`Permanently delete ${selectedLeads.size} selected leads?`)) return;

    try {
      const res = await apiClient<any>('/leads/bulk/delete', {
        method: 'POST',
        body: JSON.stringify({
          leadIds: Array.from(selectedLeads),
        }),
      });

      if (res.success) {
        showToast('success', 'Deleted', `Removed ${selectedLeads.size} leads`);
        loadLeads();
        setSelectedLeads(new Set());
      }
    } catch (err: any) {
      showToast('error', 'Error', err.message);
    }
  };

  const handleDemoPitch = async (e: React.MouseEvent, leadId: string) => {
    e.stopPropagation();
    try {
      const res = await apiClient<any>('/demo-sites/pitch', {
        method: 'POST',
        body: JSON.stringify({ leadId, autoSend: false }),
      });
      if (res.success && res.data?.demoUrl) {
        window.open(res.data.demoUrl, '_blank', 'noreferrer');
        showToast(
          'success',
          'Demo Website + Pitch Ready',
          'Demo site opened in a new tab and your 5-minute meeting email draft is ready in Email Center.'
        );
      }
    } catch (err: any) {
      showToast('error', 'Demo Pitch Failed', err.message);
    }
  };

  const handleExportCsv = () => {
    const token = localStorage.getItem('leadfinder_token');
    const queryParams = new URLSearchParams();
    if (activeTab !== 'ALL') queryParams.set('status', activeTab);
    if (selectedPriority !== 'ALL') queryParams.set('priority', selectedPriority);
    if (selectedCategory !== 'ALL') queryParams.set('category', selectedCategory);

    // Direct download trigger with authorization
    fetch(`/api/v1/exports/leads?${queryParams.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.blob())
      .then((blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `leads-export-${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        showToast('success', 'Export Ready', 'Downloaded filtered CSV dataset.');
      })
      .catch((err) => showToast('error', 'Export Failed', err.message));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Leads CRM & Pipeline
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Manage prospects across 10 pipeline stages, assign team owners, and perform bulk workflow operations.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleExportCsv}>
            <Download className="w-3.5 h-3.5 mr-1" /> Export CSV
          </Button>
          <Button size="sm" onClick={() => navigate('/discovery')}>
            <Users2 className="w-3.5 h-3.5 mr-1" /> Discover Leads
          </Button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 border-b border-slate-200 dark:border-slate-800">
        {statusTabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-xl whitespace-nowrap transition-colors ${
              activeTab === tab.key
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedPriority}
            onChange={(e) => setSelectedPriority(e.target.value)}
            className="text-xs p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
          >
            <option value="ALL">All Priorities</option>
            <option value="HOT">Hot Priority (80–100)</option>
            <option value="WARM">Warm Priority (50–79)</option>
            <option value="COLD">Cold Priority (0–49)</option>
          </select>

          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="text-xs p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
          >
            <option value="ALL">All Categories</option>
            {BUSINESS_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <form onSubmit={handleSearchSubmit} className="relative w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search business name, city..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </form>
      </div>

      {/* Bulk Action Ribbon (Active when leads selected) */}
      {selectedLeads.size > 0 && (
        <div className="p-3 rounded-2xl bg-indigo-50 dark:bg-indigo-950/70 border border-indigo-200 dark:border-indigo-800 flex flex-wrap items-center justify-between gap-3 animate-in slide-in-from-top-2">
          <div className="flex items-center gap-2">
            <Badge variant="purple">{selectedLeads.size} Leads Selected</Badge>
          </div>

          <div className="flex items-center gap-2">
            <select
              onChange={(e) => {
                if (e.target.value) handleBulkStatusChange(e.target.value);
              }}
              defaultValue=""
              className="text-xs p-1.5 rounded-xl border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-800"
            >
              <option value="" disabled>
                Change Pipeline Status...
              </option>
              {statusTabs
                .filter((t) => t.key !== 'ALL')
                .map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.label}
                  </option>
                ))}
            </select>

            {members.length > 0 && (
              <select
                onChange={(e) => handleBulkAssign(e.target.value)}
                defaultValue=""
                className="text-xs p-1.5 rounded-xl border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-800"
              >
                <option value="" disabled>
                  Assign to Member...
                </option>
                <option value="">Unassign</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.firstName} {m.lastName}
                  </option>
                ))}
              </select>
            )}

            <Button size="sm" variant="danger" onClick={handleBulkDelete}>
              <Trash2 className="w-3 h-3 mr-1" /> Delete
            </Button>
          </div>
        </div>
      )}

      {/* Main CRM Table Container */}
      <Card>
        <CardContent className="p-0">
          {leads.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="p-3 w-10 text-center">
                      <input
                        type="checkbox"
                        checked={selectedLeads.size === leads.length && leads.length > 0}
                        onChange={toggleSelectAll}
                        className="rounded accent-indigo-600"
                      />
                    </th>
                    <th className="p-3">Business Name & Address</th>
                    <th className="p-3">Category</th>
                    <th className="p-3">Score & Priority</th>
                    <th className="p-3">Website Status</th>
                    <th className="p-3">Assignee</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {leads.map((lead) => (
                    <tr
                      key={lead.id}
                      onClick={() => navigate(`/crm/${lead.id}`)}
                      className={`hover:bg-slate-50/50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors ${
                        selectedLeads.has(lead.id) ? 'bg-indigo-50/30 dark:bg-indigo-950/20' : ''
                      }`}
                    >
                      <td className="p-3 text-center" onClick={(e) => toggleSelectLead(lead.id, e)}>
                        <input
                          type="checkbox"
                          checked={selectedLeads.has(lead.id)}
                          onChange={() => {}}
                          className="rounded accent-indigo-600"
                        />
                      </td>
                      <td className="p-3">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {lead.businessName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-xs">
                          {lead.address}
                        </div>
                        <a
                          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                            `${lead.businessName} ${lead.address || ''}`.trim()
                          )}`}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline mt-0.5"
                        >
                          Google Maps ↗
                        </a>
                      </td>
                      <td className="p-3">
                        <Badge variant="slate" size="sm">
                          {lead.category}
                        </Badge>
                      </td>
                      <td className="p-3">
                        <div className="flex items-center gap-1.5 font-bold">
                          <span
                            className={
                              lead.priority === 'HOT'
                                ? 'text-rose-600 dark:text-rose-400'
                                : lead.priority === 'WARM'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-slate-500'
                            }
                          >
                            {lead.totalScore} / 100
                          </span>
                          <Badge
                            variant={
                              lead.priority === 'HOT'
                                ? 'danger'
                                : lead.priority === 'WARM'
                                ? 'warning'
                                : 'slate'
                            }
                            size="sm"
                          >
                            {lead.priority}
                          </Badge>
                        </div>
                      </td>
                      <td className="p-3">
                        {lead.googleWebsite || lead.verifiedWebsite ? (
                          <span className="text-[11px] text-slate-500 truncate block max-w-[130px]">
                            {(lead.verifiedWebsite || lead.googleWebsite).replace(/^https?:\/\//, '')}
                          </span>
                        ) : (
                          <Badge variant="danger" size="sm">
                            Missing Website
                          </Badge>
                        )}
                      </td>
                      <td className="p-3 text-slate-600 dark:text-slate-300">
                        {lead.assignedTo ? (
                          <span className="text-xs font-medium">
                            {lead.assignedTo.firstName} {lead.assignedTo.lastName}
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400 italic">Unassigned</span>
                        )}
                      </td>
                      <td className="p-3">
                        <Badge variant="default" size="sm">
                          {lead.status.replace(/_/g, ' ')}
                        </Badge>
                      </td>
                      <td className="p-3 text-right whitespace-nowrap space-x-3">
                        <button
                          type="button"
                          onClick={(e) => handleDemoPitch(e, lead.id)}
                          className="text-emerald-600 dark:text-emerald-400 font-semibold hover:underline text-xs"
                        >
                          Demo + Pitch
                        </button>
                        <button className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline text-xs">
                          Inspect →
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-12">
              <EmptyState
                icon={Users2}
                title="No leads matching criteria"
                description="Use the Lead Discovery Engine to discover local businesses and import them into your pipeline."
                actionText="Discover Leads"
                onAction={() => navigate('/discovery')}
              />
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
