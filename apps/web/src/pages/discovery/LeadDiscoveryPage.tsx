import React, { useState, useEffect } from 'react';
import {
  Compass,
  Search,
  MapPin,
  Play,
  CheckCircle,
  AlertCircle,
  Download,
  Flame,
  Globe2,
  Phone,
  ShieldCheck,
  Sparkles,
  ExternalLink,
  Layers,
} from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { LocationAutocomplete } from '../../components/ui/LocationAutocomplete';
import { BUSINESS_CATEGORIES, PlaceResult, PlaceSearchResponse } from '@leadfinder/shared';
import { useToast } from '../../contexts/ToastContext';
import { apiClient } from '../../lib/api';

export const LeadDiscoveryPage: React.FC = () => {
  const [selectedCategory, setSelectedCategory] = useState<string>(BUSINESS_CATEGORIES[0]);
  const [locationName, setLocationName] = useState('Dallas, TX');
  const [radiusKm, setRadiusKm] = useState(15);
  const [minRating, setMinRating] = useState(1.5);
  const [maxRating, setMaxRating] = useState(5.0);
  const [minReviews, setMinReviews] = useState(3);
  const [withoutWebsiteOnly, setWithoutWebsiteOnly] = useState(true);
  const [locations, setLocations] = useState<any[]>([]);
  const [selectedLocationId, setSelectedLocationId] = useState<string>('');

  const [isSearching, setIsSearching] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [searchResults, setSearchResults] = useState<PlaceSearchResponse | null>(null);
  const [selectedPlaces, setSelectedPlaces] = useState<Set<string>>(new Set());

  // Active Job Tracker
  const [activeJob, setActiveJob] = useState<any | null>(null);

  const { showToast } = useToast();

  useEffect(() => {
    async function loadSavedLocations() {
      try {
        const res = await apiClient<any[]>('/locations');
        if (res.success && res.data) {
          setLocations(res.data);
        }
      } catch {
        // Fallback
      }
    }
    loadSavedLocations();
  }, []);

  const handleLiveSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsSearching(true);
    setSearchResults(null);
    setSelectedPlaces(new Set());

    try {
      const res = await apiClient<PlaceSearchResponse>('/discovery/search', {
        method: 'POST',
        body: JSON.stringify({
          category: selectedCategory,
          locationName: selectedLocationId ? undefined : locationName,
          locationId: selectedLocationId || undefined,
          radiusKm,
          minRating,
          maxRating,
          minReviews,
          withoutWebsiteOnly,
        }),
      });

      if (res.success && res.data) {
        setSearchResults(res.data);
        // Pre-select new leads
        const newIds = new Set(
          res.data.places.filter((p) => !p.isExistingLead).map((p) => p.placeId)
        );
        setSelectedPlaces(newIds);
        showToast(
          'success',
          'Discovery Scan Completed',
          `Found ${res.data.places.length} businesses (${res.data.mode === 'mock' ? 'Mock Mode' : 'Google Places API New'})`
        );
      } else {
        showToast('error', 'Discovery Failed', res.message || 'Error executing search');
      }
    } catch (err: any) {
      showToast('error', 'Search Error', err.message);
    } finally {
      setIsSearching(false);
    }
  };

  const toggleSelectPlace = (placeId: string) => {
    const next = new Set(selectedPlaces);
    if (next.has(placeId)) {
      next.delete(placeId);
    } else {
      next.add(placeId);
    }
    setSelectedPlaces(next);
  };

  const toggleSelectAll = () => {
    if (!searchResults) return;
    if (selectedPlaces.size === searchResults.places.length) {
      setSelectedPlaces(new Set());
    } else {
      setSelectedPlaces(new Set(searchResults.places.map((p) => p.placeId)));
    }
  };

  const handleImportSelected = async () => {
    if (!searchResults || selectedPlaces.size === 0) return;
    setIsImporting(true);

    const placesToImport = searchResults.places
      .filter((p) => selectedPlaces.has(p.placeId))
      .map((p) => ({
        placeId: p.placeId,
        name: p.name,
        category: selectedCategory,
        formattedAddress: p.formattedAddress,
        city: p.city,
        state: p.state,
        country: p.country,
        latitude: p.latitude,
        longitude: p.longitude,
        rating: p.rating,
        reviewsCount: p.reviewsCount,
        googleWebsite: p.googleWebsite,
        nationalPhoneNumber: p.nationalPhoneNumber,
        email: p.email,
      }));

    try {
      const res = await apiClient<any>('/discovery/import', {
        method: 'POST',
        body: JSON.stringify({ places: placesToImport }),
      });

      if (res.success && res.data) {
        showToast(
          'success',
          'Leads Imported to CRM',
          `Imported ${res.data.importedCount} prospects. (${res.data.duplicatesSkipped} duplicates skipped)`
        );
        // Refresh duplicate status in current view
        setSearchResults({
          ...searchResults,
          places: searchResults.places.map((p) =>
            selectedPlaces.has(p.placeId) ? { ...p, isExistingLead: true } : p
          ),
        });
        setSelectedPlaces(new Set());
      } else {
        showToast('error', 'Import Failed', res.message);
      }
    } catch (err: any) {
      showToast('error', 'Import Error', err.message);
    } finally {
      setIsImporting(false);
    }
  };

  const handleStartBackgroundJob = async () => {
    try {
      const res = await apiClient<any>('/discovery/jobs', {
        method: 'POST',
        body: JSON.stringify({
          category: selectedCategory,
          locationName: selectedLocationId ? undefined : locationName,
          locationId: selectedLocationId || undefined,
          radiusKm,
          minRating,
          maxRating,
          minReviews,
          withoutWebsiteOnly,
        }),
      });

      if (res.success && res.data) {
        setActiveJob(res.data);
        showToast('success', 'Job Queued', `Discovery Job #${res.data.id.slice(0, 8)} started in background.`);
      }
    } catch (err: any) {
      showToast('error', 'Job Dispatch Failed', err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Google Places Lead Discovery
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Scan established businesses through Google Places API (New) with minimal field masks, duplicate detection, and direct CRM import.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {searchResults && (
            <Badge variant={searchResults.mode === 'real' ? 'success' : 'purple'} size="md">
              Provider: {searchResults.provider} ({searchResults.mode.toUpperCase()})
            </Badge>
          )}
        </div>
      </div>

      {/* Active Job Notification if any */}
      {activeJob && (
        <div className="p-4 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-3 h-3 rounded-full bg-indigo-600 animate-ping" />
            <div>
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Discovery Job Active ({activeJob.id.slice(0, 8)})
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Scanning target region and importing non-duplicate prospects into CRM pipeline...
              </p>
            </div>
          </div>
          <Badge variant="purple" size="sm">{activeJob.status}</Badge>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Search Parameter Panel */}
        <div className="lg:col-span-1 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Discovery Parameters</CardTitle>
              <CardDescription>Configure target industry and geographical boundaries</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleLiveSearch} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                    Business Category
                  </label>
                  <select
                    value={selectedCategory}
                    onChange={(e) => setSelectedCategory(e.target.value)}
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {BUSINESS_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                {locations.length > 0 && (
                  <div>
                    <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                      Use Saved Location (Optional)
                    </label>
                    <select
                      value={selectedLocationId}
                      onChange={(e) => setSelectedLocationId(e.target.value)}
                      className="w-full text-xs p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="">Custom Location Input Below</option>
                      {locations.map((loc) => (
                        <option key={loc.id} value={loc.id}>
                          {loc.name} ({loc.city}, {loc.state || loc.country})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {!selectedLocationId && (
                  <div>
                    <label className="block text-xs font-semibold mb-1 text-slate-700 dark:text-slate-300">
                      Target City / Address / Zip
                    </label>
                    <LocationAutocomplete
                      value={locationName}
                      onChange={setLocationName}
                      savedLocations={locations}
                      placeholder="Click to pick a country/city or type any location..."
                      required
                    />
                  </div>
                )}

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">Search Radius</span>
                    <span className="font-mono text-indigo-600 dark:text-indigo-400">{radiusKm} km</span>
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

                <div className="grid grid-cols-3 gap-2 pt-1">
                  <div>
                    <label className="block text-[11px] font-semibold mb-1 text-slate-700 dark:text-slate-300">
                      Min Rating
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="5"
                      value={minRating}
                      onChange={(e) => setMinRating(parseFloat(e.target.value) || 0)}
                      className="w-full text-xs p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1 text-slate-700 dark:text-slate-300">
                      Max Rating
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="5"
                      value={maxRating}
                      onChange={(e) => setMaxRating(parseFloat(e.target.value) || 5)}
                      className="w-full text-xs p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1 text-slate-700 dark:text-slate-300">
                      Min Reviews
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="10000"
                      value={minReviews}
                      onChange={(e) => setMinReviews(parseInt(e.target.value, 10) || 0)}
                      className="w-full text-xs p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 cursor-pointer">
                  <div>
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                      Only Without Website
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      Target businesses missing a website
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={withoutWebsiteOnly}
                    onChange={(e) => setWithoutWebsiteOnly(e.target.checked)}
                    className="w-4 h-4 rounded accent-indigo-600 cursor-pointer"
                  />
                </label>

                <div className="pt-2 space-y-2">
                  <Button type="submit" isLoading={isSearching} className="w-full">
                    <Play className="w-3.5 h-3.5 mr-2" /> Live Discovery Scan
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleStartBackgroundJob}
                    className="w-full text-xs"
                  >
                    <Layers className="w-3.5 h-3.5 mr-2" /> Queue As Background Job
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>

        {/* Results Panel */}
        <div className="lg:col-span-2 space-y-6">
          <Card className="flex flex-col min-h-[480px]">
            <CardHeader>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle>Discovered Places & Qualification Preview</CardTitle>
                  <CardDescription>
                    {searchResults
                      ? `Found ${searchResults.places.length} businesses matching criteria`
                      : 'Configure search criteria and run a discovery scan'}
                  </CardDescription>
                </div>

                {searchResults && searchResults.places.length > 0 && (
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={toggleSelectAll}
                      className="text-[11px]"
                    >
                      {selectedPlaces.size === searchResults.places.length ? 'Deselect All' : 'Select All'}
                    </Button>
                    <Button
                      size="sm"
                      isLoading={isImporting}
                      disabled={selectedPlaces.size === 0}
                      onClick={handleImportSelected}
                      className="text-[11px]"
                    >
                      <Download className="w-3 h-3 mr-1.5" />
                      Import {selectedPlaces.size} to CRM
                    </Button>
                  </div>
                )}
              </div>
            </CardHeader>
            <CardContent className="flex-1 p-0">
              {searchResults && searchResults.places.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold uppercase text-[10px] tracking-wider">
                      <tr>
                        <th className="p-3 w-10 text-center">
                          <input
                            type="checkbox"
                            checked={selectedPlaces.size === searchResults.places.length}
                            onChange={toggleSelectAll}
                            className="rounded accent-indigo-600"
                          />
                        </th>
                        <th className="p-3">Business & Address</th>
                        <th className="p-3">Rating / Reviews</th>
                        <th className="p-3">Google Website</th>
                        <th className="p-3">Phone</th>
                        <th className="p-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {searchResults.places.map((place) => (
                        <tr
                          key={place.placeId}
                          className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="p-3 text-center">
                            <input
                              type="checkbox"
                              checked={selectedPlaces.has(place.placeId)}
                              onChange={() => toggleSelectPlace(place.placeId)}
                              className="rounded accent-indigo-600"
                            />
                          </td>
                          <td className="p-3">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {place.name}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-xs">
                              {place.formattedAddress}
                            </div>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="text-[9px] font-mono text-slate-400">
                                Place ID: {place.placeId.slice(0, 16)}...
                              </span>
                              <a
                                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                                  `${place.name} ${place.formattedAddress || ''}`.trim()
                                )}${
                                  place.placeId && !place.placeId.startsWith('geoapify_') && !place.placeId.startsWith('serper_') && !place.placeId.startsWith('mock_')
                                    ? `&query_place_id=${encodeURIComponent(place.placeId)}`
                                    : ''
                                }`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                              >
                                <MapPin className="w-2.5 h-2.5" /> Google Maps
                              </a>
                            </div>
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            <div className="flex items-center gap-1 font-semibold text-slate-900 dark:text-slate-100">
                              <span className="text-amber-500">★</span>
                              {place.rating || 'N/A'}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {place.reviewsCount || 0} reviews
                            </div>
                          </td>
                          <td className="p-3">
                            {place.googleWebsite ? (
                              <a
                                href={place.googleWebsite}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline max-w-[140px] truncate"
                              >
                                <Globe2 className="w-3 h-3 shrink-0" />
                                {place.googleWebsite.replace(/^https?:\/\//, '')}
                              </a>
                            ) : (
                              <Badge variant="warning" size="sm">
                                No Site Listed (Unverified)
                              </Badge>
                            )}
                          </td>
                          <td className="p-3 text-[11px] text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            <div className="flex flex-col gap-1">
                              <span>{place.nationalPhoneNumber || '—'}</span>
                              {place.email ? (
                                <a
                                  href={`mailto:${place.email}`}
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 hover:underline max-w-[160px] truncate"
                                  title={place.email}
                                >
                                  {place.email}
                                </a>
                              ) : (
                                <a
                                  href={`https://www.google.com/search?q=${encodeURIComponent(
                                    `${place.name} ${place.city || ''} email`
                                  )}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                                >
                                  <ExternalLink className="w-2.5 h-2.5" /> Find Email
                                </a>
                              )}
                            </div>
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            {place.isExistingLead ? (
                              <Badge variant="slate" size="sm">
                                Already in CRM
                              </Badge>
                            ) : (
                              <Badge variant="success" size="sm">
                                New Prospect
                              </Badge>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-12">
                  <EmptyState
                    icon={Compass}
                    title="Ready for Discovery Scan"
                    description="Choose your business category and region on the left, then click 'Live Discovery Scan' to query Google Places API."
                  />
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};
