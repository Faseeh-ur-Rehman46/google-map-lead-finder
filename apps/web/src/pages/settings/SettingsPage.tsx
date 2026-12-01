import React, { useState } from 'react';
import { Settings, Save, Shield, Sliders, Database } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';

export const SettingsPage: React.FC = () => {
  const { organization } = useAuth();
  const { showToast } = useToast();
  const [orgName, setOrgName] = useState(organization?.name || 'LeadFinder');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    showToast('success', 'Settings Saved', 'Organization settings have been updated.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            System & Organization Settings
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Configure tenant branding, deterministic scoring rules, and outreach rate limits.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Organization Profile</CardTitle>
            <CardDescription>Manage workspace details</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                  Organization Name
                </label>
                <input
                  type="text"
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                  Workspace Plan
                </label>
                <input
                  type="text"
                  disabled
                  value={organization?.plan || 'ENTERPRISE'}
                  className="w-full text-xs p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/50 text-slate-500 cursor-not-allowed"
                />
              </div>

              <Button type="submit" size="sm">
                <Save className="w-3.5 h-3.5 mr-1.5" /> Save Changes
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Deterministic Scoring Weights</CardTitle>
            <CardDescription>Configured rule-based values (Max 100)</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-400">Verified Missing Website</span>
              <span className="font-semibold text-indigo-600 dark:text-indigo-400">35 pts</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-400">Broken / Dead Domain</span>
              <span className="font-semibold text-indigo-600 dark:text-indigo-400">30 pts</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-400">Outdated Website</span>
              <span className="font-semibold text-indigo-600 dark:text-indigo-400">25 pts</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-400">Basic Free Subdomain</span>
              <span className="font-semibold text-indigo-600 dark:text-indigo-400">15 pts</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-400">Rating 4.0 or Above</span>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">20 pts</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-600 dark:text-slate-400">Reviews Count (100+)</span>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">25 pts</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
