import { IPlacesProvider } from './places.interface.js';
import { PlaceSearchParams, PlaceSearchResponse, PlaceResult } from '@leadfinder/shared';
import { AppError } from '../../utils/errors.util.js';

const SERPER_MAPS_URL = 'https://google.serper.dev/maps';

function parseCityState(address?: string): { city?: string; state?: string } {
  if (!address) return {};
  const parts = address.split(',').map((s) => s.trim());
  if (parts.length >= 3) {
    const city = parts[parts.length - 3] || parts[parts.length - 2];
    const stateZip = parts[parts.length - 2] || '';
    const state = stateZip.split(/\s+/)[0];
    return { city, state: state && state.length <= 3 ? state : undefined };
  }
  return {};
}

export class SerperPlacesProvider implements IPlacesProvider {
  public readonly name = 'Serper Google Maps (Live Reviews)';
  public readonly isMock = false;
  private readonly apiKey: string;

  constructor(apiKey: string) {
    if (!apiKey) {
      throw new AppError('SERPER_API_KEY is required for SerperPlacesProvider', 500, 'MISSING_API_KEY');
    }
    this.apiKey = apiKey;
  }

  private async fetchSerperQuery(query: string, ll?: string): Promise<any[]> {
    const body: Record<string, any> = { q: query };
    if (ll) body.ll = ll;

    const res = await fetch(SERPER_MAPS_URL, {
      method: 'POST',
      headers: {
        'X-API-KEY': this.apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new AppError(`Serper Google Maps API error (${res.status}): ${errText}`, res.status, 'SERPER_ERROR');
    }

    const data: any = await res.json();
    return data.places || [];
  }

  async searchByText(params: PlaceSearchParams): Promise<PlaceSearchResponse> {
    const baseQuery = params.query || `${params.category || 'businesses'} in ${params.address || 'Dallas, TX'}`;
    const ll =
      params.location?.latitude && params.location?.longitude
        ? `@${params.location.latitude},${params.location.longitude},14z`
        : undefined;

    const queries = [baseQuery];
    if (params.maxRating !== undefined && params.maxRating < 4.2 && params.category && params.address) {
      // Broaden search terms so Google Maps surfaces lower-rated local listings too
      queries.push(
        `cheap ${params.category} in ${params.address}`,
        `24 hour ${params.category} in ${params.address}`,
        `${params.category} near ${params.address}`
      );
    }

    const batches = await Promise.all(
      queries.map((q) => this.fetchSerperQuery(q, ll).catch(() => []))
    );
    const seenIds = new Set<string>();
    const rawPlaces: any[] = [];
    for (const batch of batches) {
      for (const p of batch) {
        const key = String(p.placeId || p.cid || `${p.title}_${p.address}`);
        if (!seenIds.has(key)) {
          seenIds.add(key);
          rawPlaces.push(p);
        }
      }
    }

    let places: PlaceResult[] = rawPlaces
      .map((p: any, idx: number): PlaceResult => {
        const parsedLoc = parseCityState(p.address);
        return {
          placeId: p.placeId || (p.cid ? `serper_${p.cid}` : `serper_${idx}_${(p.title || '').slice(0, 12)}`),
          name: p.title || 'Unknown Business',
          formattedAddress: p.address || params.address || '',
          city: parsedLoc.city,
          state: parsedLoc.state,
          country: undefined,
          latitude: typeof p.latitude === 'number' ? p.latitude : undefined,
          longitude: typeof p.longitude === 'number' ? p.longitude : undefined,
          rating: typeof p.rating === 'number' ? p.rating : undefined,
          reviewsCount: typeof p.ratingCount === 'number' ? p.ratingCount : 0,
          googleWebsite: p.website || undefined,
          nationalPhoneNumber: p.phoneNumber || undefined,
          types: p.types || (p.type ? [p.type] : []),
          businessStatus: 'OPERATIONAL',
        };
      })
      .filter((place) => {
        if (params.minRating && (place.rating ?? 0) < params.minRating) return false;
        if (params.maxRating !== undefined && (place.rating ?? 0) > params.maxRating) return false;
        if (params.minReviews && (place.reviewsCount || 0) < params.minReviews) return false;
        return true;
      });

    if (params.maxRating !== undefined) {
      places = places.sort((a, b) => (a.rating ?? 5) - (b.rating ?? 5));
    }

    return {
      places,
      totalFound: places.length,
      provider: this.name,
      mode: 'real',
    };
  }

  async searchNearby(params: PlaceSearchParams): Promise<PlaceSearchResponse> {
    return this.searchByText(params);
  }

  async getPlaceDetails(_placeId: string): Promise<PlaceResult | null> {
    return null;
  }
}
