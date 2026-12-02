import { IPlacesProvider } from './places.interface.js';
import { PlaceSearchParams, PlaceSearchResponse, PlaceResult } from '@leadfinder/shared';
import { AppError } from '../../utils/errors.util.js';

const GEOAPIFY_GEOCODE_URL = 'https://api.geoapify.com/v1/geocode/search';
const GEOAPIFY_PLACES_URL = 'https://api.geoapify.com/v2/places';

function mapCategoryToGeoapify(category?: string): string {
  const c = (category || '').toLowerCase();
  if (c.includes('restaurant') || c.includes('food') || c.includes('cafe')) {
    return 'catering.restaurant,catering.cafe,catering.fast_food';
  }
  if (c.includes('car') || c.includes('dealer') || c.includes('auto')) {
    return 'commercial.vehicle,service.vehicle';
  }
  if (c.includes('dental') || c.includes('dentist')) {
    return 'healthcare.dentist';
  }
  if (c.includes('clinic') || c.includes('health') || c.includes('doctor')) {
    return 'healthcare.clinic_or_praxis,healthcare.dentist,healthcare.hospital';
  }
  if (c.includes('real estate') || c.includes('property')) {
    return 'office.estate_agent';
  }
  if (c.includes('hotel') || c.includes('lodging')) {
    return 'accommodation.hotel,accommodation.motel,accommodation.guest_house';
  }
  if (c.includes('gym') || c.includes('fitness')) {
    return 'sport.fitness';
  }
  if (c.includes('law') || c.includes('attorney')) {
    return 'office.lawyer';
  }
  if (c.includes('accountant') || c.includes('tax')) {
    return 'office.accountant';
  }
  if (c.includes('roof') || c.includes('construction') || c.includes('hvac') || c.includes('plumb')) {
    return 'service,commercial';
  }
  return 'commercial,catering,service,healthcare';
}

export class GeoapifyPlacesProvider implements IPlacesProvider {
  public readonly name = 'Geoapify Places (Free Live)';
  public readonly isMock = false;
  private readonly apiKey: string;

  constructor(apiKey: string) {
    if (!apiKey) {
      throw new AppError('GEOAPIFY_API_KEY is required for GeoapifyPlacesProvider', 500, 'MISSING_API_KEY');
    }
    this.apiKey = apiKey;
  }

  private async geocode(address: string): Promise<{ latitude: number; longitude: number }> {
    const url = `${GEOAPIFY_GEOCODE_URL}?text=${encodeURIComponent(address)}&limit=1&apiKey=${encodeURIComponent(this.apiKey)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(10000) });

    if (!res.ok) {
      const errText = await res.text();
      throw new AppError(`Geoapify geocode failed (${res.status}): ${errText}`, res.status, 'GEOAPIFY_ERROR');
    }

    const data: any = await res.json();
    const first = data.features?.[0]?.properties;
    if (!first) {
      throw new AppError(`Could not resolve location "${address}"`, 404, 'LOCATION_NOT_FOUND');
    }

    return { latitude: first.lat, longitude: first.lon };
  }

  async searchByText(params: PlaceSearchParams): Promise<PlaceSearchResponse> {
    let lat = params.location?.latitude;
    let lon = params.location?.longitude;

    if (lat === undefined || lon === undefined) {
      const coords = await this.geocode(params.address || params.query || 'Dallas, TX');
      lat = coords.latitude;
      lon = coords.longitude;
    }

    const radiusMeters = Math.min(Math.max(params.location?.radiusMeters || 15000, 1000), 50000);
    const limit = Math.min(params.pageSize || 25, 50);
    const categories = mapCategoryToGeoapify(params.category);

    const url = `${GEOAPIFY_PLACES_URL}?categories=${encodeURIComponent(categories)}&filter=circle:${lon},${lat},${radiusMeters}&bias=proximity:${lon},${lat}&limit=${limit}&apiKey=${encodeURIComponent(this.apiKey)}`;

    const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) {
      const errText = await res.text();
      throw new AppError(`Geoapify Places API error (${res.status}): ${errText}`, res.status, 'GEOAPIFY_ERROR');
    }

    const data: any = await res.json();
    const features: any[] = (data.features || []).filter((f: any) => f.properties?.name);

    const places: PlaceResult[] = features.map((f: any) => {
      const p = f.properties;
      const raw = p.datasource?.raw || {};
      const website =
        p.website || p.contact?.website || raw.website || raw['contact:website'] || undefined;
      const phone =
        p.contact?.phone || raw.phone || raw['contact:phone'] || raw['phone:mobile'] || undefined;
      const email =
        p.contact?.email || raw.email || raw['contact:email'] || undefined;

      return {
        placeId: `geoapify_${p.place_id}`,
        name: p.name,
        formattedAddress: p.formatted || [p.address_line1, p.address_line2].filter(Boolean).join(', '),
        city: p.city || p.town || p.suburb || undefined,
        state: p.state_code || p.state || undefined,
        country: p.country || undefined,
        latitude: p.lat,
        longitude: p.lon,
        rating: undefined,
        reviewsCount: 0,
        googleWebsite: website,
        nationalPhoneNumber: phone,
        email,
        types: p.categories || [],
        businessStatus: 'OPERATIONAL',
      };
    });

    // Prioritize businesses that already include phone/website details at the top
    places.sort((a, b) => {
      const scoreA = (a.nationalPhoneNumber ? 2 : 0) + (a.googleWebsite ? 1 : 0);
      const scoreB = (b.nationalPhoneNumber ? 2 : 0) + (b.googleWebsite ? 1 : 0);
      return scoreB - scoreA;
    });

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

  async getPlaceDetails(placeId: string): Promise<PlaceResult | null> {
    const rawId = placeId.replace(/^geoapify_/, '');
    const url = `https://api.geoapify.com/v2/place-details?id=${encodeURIComponent(rawId)}&apiKey=${encodeURIComponent(this.apiKey)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) return null;

    const data: any = await res.json();
    const p = data.features?.[0]?.properties;
    if (!p) return null;

    const raw = p.datasource?.raw || {};
    return {
      placeId,
      name: p.name || p.address_line1 || 'Business',
      formattedAddress: p.formatted || '',
      city: p.city,
      state: p.state_code || p.state,
      country: p.country,
      latitude: p.lat,
      longitude: p.lon,
      googleWebsite: p.website || raw.website || undefined,
      nationalPhoneNumber: p.contact?.phone || raw.phone || undefined,
      types: p.categories || [],
      businessStatus: 'OPERATIONAL',
    };
  }
}
