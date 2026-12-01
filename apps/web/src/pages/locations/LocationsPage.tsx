import React, { useState, useEffect } from 'react';
import { MapPin, Plus, Navigation, Globe, Trash2, Search, ArrowRight } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { useToast } from '../../contexts/ToastContext';
import { apiClient } from '../../lib/api';
import { useNavigate } from 'react-router-dom';

export const LocationsPage: React.FC = () => {
  const [locations, setLocations] = useState<any[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('TX');
  const [country, setCountry] = useState('United States');
  const [radiusKm, setRadiusKm] = useState(15);
  const [latitude, setLatitude] = useState<number | undefined>(32.7767);
  const [longitude, setLongitude] = useState<number | undefined>(-96.797);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { showToast } = useToast();
  const navigate = useNavigate();

  const loadLocations = async () => {
    try {
      const res = await apiClient<any[]>('/locations');
      if (res.success && res.data) {
        setLocations(res.data);
      }
    } catch {
      // Fallback
    }
  };

  useEffect(() => {
    loadLocations();
  }, []);

  const handleCreateLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const res = await apiClient<any>('/locations', {
        method: 'POST',
        body: JSON.stringify({
          name,
          address,
          city,
          state,
          country,
          radiusKm,
          latitude,
          longitude,
        }),
      });

      if (res.success && res.data) {
        showToast('success', 'Location Saved', `Saved region "${res.data.name}" successfully.`);
        setIsModalOpen(false);
        setName('');
        setAddress('');
        setCity('');
        loadLocations();
      } else {
        showToast('error', 'Failed to Save', res.message);
      }
    } catch (err: any) {
      showToast('error', 'Error', err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string, locName: string) => {
    if (!confirm(`Delete saved location "${locName}"?`)) return;
    try {
      const res = await apiClient(`/locations/${id}`, { method: 'DELETE' });
      if (res.success) {
        showToast('success', 'Deleted', `Location removed`);
        loadLocations();
      }
    } catch (err: any) {
      showToast('error', 'Delete Failed', err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Target Locations & Regions
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Save custom metropolitan centers, geo-coordinates, and search radii for repeated automated discovery.
          </p>
        </div>
        <Button size="sm" onClick={() => setIsModalOpen(true)}>
          <Plus className="w-3.5 h-3.5 mr-1" /> Add Location
        </Button>
      </div>

      {/* Add Location Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl animate-in zoom-in-95">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-1">
              Add Target Region
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Enter address and coordinates for radius-based Places API discovery.
            </p>

            <form onSubmit={handleCreateLocation} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Region / Location Label</label>
                <input
                  type="text"
                  placeholder="e.g. Dallas Downtown & Uptown"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="w-full text-xs p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Street Address / Landmark</label>
                <input
                  type="text"
                  placeholder="e.g. 1500 Main Street"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  required
                  className="w-full text-xs p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">City</label>
                  <input
                    type="text"
                    placeholder="Dallas"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    required
                    className="w-full text-xs p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">State</label>
                  <input
                    type="text"
                    placeholder="TX"
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    className="w-full text-xs p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-semibold">Search Radius</span>
                  <span className="font-mono text-indigo-600">{radiusKm} km</span>
                </div>
                <input
                  type="range"
                  min="5"
                  max="50"
                  step="5"
                  value={radiusKm}
                  onChange={(e) => setRadiusKm(parseInt(e.target.value, 10))}
                  className="w-full accent-indigo-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-xs font-semibold mb-1">Latitude</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={latitude}
                    onChange={(e) => setLatitude(parseFloat(e.target.value))}
                    className="w-full text-xs p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Longitude</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={longitude}
                    onChange={(e) => setLongitude(parseFloat(e.target.value))}
                    className="w-full text-xs p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3">
                <Button type="button" variant="ghost" size="sm" onClick={() => setIsModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" isLoading={isSubmitting}>
                  Save Region
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Saved Discovery Regions ({locations.length})</CardTitle>
          <CardDescription>Configured coordinates and boundaries</CardDescription>
        </CardHeader>
        <CardContent>
          {locations.length === 0 ? (
            <EmptyState
              icon={MapPin}
              title="No saved locations yet"
              description="Add your first target city or metropolitan area to power single and multi-location discovery."
              actionText="Add Target Location"
              onAction={() => setIsModalOpen(true)}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {locations.map((loc) => (
                <div
                  key={loc.id}
                  className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <Badge variant="purple" size="sm">
                        {loc.radiusKm} km radius
                      </Badge>
                      <button
                        onClick={() => handleDelete(loc.id, loc.name)}
                        className="text-slate-400 hover:text-rose-600 transition-colors"
                        title="Delete location"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {loc.name}
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {loc.address}, {loc.city}, {loc.state || ''} {loc.country}
                    </p>
                    {loc.latitude && loc.longitude && (
                      <p className="text-[10px] font-mono text-slate-400 mt-2">
                        Geo: {loc.latitude.toFixed(4)}, {loc.longitude.toFixed(4)}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-200/60 dark:border-slate-700/50 flex items-center justify-between">
                    <span className="text-[11px] text-slate-500">
                      {loc._count?.searchConfigs || 0} scheduled tasks
                    </span>
                    <button
                      onClick={() => navigate('/discovery')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      Scan Region <ArrowRight className="w-3 h-3" />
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
