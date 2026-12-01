import React, { useState, useEffect } from 'react';
import {
  CalendarClock,
  Plus,
  RefreshCw,
  Ban,
  CheckCircle2,
  Play,
  MailCheck,
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { DEFAULT_FOLLOWUP_DAYS } from '@leadfinder/shared';
import { apiClient } from '../../lib/api';
import { useToast } from '../../contexts/ToastContext';

export const FollowupsPage: React.FC = () => {
  const { showToast } = useToast();
  const [followUps, setFollowUps] = useState<any[]>([]);
  const [leads, setLeads] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'SENT' | 'CANCELLED'>('ALL');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [intervalsText, setIntervalsText] = useState('3, 7, 14');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  const loadData = async () => {
    try {
      const qs = statusFilter === 'ALL' ? '' : `?status=${statusFilter}`;
      const [fuRes, leadsRes] = await Promise.all([
        apiClient<any[]>(`/followups${qs}`),
        apiClient<any[]>('/leads?pageSize=50'),
      ]);
      if (fuRes.success && fuRes.data) setFollowUps(fuRes.data);
      if (leadsRes.success && leadsRes.data) {
        setLeads(leadsRes.data);
        if (leadsRes.data.length > 0 && !selectedLeadId) {
          setSelectedLeadId(leadsRes.data[0].id);
        }
      }
    } catch {
      // Fallback
    }
  };

  useEffect(() => {
    loadData();
  }, [statusFilter]);

  const handleSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLeadId) {
      showToast('error', 'Select Lead', 'Choose a lead first');
      return;
    }
    const intervalsDays = intervalsText
      .split(',')
      .map((s) => parseInt(s.trim(), 10))
      .filter((n) => !isNaN(n) && n > 0);

    setIsSubmitting(true);
    try {
      const res = await apiClient<any>('/followups/schedule', {
        method: 'POST',
        body: JSON.stringify({
          leadId: selectedLeadId,
          intervalsDays: intervalsDays.length > 0 ? intervalsDays : [3, 7, 14],
        }),
      });
      if (res.success) {
        showToast('success', 'Cadence Scheduled', `Scheduled ${intervalsDays.length} follow-up touchpoints.`);
        setIsModalOpen(false);
        loadData();
      } else {
        showToast('error', 'Schedule Failed', res.message);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancel = async (id: string) => {
    const res = await apiClient<any>(`/followups/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'MANUAL_CANCEL' }),
    });
    if (res.success) {
      showToast('info', 'Follow-up Cancelled', 'Removed from active cadence.');
      loadData();
    }
  };

  const handleSyncReplies = async () => {
    setIsSyncing(true);
    try {
      const res = await apiClient<any>('/email/sync-replies', { method: 'POST' });
      if (res.success && res.data) {
        showToast(
          'success',
          'Reply Sync Completed',
          res.data.message ||
            `Checked ${res.data.threadsChecked} threads, recorded ${res.data.newRepliesRecorded} new replies.`
        );
        loadData();
      } else {
        showToast('error', 'Sync Failed', res.message);
      }
    } finally {
      setIsSyncing(false);
    }
  };

  const handleProcessDue = async () => {
    const res = await apiClient<any>('/followups/process-due', { method: 'POST' });
    if (res.success && res.data) {
      showToast(
        'success',
        'Due Follow-ups Processed',
        `Evaluated ${res.data.evaluated}: ${res.data.draftsQueued} draft(s) queued for approval, ${res.data.cancelledCount} auto-cancelled.`
      );
      loadData();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Follow-up Sequencing & Reply Sync
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Day 3, Day 7, and Day 14 follow-up queues with automatic cancellation on replies, bounces, or opt-outs.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" isLoading={isSyncing} onClick={handleSyncReplies}>
            <MailCheck className="w-3.5 h-3.5 mr-1.5" /> Sync Gmail Replies
          </Button>
          <Button size="sm" variant="outline" onClick={handleProcessDue}>
            <Play className="w-3.5 h-3.5 mr-1.5" /> Evaluate Due Queue
          </Button>
          <Button size="sm" onClick={() => setIsModalOpen(true)}>
            <Plus className="w-3.5 h-3.5 mr-1" /> Schedule Cadence
          </Button>
        </div>
      </div>

      {/* Default Cadence Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {DEFAULT_FOLLOWUP_DAYS.map((day, idx) => (
          <Card key={day} className="p-4 border-l-4 border-l-indigo-600">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Default Touchpoint {idx + 1}
            </span>
            <p className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-1">
              Day {day}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Queues a follow-up draft for human approval {day} days after initial outreach unless prospect replies.
            </p>
          </Card>
        ))}
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        {(['ALL', 'PENDING', 'SENT', 'CANCELLED'] as const).map((st) => (
          <button
            key={st}
            onClick={() => setStatusFilter(st)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-xl transition-colors ${
              statusFilter === st
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {st === 'ALL' ? 'All Follow-ups' : st}
          </button>
        ))}
      </div>

      {/* Schedule Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-1">
              Schedule Follow-up Sequence
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Automatically cancels if the prospect replies, bounces, or unsubscribes.
            </p>

            <form onSubmit={handleSchedule} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Target Lead</label>
                <select
                  value={selectedLeadId}
                  onChange={(e) => setSelectedLeadId(e.target.value)}
                  required
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {leads.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.businessName} ({l.city})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Follow-up Intervals (Days, comma-separated)
                </label>
                <input
                  type="text"
                  value={intervalsText}
                  onChange={(e) => setIntervalsText(e.target.value)}
                  placeholder="3, 7, 14"
                  required
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <Button type="button" variant="ghost" size="sm" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" isLoading={isSubmitting}>
                  Schedule Sequence
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Scheduled Follow-ups ({followUps.length})</CardTitle>
              <CardDescription>Auto-cancelling sequence on recipient reply or opt-out</CardDescription>
            </div>
            <Button size="sm" variant="outline" onClick={loadData}>
              <RefreshCw className="w-3.5 h-3.5 mr-1" /> Refresh
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {followUps.length === 0 ? (
            <EmptyState
              icon={CalendarClock}
              title="No follow-ups in this view"
              description="Schedule a Day 3 / Day 7 / Day 14 cadence for any contacted lead."
              actionText="Schedule Cadence"
              onAction={() => setIsModalOpen(true)}
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {followUps.map((fu) => (
                <div key={fu.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge variant="purple" size="sm">Step {fu.stepNumber}</Badge>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {fu.lead?.businessName || 'Lead'}
                      </span>
                      <Badge
                        variant={
                          fu.status === 'SENT'
                            ? 'success'
                            : fu.status === 'CANCELLED'
                            ? 'danger'
                            : 'warning'
                        }
                        size="sm"
                      >
                        {fu.status}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Scheduled: {new Date(fu.scheduledAt).toLocaleString()}
                      {fu.cancelReason && ` • Reason: ${fu.cancelReason}`}
                    </p>
                  </div>

                  {fu.status === 'PENDING' && (
                    <Button size="sm" variant="outline" onClick={() => handleCancel(fu.id)}>
                      <Ban className="w-3.5 h-3.5 mr-1" /> Cancel
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
