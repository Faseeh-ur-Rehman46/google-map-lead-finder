import React, { useEffect, useRef, useState } from 'react';
import { MapPin, ChevronDown, Globe2, Loader2 } from 'lucide-react';

interface SavedLocationOption {
  id: string;
  name: string;
  city: string;
  state?: string | null;
  country: string;
}

interface LocationAutocompleteProps {
  value: string;
  onChange: (value: string) => void;
  savedLocations?: SavedLocationOption[];
  placeholder?: string;
  required?: boolean;
}

const WORLD_LOCATIONS: Array<{ label: string; group: string }> = [
  // United States
  { label: 'Dallas, TX', group: 'United States' },
  { label: 'New York, NY', group: 'United States' },
  { label: 'Los Angeles, CA', group: 'United States' },
  { label: 'Chicago, IL', group: 'United States' },
  { label: 'Houston, TX', group: 'United States' },
  { label: 'Miami, FL', group: 'United States' },
  { label: 'Austin, TX', group: 'United States' },
  { label: 'Atlanta, GA', group: 'United States' },
  { label: 'San Francisco, CA', group: 'United States' },
  { label: 'Seattle, WA', group: 'United States' },
  // United Kingdom
  { label: 'London, United Kingdom', group: 'United Kingdom' },
  { label: 'Manchester, United Kingdom', group: 'United Kingdom' },
  { label: 'Birmingham, United Kingdom', group: 'United Kingdom' },
  { label: 'Edinburgh, United Kingdom', group: 'United Kingdom' },
  // Canada
  { label: 'Toronto, ON, Canada', group: 'Canada' },
  { label: 'Vancouver, BC, Canada', group: 'Canada' },
  { label: 'Montreal, QC, Canada', group: 'Canada' },
  { label: 'Calgary, AB, Canada', group: 'Canada' },
  // UAE & Middle East
  { label: 'Dubai, UAE', group: 'Middle East' },
  { label: 'Abu Dhabi, UAE', group: 'Middle East' },
  { label: 'Riyadh, Saudi Arabia', group: 'Middle East' },
  { label: 'Doha, Qatar', group: 'Middle East' },
  // Pakistan
  { label: 'Lahore, Pakistan', group: 'Pakistan' },
  { label: 'Karachi, Pakistan', group: 'Pakistan' },
  { label: 'Islamabad, Pakistan', group: 'Pakistan' },
  { label: 'Rawalpindi, Pakistan', group: 'Pakistan' },
  { label: 'Faisalabad, Pakistan', group: 'Pakistan' },
  // Europe & Australia
  { label: 'Paris, France', group: 'Europe & Australia' },
  { label: 'Berlin, Germany', group: 'Europe & Australia' },
  { label: 'Amsterdam, Netherlands', group: 'Europe & Australia' },
  { label: 'Madrid, Spain', group: 'Europe & Australia' },
  { label: 'Sydney, Australia', group: 'Europe & Australia' },
  { label: 'Melbourne, Australia', group: 'Europe & Australia' },
  // Asia
  { label: 'Singapore', group: 'Asia' },
  { label: 'Mumbai, India', group: 'Asia' },
  { label: 'New Delhi, India', group: 'Asia' },
  { label: 'Tokyo, Japan', group: 'Asia' },
  // Countries
  { label: 'United States', group: 'Countries' },
  { label: 'United Kingdom', group: 'Countries' },
  { label: 'Canada', group: 'Countries' },
  { label: 'United Arab Emirates', group: 'Countries' },
  { label: 'Pakistan', group: 'Countries' },
  { label: 'Australia', group: 'Countries' },
  { label: 'Germany', group: 'Countries' },
  { label: 'France', group: 'Countries' },
  { label: 'India', group: 'Countries' },
];

