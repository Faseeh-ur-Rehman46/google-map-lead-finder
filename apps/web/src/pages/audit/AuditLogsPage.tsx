import React, { useEffect, useState } from 'react';
import { ShieldCheck, Search, RefreshCw } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { apiClient } from '../../lib/api';

export const AuditLogsPage: React.FC = () => {
  const [logs, setLogs] = useState<any[]>([]);
  const [actionFilter, setActionFilter] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const loadLogs = async () => {
    setIsLoading(true);
    try {
      const qs = actionFilter ? `?action=${encodeURIComponent(actionFilter)}` : '';
      const res = await apiClient<any[]>(`/audit-logs${qs}`);
      if (res.success && res.data) {
        setLogs(res.data);
      }
    } catch {
      // Fallback
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    loadLogs();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Security & Audit Logs
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Immutable tenant-scoped log of account connections, outreach approvals, email dispatches, and suppressions.
          </p>
        </div>
        <Button size="sm" variant="outline" isLoading={isLoading} onClick={loadLogs}>
          <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Refresh Ledger
        </Button>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle>Activity Ledger ({logs.length})</CardTitle>
              <CardDescription>Track actors, actions, entities, and timestamps</CardDescription>
            </div>
            <form onSubmit={handleSearch} className="relative w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Filter by action (e.g. EMAIL_SENT)"
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl"
              />
            </form>
          </div>
        </CardHeader>
        <CardContent>
          {logs.length === 0 ? (
            <EmptyState
              icon={ShieldCheck}
              title="No audit events recorded yet"
              description="Account connections, outreach draft approvals, sent emails, and suppressions are automatically recorded here."
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {logs.map((log) => (
                <div
                  key={log.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge variant="purple" size="sm">{log.action}</Badge>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {log.entityType}
                      </span>
                      {log.user && (
                        <span className="text-slate-500">
                          by {log.user.firstName} {log.user.lastName}
                        </span>
                      )}
                    </div>
                    {log.details && Object.keys(log.details).length > 0 && (
                      <p className="text-[11px] font-mono text-slate-500 mt-1 truncate max-w-xl">
                        {JSON.stringify(log.details)}
                      </p>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-400 font-mono whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
