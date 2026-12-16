import { IPlacesProvider } from './places.interface.js';
import { PlaceSearchParams, PlaceSearchResponse, PlaceResult } from '@leadfinder/shared';
import { AppError } from '../../utils/errors.util.js';
import { GeoapifyPlacesProvider } from './geoapify-places.provider.js';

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
    if (
      (params.withoutWebsiteOnly || (params.maxRating !== undefined && params.maxRating < 4.0)) &&
      params.category &&
      params.address
    ) {
      // Broaden search terms AND pull unranked Geoapify businesses to surface no-website / lower-rated places
      queries.push(
        `small ${params.category} in ${params.address}`,
        `local ${params.category} in ${params.address}`,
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

    // When targeting no-website or low-rated businesses and Geoapify is configured, fetch unranked local businesses
    // from Geoapify and look up their real Google Maps rating/reviews/website via Serper
    if (
      (params.withoutWebsiteOnly || (params.maxRating !== undefined && params.maxRating < 4.0)) &&
      process.env.GEOAPIFY_API_KEY
    ) {
      try {
        const geo = new GeoapifyPlacesProvider(process.env.GEOAPIFY_API_KEY);
        const geoRes = await geo.searchByText({
          category: params.category,
          address: params.address,
          location: params.location,
          pageSize: 35,
        });
        const existingNames = new Set(rawPlaces.map((p) => (p.title || '').toLowerCase()));
        const prioritizedGeo = params.withoutWebsiteOnly
          ? geoRes.places.filter((gp) => !gp.googleWebsite)
          : geoRes.places;
        const candidates = prioritizedGeo
          .filter((gp) => !existingNames.has(gp.name.toLowerCase()))
          .slice(0, 20);

        const lookups = await Promise.all(
          candidates.map((gp) =>
            this.fetchSerperQuery(`${gp.name} ${params.address || ''}`.trim(), ll)
              .then((arr) => arr[0] || null)
              .catch(() => null)
          )
        );

        for (const match of lookups) {
          if (match) {
            const key = String(match.placeId || match.cid || `${match.title}_${match.address}`);
            if (!seenIds.has(key)) {
              seenIds.add(key);
              rawPlaces.push(match);
            }
          }
        }
      } catch {
        // Ignore Geoapify fallback errors gracefully
      }
    }

    const allMapped: PlaceResult[] = rawPlaces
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
        if (params.withoutWebsiteOnly && place.googleWebsite) return false;
        if (params.minRating && (place.rating ?? 0) < params.minRating) return false;
        if (params.minReviews && (place.reviewsCount || 0) < params.minReviews) return false;
        return true;
      });

    let places = allMapped.filter((place) => {
      if (params.maxRating !== undefined && (place.rating ?? 0) > params.maxRating) return false;
      return true;
    });

    let providerLabel = this.name;
    if (places.length === 0 && params.maxRating !== undefined && allMapped.length > 0) {
      // If none fell strictly under maxRating, return the lowest-rated businesses found sorted ascending
      places = [...allMapped]
        .sort((a, b) => (a.rating ?? 5) - (b.rating ?? 5))
        .slice(0, 15);
      providerLabel = `${this.name} — Lowest Rated Available`;
    } else if (params.maxRating !== undefined) {
      places = places.sort((a, b) => (a.rating ?? 5) - (b.rating ?? 5));
    }

    return {
      places,
      totalFound: places.length,
      provider: providerLabel,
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
