import React, { useState, useEffect } from 'react';
import {
  Mail,
  Send,
  CheckCircle2,
  XCircle,
  Edit3,
  ShieldAlert,
  Sparkles,
  Trash2,
  Ban,
  Save,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { apiClient } from '../../lib/api';
import { useToast } from '../../contexts/ToastContext';

export const EmailCenterPage: React.FC = () => {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<'DRAFT' | 'APPROVED' | 'SENT' | 'SUPPRESSIONS'>('DRAFT');

  const [drafts, setDrafts] = useState<any[]>([]);
  const [messages, setMessages] = useState<any[]>([]);
  const [suppressions, setSuppressions] = useState<any[]>([]);
  const [leads, setLeads] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [emailStatus, setEmailStatus] = useState<any | null>(null);

  // Selected draft for editor modal/panel
  const [editingDraft, setEditingDraft] = useState<any | null>(null);
  const [editSubject, setEditSubject] = useState('');
  const [editBodyText, setEditBodyText] = useState('');
  const [editRecipient, setEditRecipient] = useState('');
  const [isSavingDraft, setIsSavingDraft] = useState(false);

  // Generate draft modal
  const [isGenerateModalOpen, setIsGenerateModalOpen] = useState(false);
  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [tone, setTone] = useState<'PROFESSIONAL' | 'FRIENDLY' | 'DIRECT'>('PROFESSIONAL');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [customInstructions, setCustomInstructions] = useState('');
  const [allowTemplateFallback, setAllowTemplateFallback] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);

  // Suppression form
  const [supEmail, setSupEmail] = useState('');
  const [supDomain, setSupDomain] = useState('');
  const [supReason, setSupReason] = useState('UNSUBSCRIBED');

  const loadAll = async () => {
    try {
      const [statusRes, draftsRes, msgsRes, supRes, accRes, leadsRes] = await Promise.all([
        apiClient<any>('/email/status'),
        apiClient<any[]>('/email/drafts'),
        apiClient<any[]>('/email/messages'),
        apiClient<any[]>('/email/suppressions'),
        apiClient<any[]>('/email/accounts'),
        apiClient<any[]>('/leads?pageSize=50'),
      ]);

      if (statusRes.success && statusRes.data) setEmailStatus(statusRes.data);
      if (draftsRes.success && draftsRes.data) setDrafts(draftsRes.data);
      if (msgsRes.success && msgsRes.data) setMessages(msgsRes.data);
      if (supRes.success && supRes.data) setSuppressions(supRes.data);
      if (accRes.success && accRes.data) setAccounts(accRes.data);
      if (leadsRes.success && leadsRes.data) {
        setLeads(leadsRes.data);
        if (leadsRes.data.length > 0 && !selectedLeadId) {
          setSelectedLeadId(leadsRes.data[0].id);
        }
      }
    } catch {
      // Graceful fallback
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const openEditor = (draft: any) => {
    setEditingDraft(draft);
    setEditSubject(draft.subject);
    setEditBodyText(draft.bodyText);
    setEditRecipient(draft.metadata?.recipientEmail || draft.lead?.contacts?.[0]?.email || '');
  };

  const handleGenerateDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLeadId) {
      showToast('error', 'Select a Lead', 'Choose a target lead from your CRM pipeline first.');
      return;
    }

    setIsGenerating(true);
    try {
      const res = await apiClient<any>('/email/drafts/generate', {
        method: 'POST',
        body: JSON.stringify({
          leadId: selectedLeadId,
          tone,
          recipientEmail: recipientEmail || undefined,
          customInstructions: customInstructions || undefined,
          allowTemplateFallback,
        }),
      });

      if (res.success && res.data) {
        showToast('success', 'Draft Generated', 'Review and explicitly approve before sending.');
        setIsGenerateModalOpen(false);
        setRecipientEmail('');
        setCustomInstructions('');
        setActiveTab('DRAFT');
        await loadAll();
        openEditor(res.data);
      } else {
        showToast('error', 'Generation Blocked', res.message || 'Unable to generate email draft');
      }
    } catch (err: any) {
      showToast('error', 'Error', err.message);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!editingDraft) return;
    setIsSavingDraft(true);
    try {
      const bodyHtml = editBodyText
        .split(/\n{2,}/)
        .map((p) => `<p>${p.replace(/\n/g, '<br />')}</p>`)
        .join('\n');

      const res = await apiClient<any>(`/email/drafts/${editingDraft.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          subject: editSubject,
          bodyText: editBodyText,
          bodyHtml,
          recipientEmail: editRecipient || undefined,
        }),
      });

      if (res.success) {
        showToast('success', 'Draft Saved', 'Updated draft content. Re-approval required if previously approved.');
        setEditingDraft(null);
        loadAll();
      } else {
        showToast('error', 'Save Failed', res.message);
      }
    } catch (err: any) {
      showToast('error', 'Error', err.message);
    } finally {
      setIsSavingDraft(false);
    }
  };

  const handleApprove = async (draftId: string) => {
    const res = await apiClient<any>(`/email/drafts/${draftId}/approve`, { method: 'POST' });
    if (res.success) {
      showToast('success', 'Draft Approved', 'Draft is now approved and eligible for sending.');
      loadAll();
    } else {
      showToast('error', 'Approval Failed', res.message);
    }
  };

  const handleReject = async (draftId: string) => {
    const res = await apiClient<any>(`/email/drafts/${draftId}/reject`, { method: 'POST' });
    if (res.success) {
      showToast('info', 'Draft Rejected', 'Marked as rejected.');
      loadAll();
    }
  };

  const handleSend = async (draft: any) => {
    const toEmail = draft.metadata?.recipientEmail || draft.lead?.contacts?.[0]?.email;
    const res = await apiClient<any>(`/email/drafts/${draft.id}/send`, {
      method: 'POST',
      body: JSON.stringify({ toEmail }),
    });

    if (res.success) {
      showToast('success', 'Email Sent', `Dispatched approved email to ${toEmail}`);
      loadAll();
    } else {
      showToast('error', 'Send Blocked', res.message || 'Check connected account, recipient email, or suppression list.');
    }
  };

  const handleDeleteDraft = async (draftId: string) => {
    const res = await apiClient<any>(`/email/drafts/${draftId}`, { method: 'DELETE' });
    if (res.success) {
      showToast('success', 'Deleted', 'Draft removed');
      loadAll();
    }
  };

  const handleAddSuppression = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiClient<any>('/email/suppressions', {
      method: 'POST',
      body: JSON.stringify({
        email: supEmail || undefined,
        domain: supDomain || undefined,
        reason: supReason,
      }),
    });

    if (res.success) {
      showToast('success', 'Suppression Added', 'Future sends to this address/domain are blocked.');
      setSupEmail('');
      setSupDomain('');
      loadAll();
    } else {
      showToast('error', 'Failed', res.message);
    }
  };

  const handleRemoveSuppression = async (id: string) => {
    const res = await apiClient<any>(`/email/suppressions/${id}`, { method: 'DELETE' });
    if (res.success) {
      showToast('success', 'Removed', 'Suppression entry deleted');
      loadAll();
    }
  };

  const pendingDrafts = drafts.filter((d) => d.status === 'DRAFT' || d.status === 'REJECTED');
  const approvedDrafts = drafts.filter((d) => d.status === 'APPROVED');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Outreach & Email Center
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            OpenAI-powered personalized drafts, editable composer, mandatory human approval, and encrypted Gmail/SMTP delivery.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={emailStatus?.openai?.configured ? 'success' : 'warning'} size="sm">
            {emailStatus?.openai?.configured ? 'OpenAI Connected' : 'OpenAI Key Missing'}
          </Badge>
          <Badge variant={accounts.length > 0 ? 'success' : 'slate'} size="sm">
            {accounts.length} Sender Account{accounts.length === 1 ? '' : 's'}
          </Badge>
          <Button size="sm" onClick={() => setIsGenerateModalOpen(true)}>
            <Sparkles className="w-3.5 h-3.5 mr-1.5" /> Generate AI Draft
          </Button>
        </div>
      </div>

      {/* Human Approval Mandate Banner */}
      <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <div className="text-xs text-amber-900 dark:text-amber-200">
          <strong className="font-semibold">Strict Human-in-the-Loop Mandate:</strong> Every AI-generated email starts as an unapproved draft. Explicit human approval is enforced by the backend before sending, and any content edit automatically revokes approval until re-reviewed. Suppression lists and Do-Not-Contact flags are validated on every dispatch.
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2 overflow-x-auto">
        <button
          onClick={() => setActiveTab('DRAFT')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
            activeTab === 'DRAFT'
              ? 'bg-indigo-600 text-white'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          Drafts Pending Approval ({pendingDrafts.length})
        </button>
        <button
          onClick={() => setActiveTab('APPROVED')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
            activeTab === 'APPROVED'
              ? 'bg-indigo-600 text-white'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          Approved & Ready to Send ({approvedDrafts.length})
        </button>
        <button
          onClick={() => setActiveTab('SENT')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
            activeTab === 'SENT'
              ? 'bg-indigo-600 text-white'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          Sent & Thread History ({messages.length})
        </button>
        <button
          onClick={() => setActiveTab('SUPPRESSIONS')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
            activeTab === 'SUPPRESSIONS'
              ? 'bg-indigo-600 text-white'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          Suppressions & Opt-Outs ({suppressions.length})
        </button>
      </div>

      {/* Generate AI Draft Modal */}
      {isGenerateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-lg w-full shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-1">
              Generate Personalized Outreach Draft
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Drafts are tailored using verified website status, Google ratings, and reviews—never sent without approval.
            </p>

            <form onSubmit={handleGenerateDraft} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Target Prospect (CRM Lead)</label>
                <select
                  value={selectedLeadId}
                  onChange={(e) => setSelectedLeadId(e.target.value)}
                  required
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {leads.length === 0 ? (
                    <option value="">No leads in CRM yet</option>
                  ) : (
                    leads.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.businessName} ({l.city} • Score {l.totalScore})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Tone</label>
                  <select
                    value={tone}
                    onChange={(e) => setTone(e.target.value as any)}
                    className="w-full text-xs p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="PROFESSIONAL">Professional</option>
                    <option value="FRIENDLY">Friendly & Conversational</option>
                    <option value="DIRECT">Direct & Concise</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Recipient Email (Optional)</label>
                  <input
                    type="email"
                    placeholder="owner@business.com"
                    value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                    className="w-full text-xs p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Custom Instructions (Optional)</label>
                <textarea
                  rows={2}
                  placeholder="e.g. Mention our local Dallas portfolio or offer a free homepage mockup..."
                  value={customInstructions}
                  onChange={(e) => setCustomInstructions(e.target.value)}
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              {!emailStatus?.openai?.configured && (
                <label className="flex items-start gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowTemplateFallback}
                    onChange={(e) => setAllowTemplateFallback(e.target.checked)}
                    className="mt-0.5 rounded accent-indigo-600"
                  />
                  <span>
                    <strong>OPENAI_API_KEY not configured:</strong> Explicitly allow structured template preview mode instead of live OpenAI generation.
                  </span>
                </label>
              )}

              <div className="flex justify-end gap-2 pt-3">
                <Button type="button" variant="ghost" size="sm" onClick={() => setIsGenerateModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" isLoading={isGenerating}>
                  <Sparkles className="w-3.5 h-3.5 mr-1" /> Generate Draft
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Draft Modal */}
      {editingDraft && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-2xl w-full shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Edit Outreach Draft — {editingDraft.lead?.businessName}
                </h3>
                <p className="text-xs text-slate-500">
                  Editing an approved draft automatically requires fresh human approval.
                </p>
              </div>
              <Badge variant="purple" size="sm">{editingDraft.status}</Badge>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Recipient Email</label>
                <input
                  type="email"
                  value={editRecipient}
                  onChange={(e) => setEditRecipient(e.target.value)}
                  placeholder="owner@prospectdomain.com"
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Subject Line</label>
                <input
                  type="text"
                  value={editSubject}
                  onChange={(e) => setEditSubject(e.target.value)}
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Email Body</label>
                <textarea
                  rows={9}
                  value={editBodyText}
                  onChange={(e) => setEditBodyText(e.target.value)}
                  className="w-full text-xs p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 leading-relaxed"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" size="sm" onClick={() => setEditingDraft(null)}>
                Close
              </Button>
              <Button size="sm" isLoading={isSavingDraft} onClick={handleSaveEdit}>
                <Save className="w-3.5 h-3.5 mr-1.5" /> Save Changes
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Tab Content */}
      {(activeTab === 'DRAFT' || activeTab === 'APPROVED') && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>
                  {activeTab === 'DRAFT' ? 'Drafts Awaiting Human Approval' : 'Approved Drafts Ready to Dispatch'}
                </CardTitle>
                <CardDescription>
                  {activeTab === 'DRAFT'
                    ? 'Inspect, personalize, and approve before sending'
                    : 'Human-approved messages verified against suppression policy on send'}
                </CardDescription>
              </div>
              <Button size="sm" variant="outline" onClick={loadAll}>
                <RefreshCw className="w-3.5 h-3.5 mr-1" /> Refresh
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {(activeTab === 'DRAFT' ? pendingDrafts : approvedDrafts).length === 0 ? (
              <EmptyState
                icon={Mail}
                title={activeTab === 'DRAFT' ? 'No drafts pending approval' : 'No approved drafts waiting'}
                description="Generate a personalized outreach draft for any qualified CRM lead to begin review."
                actionText="Generate AI Draft"
                onAction={() => setIsGenerateModalOpen(true)}
              />
            ) : (
              <div className="space-y-4">
                {(activeTab === 'DRAFT' ? pendingDrafts : approvedDrafts).map((draft) => (
                  <div
                    key={draft.id}
                    className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/30 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                            {draft.subject}
                          </span>
                          <Badge
                            variant={
                              draft.status === 'APPROVED'
                                ? 'success'
                                : draft.status === 'REJECTED'
                                ? 'danger'
                                : 'warning'
                            }
                            size="sm"
                          >
                            {draft.status}
                          </Badge>
                          {draft.metadata?.generationMode && (
                            <Badge variant="slate" size="sm">
                              {draft.metadata.generationMode}
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Lead: <strong>{draft.lead?.businessName}</strong> ({draft.lead?.city}) • To:{' '}
                          <span className="font-mono">
                            {draft.metadata?.recipientEmail || draft.lead?.contacts?.[0]?.email || 'No email set'}
                          </span>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button size="sm" variant="outline" onClick={() => openEditor(draft)}>
                          <Edit3 className="w-3.5 h-3.5 mr-1" /> Edit
                        </Button>
                        {draft.status !== 'APPROVED' ? (
                          <>
                            <Button size="sm" onClick={() => handleApprove(draft.id)}>
                              <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Approve
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => handleReject(draft.id)}>
                              <XCircle className="w-3.5 h-3.5 mr-1" /> Reject
                            </Button>
                          </>
                        ) : (
                          <Button size="sm" onClick={() => handleSend(draft)}>
                            <Send className="w-3.5 h-3.5 mr-1" /> Send Now
                          </Button>
                        )}
                        <button
                          onClick={() => handleDeleteDraft(draft.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 transition-colors"
                          title="Delete draft"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700/70 text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                      {draft.bodyText}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {activeTab === 'SENT' && (
        <Card>
          <CardHeader>
            <CardTitle>Sent & Thread History ({messages.length})</CardTitle>
            <CardDescription>Audited outbound and inbound correspondence</CardDescription>
          </CardHeader>
          <CardContent>
            {messages.length === 0 ? (
              <EmptyState
                icon={Send}
                title="No sent emails yet"
                description="Once you approve and send a draft, full message and thread tracking will appear here."
              />
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {messages.map((m) => (
                  <div key={m.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="flex items-center gap-2">
                        <Badge variant={m.direction === 'OUTBOUND' ? 'default' : 'success'} size="sm">
                          {m.direction}
                        </Badge>
                        <span className="font-semibold text-slate-900 dark:text-slate-100">{m.subject}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {m.fromEmail} → {m.toEmail} • Lead: {m.lead?.businessName}
                      </p>
                    </div>
                    <span className="text-[11px] text-slate-400 font-mono">
                      {m.sentAt ? new Date(m.sentAt).toLocaleString() : new Date(m.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {activeTab === 'SUPPRESSIONS' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-1">
            <CardHeader>
              <CardTitle>Add Opt-Out / Suppression</CardTitle>
              <CardDescription>Block emails or domains across all outreach</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAddSuppression} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Email Address</label>
                  <input
                    type="email"
                    placeholder="optout@domain.com"
                    value={supEmail}
                    onChange={(e) => setSupEmail(e.target.value)}
                    className="w-full text-xs p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Or Entire Domain</label>
                  <input
                    type="text"
                    placeholder="competitor.com"
                    value={supDomain}
                    onChange={(e) => setSupDomain(e.target.value)}
                    className="w-full text-xs p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Reason</label>
                  <select
                    value={supReason}
                    onChange={(e) => setSupReason(e.target.value)}
                    className="w-full text-xs p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="UNSUBSCRIBED">Unsubscribed</option>
                    <option value="BOUNCED">Hard Bounce</option>
                    <option value="COMPLAINT">Spam Complaint</option>
                    <option value="MANUAL_DO_NOT_CONTACT">Manual Do Not Contact</option>
                  </select>
                </div>
                <Button type="submit" size="sm" className="w-full">
                  <Plus className="w-3.5 h-3.5 mr-1" /> Add to Suppression List
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Active Suppression Registry ({suppressions.length})</CardTitle>
              <CardDescription>Checked before every single outbound dispatch</CardDescription>
            </CardHeader>
            <CardContent>
              {suppressions.length === 0 ? (
                <EmptyState
                  icon={Ban}
                  title="Suppression list is empty"
                  description="Unsubscribed addresses, hard bounces, and manually blocked domains appear here."
                />
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {suppressions.map((s) => (
                    <div key={s.id} className="py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {s.email || `@${s.domain}`}
                        </span>
                        <Badge variant="danger" size="sm" className="ml-2">
                          {s.reason}
                        </Badge>
                      </div>
                      <button
                        onClick={() => handleRemoveSuppression(s.id)}
                        className="text-slate-400 hover:text-rose-600 p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
};