export const LocationAutocomplete: React.FC<LocationAutocompleteProps> = ({
  value,
  onChange,
  savedLocations = [],
  placeholder = 'e.g. Dallas, TX or London, UK',
  required = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [liveResults, setLiveResults] = useState<string[]>([]);
  const [isSearchingLive, setIsSearchingLive] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const query = value.trim();
    if (!isOpen || query.length < 2) {
      setLiveResults([]);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsSearchingLive(true);
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&limit=8&q=${encodeURIComponent(query)}`,
          {
            headers: { Accept: 'application/json' },
            signal: controller.signal,
          }
        );
        if (res.ok) {
          const data: Array<{ display_name: string }> = await res.json();
          const unique = Array.from(
            new Set(
              data.map((item) => {
                const parts = item.display_name.split(',').map((s) => s.trim());
                return parts.length > 3 ? `${parts[0]}, ${parts[parts.length - 2]}, ${parts[parts.length - 1]}` : item.display_name;
              })
            )
          );
          setLiveResults(unique);
        }
      } catch {
        // Ignore abort/network errors gracefully
      } finally {
        setIsSearchingLive(false);
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [value, isOpen]);

  const q = value.trim().toLowerCase();

  const savedOptions = savedLocations
    .map((loc) => [loc.city, loc.state, loc.country].filter(Boolean).join(', '))
    .filter((label) => !q || label.toLowerCase().includes(q));

  const curatedMatches = WORLD_LOCATIONS.filter(
    (item) => !q || item.label.toLowerCase().includes(q) || item.group.toLowerCase().includes(q)
  );

  const groupedCurated = curatedMatches.reduce<Record<string, string[]>>((acc, item) => {
    if (!acc[item.group]) acc[item.group] = [];
    acc[item.group].push(item.label);
    return acc;
  }, {});

  const handleSelect = (selected: string) => {
    onChange(selected);
    setIsOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={value}
          onFocus={() => setIsOpen(true)}
          onClick={() => setIsOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            setIsOpen(true);
          }}
          placeholder={placeholder}
          required={required}
          className="w-full pl-9 pr-8 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          tabIndex={-1}
          aria-label="Toggle location dropdown"
        >
          {isSearchingLive ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-500" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {isOpen && (
        <div className="absolute z-50 mt-1.5 w-full max-h-72 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl py-1.5 text-xs">
          {liveResults.length > 0 && (
            <div className="mb-1">
              <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                <Globe2 className="w-3 h-3" /> Global Search Matches
              </div>
              {liveResults.map((loc) => (
                <button
                  key={`live-${loc}`}
                  type="button"
                  onClick={() => handleSelect(loc)}
                  className="w-full text-left px-3 py-1.5 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 text-slate-800 dark:text-slate-200 flex items-center gap-2"
                >
                  <MapPin className="w-3 h-3 text-indigo-500 shrink-0" />
                  <span className="truncate">{loc}</span>
                </button>
              ))}
            </div>
          )}

          {savedOptions.length > 0 && (
            <div className="mb-1">
              <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Saved Locations
              </div>
              {savedOptions.map((loc, i) => (
                <button
                  key={`saved-${i}-${loc}`}
                  type="button"
                  onClick={() => handleSelect(loc)}
                  className="w-full text-left px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 truncate"
                >
                  {loc}
                </button>
              ))}
            </div>
          )}

          {Object.entries(groupedCurated).map(([group, items]) => (
            <div key={group} className="mb-1">
              <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {group}
              </div>
              {items.map((loc) => (
                <button
                  key={`curated-${loc}`}
                  type="button"
                  onClick={() => handleSelect(loc)}
                  className="w-full text-left px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-between"
                >
                  <span>{loc}</span>
                </button>
              ))}
            </div>
          ))}

          {liveResults.length === 0 && savedOptions.length === 0 && curatedMatches.length === 0 && (
            <div className="px-3 py-2 text-slate-400 text-[11px]">
              {isSearchingLive ? 'Searching worldwide locations...' : `Press Live Discovery Scan to search "${value}"`}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
