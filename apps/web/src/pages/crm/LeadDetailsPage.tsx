import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Globe2,
  Phone,
  Mail,
  MapPin,
  Calendar,
  Flame,
  CheckCircle,
  AlertTriangle,
  Send,
  User,
  Clock,
  Sparkles,
  ShieldCheck,
  RefreshCw,
  FileText,
  Plus,
  Trash2,
  Star,
  Activity,
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { useNavigate, useParams } from 'react-router-dom';
import { apiClient } from '../../lib/api';
import { useToast } from '../../contexts/ToastContext';

export const LeadDetailsPage: React.FC = () => {
  const navigate = useNavigate();
  const { leadId } = useParams();
  const { showToast } = useToast();

  const [lead, setLead] = useState<any | null>(null);
  const [score, setScore] = useState<any | null>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [activities, setActivities] = useState<any[]>([]);

  // Verification & AI states
  const [isVerifying, setIsVerifying] = useState(false);
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [aiReport, setAiReport] = useState<any | null>(null);

  // Contact Modal State
  const [isContactModalOpen, setIsContactModalOpen] = useState(false);
  const [contactName, setContactName] = useState('');
  const [contactRole, setContactRole] = useState('Owner / Decision Maker');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactIsPrimary, setContactIsPrimary] = useState(true);

  // Note State
  const [noteContent, setNoteContent] = useState('');
  const [isSubmittingNote, setIsSubmittingNote] = useState(false);

  const pipelineStages = [
    'NEW',
    'QUALIFIED',
    'CONTACTED',
    'FOLLOW_UP',
    'INTERESTED',
    'MEETING',
    'PROPOSAL',
    'WON',
    'LOST',
    'DO_NOT_CONTACT',
  ];

  const loadLeadData = async () => {
    if (!leadId) return;
    try {
      const [leadRes, scoreRes, membersRes, actRes] = await Promise.all([
        apiClient<any>(`/leads/${leadId}`),
        apiClient<any>(`/scoring/${leadId}`),
        apiClient<any[]>('/users'),
        apiClient<any[]>(`/leads/${leadId}/activities`),
      ]);

      if (leadRes.success && leadRes.data) setLead(leadRes.data);
      if (scoreRes.success && scoreRes.data) setScore(scoreRes.data);
      if (membersRes.success && membersRes.data) setMembers(membersRes.data);
      if (actRes.success && actRes.data) setActivities(actRes.data);
    } catch {
      // Fallback
    }
  };

  useEffect(() => {
    loadLeadData();
  }, [leadId]);

  const handleStatusChange = async (newStatus: string) => {
    if (!leadId) return;
    try {
      const res = await apiClient<any>(`/leads/${leadId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.success) {
        showToast('success', 'Status Updated', `Moved to ${newStatus}`);
        loadLeadData();
      }
    } catch (err: any) {
      showToast('error', 'Status Update Failed', err.message);
    }
  };

  const handleAssignChange = async (userId: string) => {
    if (!leadId) return;
    try {
      const res = await apiClient<any>(`/leads/${leadId}/assign`, {
        method: 'PATCH',
        body: JSON.stringify({ userId: userId || null }),
      });
      if (res.success) {
        showToast('success', 'Assignment Updated', 'Lead owner updated');
        loadLeadData();
      }
    } catch (err: any) {
      showToast('error', 'Assignment Failed', err.message);
    }
  };

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leadId) return;
    try {
      const res = await apiClient<any>(`/leads/${leadId}/contacts`, {
        method: 'POST',
        body: JSON.stringify({
          name: contactName,
          role: contactRole,
          email: contactEmail || undefined,
          phone: contactPhone || undefined,
          isPrimary: contactIsPrimary,
        }),
      });

      if (res.success) {
        showToast('success', 'Contact Added', `Added ${contactName}`);
        setIsContactModalOpen(false);
        setContactName('');
        setContactEmail('');
        setContactPhone('');
        loadLeadData();
      }
    } catch (err: any) {
      showToast('error', 'Error', err.message);
    }
  };

  const handleDeleteContact = async (contactId: string) => {
    if (!leadId) return;
    try {
      const res = await apiClient<any>(`/leads/${leadId}/contacts/${contactId}`, {
        method: 'DELETE',
      });
      if (res.success) {
        showToast('success', 'Contact Removed', 'Contact deleted');
        loadLeadData();
      }
    } catch (err: any) {
      showToast('error', 'Error', err.message);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leadId || !noteContent.trim()) return;
    setIsSubmittingNote(true);

    try {
      const res = await apiClient<any>(`/leads/${leadId}/notes`, {
        method: 'POST',
        body: JSON.stringify({ content: noteContent }),
      });

      if (res.success) {
        showToast('success', 'Note Added', 'Internal note recorded');
        setNoteContent('');
        loadLeadData();
      }
    } catch (err: any) {
      showToast('error', 'Error', err.message);
    } finally {
      setIsSubmittingNote(false);
    }
  };

  const handleVerifyWebsite = async () => {
    if (!leadId) return;
    setIsVerifying(true);
    try {
      const res = await apiClient<any>(`/website-checks/verify/${leadId}`, {
        method: 'POST',
      });
      if (res.success && res.data) {
        showToast('success', 'Website Verification Complete', `Status: ${res.data.status}`);
        loadLeadData();
      } else {
        showToast('error', 'Verification Failed', res.message);
      }
    } catch (err: any) {
      showToast('error', 'Error', err.message);
    } finally {
      setIsVerifying(false);
    }
  };

  const handleGenerateAiReport = async () => {
    if (!leadId) return;
    setIsGeneratingAi(true);
    try {
      const res = await apiClient<any>(`/ai/opportunity-report/${leadId}`, {
        method: 'POST',
      });
      if (res.success && res.data) {
        setAiReport(res.data);
        showToast('success', 'AI Report Ready', 'Generated opportunity analysis and sales pitch angles.');
      } else {
        showToast('error', 'Report Generation Failed', res.message);
      }
    } catch (err: any) {
      showToast('error', 'Error', err.message);
    } finally {
      setIsGeneratingAi(false);
    }
  };

  const breakdown = score?.breakdown || {
    websiteScore: lead?.googleWebsite ? 0 : 35,
    ratingScore: (lead?.rating || 0) >= 4.0 ? 20 : 0,
    reviewsScore: (lead?.reviewsCount || 0) >= 100 ? 25 : (lead?.reviewsCount || 0) >= 50 ? 15 : 0,
    contactScore: lead?.phone ? 10 : 0,
    activeScore: 10,
    totalScore: lead?.totalScore || 0,
    priority: lead?.priority || 'COLD',
  };

  return (
    <div className="space-y-6">
      {/* Top Navigation & Status Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/crm')}
            className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {lead?.businessName || 'Business Prospect'}
              </h1>
              <Badge
                variant={
                  breakdown.priority === 'HOT'
                    ? 'danger'
                    : breakdown.priority === 'WARM'
                    ? 'warning'
                    : 'slate'
                }
                size="md"
              >
                {breakdown.priority} PRIORITY
              </Badge>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {lead?.category} • {lead?.address}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Status selector */}
          <select
            value={lead?.status || 'NEW'}
            onChange={(e) => handleStatusChange(e.target.value)}
            className="text-xs font-semibold px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            {pipelineStages.map((st) => (
              <option key={st} value={st}>
                Stage: {st.replace(/_/g, ' ')}
              </option>
            ))}
          </select>

          <Button
            size="sm"
            variant="outline"
            isLoading={isVerifying}
            onClick={handleVerifyWebsite}
          >
            <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Verify Website
          </Button>

          <Button
            size="sm"
            isLoading={isGeneratingAi}
            onClick={handleGenerateAiReport}
          >
            <Sparkles className="w-3.5 h-3.5 mr-1.5" /> Generate AI Report
          </Button>
        </div>
      </div>

      {/* Add Contact Modal */}
      {isContactModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl animate-in zoom-in-95">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-1">
              Add Contact Person
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Save key decision makers for outreach and follow-up sequences.
            </p>

            <form onSubmit={handleAddContact} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Full Name</label>
                <input
                  type="text"
                  placeholder="e.g. John Doe"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  required
                  className="w-full text-xs p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Role / Title</label>
                <input
                  type="text"
                  placeholder="e.g. Owner, Managing Director"
                  value={contactRole}
                  onChange={(e) => setContactRole(e.target.value)}
                  className="w-full text-xs p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Email</label>
                  <input
                    type="email"
                    placeholder="john@example.com"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    className="w-full text-xs p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Direct Phone</label>
                  <input
                    type="text"
                    placeholder="(214) 555-0100"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    className="w-full text-xs p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="primaryContact"
                  checked={contactIsPrimary}
                  onChange={(e) => setContactIsPrimary(e.target.checked)}
                  className="rounded accent-indigo-600"
                />
                <label htmlFor="primaryContact" className="text-xs text-slate-700 dark:text-slate-300">
                  Mark as Primary Contact for outreach
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3">
                <Button type="button" variant="ghost" size="sm" onClick={() => setIsContactModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm">
                  Save Contact
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Main Grid: Left 2 Cols (Score, AI Report, Contacts, Notes) | Right 1 Col (Details, Activities) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Deterministic Lead Score Card */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Deterministic Lead Score (0–100)</CardTitle>
                  <CardDescription>Mathematical rule-based scoring (Immutable by AI)</CardDescription>
                </div>
                <div className="text-right">
                  <span className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                    {breakdown.totalScore}
                  </span>
                  <span className="text-xs text-slate-400"> / 100</span>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 flex justify-between items-center">
                  <div>
                    <p className="font-semibold text-slate-800 dark:text-slate-200">Website Status Score</p>
                    <p className="text-[11px] text-slate-500">{breakdown.websiteStatus || 'Status'}</p>
                  </div>
                  <Badge variant="purple" size="sm">+{breakdown.websiteScore} pts (Max 35)</Badge>
                </div>

                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 flex justify-between items-center">
                  <div>
                    <p className="font-semibold text-slate-800 dark:text-slate-200">Customer Rating (≥4.0)</p>
                    <p className="text-[11px] text-slate-500">Rating: {lead?.rating || '4.0+'}</p>
                  </div>
                  <Badge variant="purple" size="sm">+{breakdown.ratingScore} pts (Max 20)</Badge>
                </div>

                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 flex justify-between items-center">
                  <div>
                    <p className="font-semibold text-slate-800 dark:text-slate-200">Reviews Volume</p>
                    <p className="text-[11px] text-slate-500">{lead?.reviewsCount || 0} reviews</p>
                  </div>
                  <Badge variant="purple" size="sm">+{breakdown.reviewsScore} pts (Max 25)</Badge>
                </div>

                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 flex justify-between items-center">
                  <div>
                    <p className="font-semibold text-slate-800 dark:text-slate-200">Direct Contact & Active</p>
                    <p className="text-[11px] text-slate-500">Phone & Operational</p>
                  </div>
                  <Badge variant="purple" size="sm">+{breakdown.contactScore + breakdown.activeScore} pts (Max 20)</Badge>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* AI Opportunity Report Card */}
          {aiReport && (
            <Card className="border-indigo-200 dark:border-indigo-800 shadow-md">
              <CardHeader className="bg-indigo-50/50 dark:bg-indigo-950/20">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <CardTitle>AI Opportunity Analysis & Pitch Strategy</CardTitle>
                  </div>
                  <Badge variant="purple" size="sm">{aiReport.estimatedProjectTier} TIER</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 pt-4">
                <div>
                  <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-1">
                    Executive Summary
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-200/60 dark:border-slate-700/60">
                    {aiReport.executiveSummary}
                  </p>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                    Identified Website & Digital Weaknesses
                  </h4>
                  <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                    {aiReport.websiteWeaknesses?.map((w: string, i: number) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="text-rose-500 font-bold">•</span>
                        <span>{w}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="p-3.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800">
                  <h4 className="text-xs font-bold text-indigo-950 dark:text-indigo-200 mb-1">
                    Recommended Pitch Angle:
                  </h4>
                  <p className="text-xs text-indigo-900 dark:text-indigo-300 leading-relaxed">
                    {aiReport.commercialPitchAngle}
                  </p>
                </div>

                <div className="flex justify-between items-center text-xs pt-2 border-t border-slate-100 dark:border-slate-800 text-slate-400">
                  <span>Offering: {aiReport.recommendedOffering}</span>
                  <span className="font-mono text-[10px]">{aiReport.aiModelUsed}</span>
                </div>
              </CardContent>
            </Card>
          )}

          {/* CRM Contacts Section */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Decision Makers & Contacts ({lead?.contacts?.length || 0})</CardTitle>
                  <CardDescription>Direct outreach targets</CardDescription>
                </div>
                <Button size="sm" variant="outline" onClick={() => setIsContactModalOpen(true)}>
                  <Plus className="w-3.5 h-3.5 mr-1" /> Add Contact
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {lead?.contacts?.length > 0 ? (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {lead.contacts.map((c: any) => (
                    <div key={c.id} className="py-3 flex items-center justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {c.name}
                          </span>
                          {c.isPrimary && (
                            <Badge variant="warning" size="sm">
                              Primary
                            </Badge>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {c.role || 'Member'} • {c.email || 'No email'} • {c.phone || 'No direct phone'}
                        </p>
                      </div>
                      <button
                        onClick={() => handleDeleteContact(c.id)}
                        className="text-slate-400 hover:text-rose-600 transition-colors p-1"
                        title="Delete contact"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500 text-center py-4">
                  No direct contacts added yet. Click "Add Contact" to save owners and managers.
                </p>
              )}
            </CardContent>
          </Card>

          {/* Internal Notes Section */}
          <Card>
            <CardHeader>
              <CardTitle>Internal Team Notes ({lead?.notes?.length || 0})</CardTitle>
              <CardDescription>Collaborative observations and qualification notes</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={handleAddNote} className="space-y-2">
                <textarea
                  rows={2}
                  placeholder="Add a note about this business, owner interaction, or pitch idea..."
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  className="w-full text-xs p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <div className="flex justify-end">
                  <Button type="submit" size="sm" isLoading={isSubmittingNote} disabled={!noteContent.trim()}>
                    Post Note
                  </Button>
                </div>
              </form>

              {lead?.notes?.length > 0 && (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 pt-2">
                  {lead.notes.map((n: any) => (
                    <div key={n.id} className="py-3 text-xs space-y-1">
                      <div className="flex justify-between items-center text-[11px] text-slate-400">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          {n.author?.firstName} {n.author?.lastName}
                        </span>
                        <span>{new Date(n.createdAt).toLocaleString()}</span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                        {n.content}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Lead Metadata, Owner Assignment & Activity Timeline */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Lead Assignment & Status</CardTitle>
              <CardDescription>Account ownership</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                  Assignee
                </label>
                <select
                  value={lead?.assignedTo?.id || ''}
                  onChange={(e) => handleAssignChange(e.target.value)}
                  className="w-full text-xs p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="">Unassigned</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.firstName} {m.lastName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="flex items-center gap-2.5 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <Phone className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <div>
                    <p className="text-[10px] uppercase font-semibold text-slate-400">Phone</p>
                    <p className="font-medium text-slate-900 dark:text-slate-100">{lead?.phone || 'Not available'}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <Globe2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <div className="truncate">
                    <p className="text-[10px] uppercase font-semibold text-slate-400">Google Website</p>
                    <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                      {lead?.googleWebsite || 'None (Missing)'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <div className="truncate">
                    <p className="text-[10px] uppercase font-semibold text-slate-400">Verified Website</p>
                    <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                      {lead?.verifiedWebsite || 'Unverified'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="pt-3">
                <Button
                  onClick={() => navigate('/email-center')}
                  className="w-full text-xs"
                >
                  <Send className="w-3.5 h-3.5 mr-2" /> Prepare Email Outreach
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Activity Timeline */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <CardTitle>Activity History</CardTitle>
              </div>
              <CardDescription>Audit of all lifecycle actions</CardDescription>
            </CardHeader>
            <CardContent>
              {activities.length > 0 ? (
                <div className="space-y-3">
                  {activities.map((act) => (
                    <div key={act.id} className="text-xs relative pl-4 border-l-2 border-indigo-500/40 space-y-0.5">
                      <div className="flex justify-between items-baseline">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {act.type.replace(/_/g, ' ')}
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono">
                          {new Date(act.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {act.description}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500 text-center py-4">No logged activity yet</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};
