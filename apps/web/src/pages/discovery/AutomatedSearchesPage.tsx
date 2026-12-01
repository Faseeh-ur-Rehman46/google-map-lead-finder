import React, { useState, useEffect } from 'react';
import { Clock, Plus, Play, Pause, Trash2, MapPin } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { BUSINESS_CATEGORIES } from '@leadfinder/shared';
import { useToast } from '../../contexts/ToastContext';
import { apiClient } from '../../lib/api';

export const AutomatedSearchesPage: React.FC = () => {
  const [configs, setConfigs] = useState<any[]>([]);
  const [locations, setLocations] = useState<any[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isMultiModalOpen, setIsMultiModalOpen] = useState(false);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<string>(BUSINESS_CATEGORIES[0]);
  const [locationId, setLocationId] = useState('');
  const [minRating, setMinRating] = useState(4.0);
  const [minReviews, setMinReviews] = useState(20);
  const [scheduleCron, setScheduleCron] = useState('0 9 * * 1');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Multi-location selection
  const [multiLocationIds, setMultiLocationIds] = useState<Set<string>>(new Set());
  const [multiCategory, setMultiCategory] = useState<string>(BUSINESS_CATEGORIES[0]);

  const { showToast } = useToast();

  const loadData = async () => {
    try {
      const [cfgRes, locRes] = await Promise.all([
        apiClient<any[]>('/discovery/configs'),
        apiClient<any[]>('/locations'),
      ]);
      if (cfgRes.success && cfgRes.data) setConfigs(cfgRes.data);
      if (locRes.success && locRes.data) {
        setLocations(locRes.data);
        if (locRes.data.length > 0 && !locationId) {
          setLocationId(locRes.data[0].id);
        }
      }
    } catch {
      // Fallback
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!locationId) {
      showToast('error', 'Location Required', 'Please select or add a target location first');
      return;
    }
    setIsSubmitting(true);

    try {
      const res = await apiClient<any>('/discovery/configs', {
        method: 'POST',
        body: JSON.stringify({
          name,
          category,
          locationId,
          minRating,
          minReviews,
          scheduleCron,
        }),
      });

      if (res.success && res.data) {
        showToast('success', 'Automated Scan Scheduled', `Created "${res.data.name}"`);
        setIsModalOpen(false);
        setName('');
        loadData();
      } else {
        showToast('error', 'Error', res.message);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleActive = async (cfg: any) => {
    const res = await apiClient<any>(`/discovery/configs/${cfg.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !cfg.isActive }),
    });
    if (res.success) {
      showToast('info', cfg.isActive ? 'Schedule Paused' : 'Schedule Resumed', cfg.name);
      loadData();
    }
  };

  const handleRunNow = async (cfg: any) => {
    const res = await apiClient<any>(`/discovery/configs/${cfg.id}/run`, { method: 'POST' });
    if (res.success) {
      showToast('success', 'Discovery Triggered', `Running "${cfg.name}" in background.`);
      loadData();
    }
  };

  const handleDelete = async (id: string) => {
    const res = await apiClient(`/discovery/configs/${id}`, { method: 'DELETE' });
    if (res.success) {
      showToast('success', 'Schedule Removed', 'Deleted automated search configuration');
      loadData();
    }
  };

  const toggleMultiLocation = (id: string) => {
    const next = new Set(multiLocationIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setMultiLocationIds(next);
  };

  const handleStartMultiLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (multiLocationIds.size === 0) {
      showToast('error', 'Select Locations', 'Choose at least one saved location');
      return;
    }

    const res = await apiClient<any>('/discovery/multi-location', {
      method: 'POST',
      body: JSON.stringify({
        category: multiCategory,
        locationIds: Array.from(multiLocationIds),
        minRating,
        minReviews,
      }),
    });

    if (res.success && res.data) {
      showToast(
        'success',
        'Multi-Location Discovery Queued',
        `Dispatched ${res.data.locationsQueued} discovery jobs for ${multiCategory}`
      );
      setIsMultiModalOpen(false);
      setMultiLocationIds(new Set());
    } else {
      showToast('error', 'Failed', res.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Automated & Multi-Location Searches
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Schedule recurring discovery scans and run batch discovery across multiple saved locations simultaneously.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => setIsMultiModalOpen(true)}>
            <MapPin className="w-3.5 h-3.5 mr-1" /> Multi-Location Scan
          </Button>
          <Button size="sm" onClick={() => setIsModalOpen(true)}>
            <Plus className="w-3.5 h-3.5 mr-1" /> New Scheduled Search
          </Button>
        </div>
      </div>

      {/* Multi-location Discovery Modal */}
      {isMultiModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-1">
              Multi-Location Batch Discovery
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Run one category scan across multiple saved regions with automatic Place ID deduplication.
            </p>
            <form onSubmit={handleStartMultiLocation} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Category</label>
                <select
                  value={multiCategory}
                  onChange={(e) => setMultiCategory(e.target.value)}
                  className="w-full text-xs p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {BUSINESS_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Select Saved Locations</label>
                <div className="max-h-44 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
                  {locations.length === 0 ? (
                    <p className="text-xs text-slate-500 p-3 text-center">No saved locations yet.</p>
                  ) : (
                    locations.map((loc) => (
                      <label key={loc.id} className="flex items-center gap-2 p-2.5 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={multiLocationIds.has(loc.id)}
                          onChange={() => toggleMultiLocation(loc.id)}
                          className="rounded accent-indigo-600"
                        />
                        <span className="font-medium">{loc.name}</span>
                        <span className="text-slate-400">({loc.city})</span>
                      </label>
                    ))
                  )}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <Button type="button" variant="ghost" size="sm" onClick={() => setIsMultiModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={multiLocationIds.size === 0}>
                  Launch {multiLocationIds.size} Scan(s)
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Schedule Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-1">
              New Recurring Discovery Scan
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Schedule continuous Places API discovery runs via BullMQ.
            </p>

            <form onSubmit={handleCreate} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Schedule Name</label>
                <input
                  type="text"
                  placeholder="e.g. Weekly Dallas Restaurants & Diners"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="w-full text-xs p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Target Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full text-xs p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {BUSINESS_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Target Location</label>
                <select
                  value={locationId}
                  onChange={(e) => setLocationId(e.target.value)}
                  required
                  className="w-full text-xs p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {locations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name} ({loc.city})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Frequency</label>
                <select
                  value={scheduleCron}
                  onChange={(e) => setScheduleCron(e.target.value)}
                  className="w-full text-xs p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="0 9 * * 1">Weekly (Every Monday 9:00 AM)</option>
                  <option value="0 9 1 * *">Monthly (1st of each month)</option>
                  <option value="0 0 * * *">Daily (Midnight)</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3">
                <Button type="button" variant="ghost" size="sm" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" isLoading={isSubmitting}>
                  Save Schedule
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Configured Discovery Schedules ({configs.length})</CardTitle>
          <CardDescription>Automated recurring scans mapped to BullMQ queues</CardDescription>
        </CardHeader>
        <CardContent>
          {configs.length === 0 ? (
            <EmptyState
              icon={Clock}
              title="No automated searches scheduled"
              description="Scheduled discovery allows LeadFinder to poll regions automatically to discover newly opened businesses."
              actionText="Schedule First Discovery"
              onAction={() => setIsModalOpen(true)}
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {configs.map((cfg) => (
                <div key={cfg.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {cfg.name}
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Category: {cfg.category} • Location: {cfg.location?.name || 'Region'} • Cron: {cfg.scheduleCron}
                      {cfg.lastRunAt && ` • Last run: ${new Date(cfg.lastRunAt).toLocaleString()}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={cfg.isActive ? 'success' : 'slate'} size="sm">
                      {cfg.isActive ? 'Active' : 'Paused'}
                    </Badge>
                    <Button size="sm" variant="outline" onClick={() => handleRunNow(cfg)}>
                      <Play className="w-3 h-3 mr-1" /> Run Now
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => handleToggleActive(cfg)}>
                      {cfg.isActive ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    </Button>
                    <button
                      onClick={() => handleDelete(cfg.id)}
                      className="text-slate-400 hover:text-rose-600 transition-colors p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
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
