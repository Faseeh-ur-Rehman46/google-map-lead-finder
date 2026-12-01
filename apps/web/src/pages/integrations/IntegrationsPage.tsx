import React, { useState, useEffect } from 'react';
import { Cpu, Mail, Shield, Trash2, Plus, ExternalLink, Key } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { apiClient } from '../../lib/api';
import { useToast } from '../../contexts/ToastContext';

export const IntegrationsPage: React.FC = () => {
  const { showToast } = useToast();
  const [status, setStatus] = useState<any | null>(null);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [isSmtpModalOpen, setIsSmtpModalOpen] = useState(false);

  // SMTP Form State
  const [emailAddress, setEmailAddress] = useState('');
  const [displayName, setDisplayName] = useState('LeadFinder Outreach');
  const [host, setHost] = useState('');
  const [port, setPort] = useState(587);
  const [secure, setSecure] = useState(false);
  const [username, setUsername] = useState('');
  const [authSecret, setAuthSecret] = useState('');
  const [isDefault, setIsDefault] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadData = async () => {
    try {
      const [statusRes, accRes] = await Promise.all([
        apiClient<any>('/email/status'),
        apiClient<any[]>('/email/accounts'),
      ]);
      if (statusRes.success && statusRes.data) setStatus(statusRes.data);
      if (accRes.success && accRes.data) setAccounts(accRes.data);
    } catch {
      // Fallback
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleConnectGmail = async () => {
    const res = await apiClient<{ authUrl: string }>('/email/oauth/google/url');
    if (res.success && res.data?.authUrl) {
      window.location.href = res.data.authUrl;
    } else {
      showToast(
        'warning',
        'Gmail OAuth Setup Required',
        res.message || 'Configure GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET in .env first.'
      );
    }
  };

  const handleConnectSmtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const res = await apiClient<any>('/email/accounts/smtp', {
        method: 'POST',
        body: JSON.stringify({
          emailAddress,
          displayName,
          host,
          port,
          secure,
          username,
          authSecret,
          isDefault,
        }),
      });

      if (res.success) {
        showToast('success', 'SMTP Connected', 'Credentials encrypted with AES-256-GCM and stored.');
        setIsSmtpModalOpen(false);
        setEmailAddress('');
        setHost('');
        setUsername('');
        setAuthSecret('');
        loadData();
      } else {
        showToast('error', 'Connection Failed', res.message);
      }
    } catch (err: any) {
      showToast('error', 'Error', err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDisconnect = async (id: string) => {
    const res = await apiClient(`/email/accounts/${id}`, { method: 'DELETE' });
    if (res.success) {
      showToast('success', 'Account Disconnected', 'Encrypted credentials purged.');
      loadData();
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Integrations & Email Accounts
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Connect Gmail OAuth 2.0, encrypted SMTP relays, Google Places API (New), and OpenAI.
        </p>
      </div>

      {/* Connected Email Accounts */}
      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle>Connected Sender Accounts ({accounts.length})</CardTitle>
              <CardDescription>
                All OAuth tokens and SMTP relay secrets are encrypted at rest with AES-256-GCM
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" onClick={handleConnectGmail}>
                <Mail className="w-3.5 h-3.5 mr-1.5" /> Connect Gmail OAuth
              </Button>
              <Button size="sm" onClick={() => setIsSmtpModalOpen(true)}>
                <Plus className="w-3.5 h-3.5 mr-1.5" /> Connect SMTP Relay
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {accounts.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-6">
              No email accounts connected yet. Connect Gmail OAuth 2.0 or an SMTP relay to send approved outreach drafts.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {accounts.map((acc) => (
                <div key={acc.id} className="py-3 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                      <Mail className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {acc.emailAddress}
                        </span>
                        <Badge variant="purple" size="sm">{acc.provider}</Badge>
                        {acc.isDefault && <Badge variant="success" size="sm">Default</Badge>}
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Display Name: {acc.displayName || '—'} • Credentials encrypted (AES-256-GCM)
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => handleDisconnect(acc.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-600 transition-colors"
                    title="Disconnect account"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Provider Readiness Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] uppercase font-bold tracking-wider text-indigo-600 dark:text-indigo-400">
              AI Outreach Engine
            </span>
            <Badge variant={status?.openai?.configured ? 'success' : 'warning'} size="sm">
              {status?.openai?.configured ? 'Configured' : 'API Key Needed'}
            </Badge>
          </div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">OpenAI API</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {status?.openai?.setupHint || 'Set OPENAI_API_KEY in .env to generate personalized outreach emails.'}
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] uppercase font-bold tracking-wider text-indigo-600 dark:text-indigo-400">
              Email Transport
            </span>
            <Badge variant={status?.gmailOAuth?.configured ? 'success' : 'warning'} size="sm">
              {status?.gmailOAuth?.configured ? 'OAuth Ready' : 'Credentials Needed'}
            </Badge>
          </div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Gmail API OAuth 2.0</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {status?.gmailOAuth?.setupHint || 'Set GMAIL_CLIENT_ID & GMAIL_CLIENT_SECRET in .env.'}
          </p>
        </Card>
      </div>

      {/* SMTP Connection Modal */}
      {isSmtpModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-1">
              Connect SMTP Relay Account
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Use an SMTP relay API key or dedicated app token. Credentials are encrypted with AES-256-GCM at rest.
            </p>

            <form onSubmit={handleConnectSmtp} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Sender Email Address</label>
                <input
                  type="email"
                  placeholder="outreach@leadfinder.app"
                  value={emailAddress}
                  onChange={(e) => setEmailAddress(e.target.value)}
                  required
                  className="w-full text-xs p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Display Name</label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full text-xs p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold mb-1">SMTP Host</label>
                  <input
                    type="text"
                    placeholder="smtp.postmarkapp.com"
                    value={host}
                    onChange={(e) => setHost(e.target.value)}
                    required
                    className="w-full text-xs p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Port</label>
                  <input
                    type="number"
                    value={port}
                    onChange={(e) => setPort(parseInt(e.target.value, 10))}
                    required
                    className="w-full text-xs p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">SMTP Username</label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  className="w-full text-xs p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">SMTP API Key / Relay Secret</label>
                <input
                  type="password"
                  value={authSecret}
                  onChange={(e) => setAuthSecret(e.target.value)}
                  required
                  className="w-full text-xs p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              <div className="flex items-center gap-4 pt-1 text-xs">
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={secure} onChange={(e) => setSecure(e.target.checked)} />
                  SSL/TLS (Port 465)
                </label>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} />
                  Set as Default
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <Button type="button" variant="ghost" size="sm" onClick={() => setIsSmtpModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" isLoading={isSubmitting}>
                  <Shield className="w-3.5 h-3.5 mr-1" /> Encrypt & Connect
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
