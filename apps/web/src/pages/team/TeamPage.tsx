import React, { useEffect, useState } from 'react';
import { Users, UserPlus, Shield, Mail, CheckCircle2 } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { apiClient } from '../../lib/api';
import { useAuth } from '../../contexts/AuthContext';

export const TeamPage: React.FC = () => {
  const { user } = useAuth();
  const [members, setMembers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadMembers() {
      try {
        const res = await apiClient<any[]>('/users');
        if (res.success && res.data) {
          setMembers(res.data);
        }
      } catch {
        // Fallback
      } finally {
        setLoading(false);
      }
    }
    loadMembers();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Team Management
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Manage organization members, roles (Owner, Admin, Member, Viewer), and access permissions.
          </p>
        </div>
        <Button size="sm">
          <UserPlus className="w-3.5 h-3.5 mr-1" /> Invite Member
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Organization Members ({members.length || 1})</CardTitle>
          <CardDescription>Multi-tenant isolated memberships</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {members.length > 0 ? (
              members.map((m) => (
                <div key={m.id} className="py-3 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold text-xs uppercase">
                      {m.firstName?.[0]}
                      {m.lastName?.[0]}
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {m.firstName} {m.lastName}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{m.email}</p>
                    </div>
                  </div>
                  <Badge variant={m.role === 'OWNER' ? 'purple' : 'default'} size="sm">
                    {m.role}
                  </Badge>
                </div>
              ))
            ) : user ? (
              <div className="py-3 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold text-xs uppercase">
                    {user.firstName[0]}
                    {user.lastName[0]}
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {user.firstName} {user.lastName}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{user.email}</p>
                  </div>
                </div>
                <Badge variant="purple" size="sm">
                  {user.role}
                </Badge>
              </div>
            ) : null}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
