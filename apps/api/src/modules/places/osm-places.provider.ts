import { IPlacesProvider } from './places.interface.js';
import { PlaceSearchParams, PlaceSearchResponse, PlaceResult } from '@leadfinder/shared';
import { AppError } from '../../utils/errors.util.js';

const NOMINATIM_SEARCH_URL = 'https://nominatim.openstreetmap.org/search';
const NOMINATIM_LOOKUP_URL = 'https://nominatim.openstreetmap.org/lookup';
const PHOTON_API_URL = 'https://photon.komoot.io/api/';
const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';

const USER_AGENT = 'LeadFinder/1.0 (https://leadfinder.app)';

interface CategoryMapping {
  osmTags: Array<[string, string]>;
  searchKeyword: string;
}

function mapCategory(category?: string): CategoryMapping {
  const c = (category || '').toLowerCase();
  if (c.includes('restaurant') || c.includes('food') || c.includes('cafe')) {
    return { osmTags: [['amenity', 'restaurant'], ['amenity', 'cafe']], searchKeyword: 'restaurant' };
  }
  if (c.includes('car') || c.includes('dealer') || c.includes('auto')) {
    return { osmTags: [['shop', 'car'], ['shop', 'car_repair']], searchKeyword: 'auto' };
  }
  if (c.includes('dental') || c.includes('dentist')) {
    return { osmTags: [['amenity', 'dentist']], searchKeyword: 'dental' };
  }
  if (c.includes('clinic') || c.includes('health') || c.includes('doctor')) {
    return { osmTags: [['amenity', 'clinic'], ['amenity', 'doctors']], searchKeyword: 'clinic' };
  }
  if (c.includes('real estate') || c.includes('property')) {
    return { osmTags: [['office', 'estate_agent']], searchKeyword: 'realty' };
  }
  if (c.includes('hotel') || c.includes('lodging')) {
    return { osmTags: [['tourism', 'hotel'], ['tourism', 'motel']], searchKeyword: 'hotel' };
  }
  if (c.includes('gym') || c.includes('fitness')) {
    return { osmTags: [['leisure', 'fitness_centre']], searchKeyword: 'fitness' };
  }
  if (c.includes('law') || c.includes('attorney')) {
    return { osmTags: [['office', 'lawyer']], searchKeyword: 'law' };
  }
  if (c.includes('accountant') || c.includes('tax')) {
    return { osmTags: [['office', 'accountant']], searchKeyword: 'accounting' };
  }
  if (c.includes('roof') || c.includes('construction')) {
    return { osmTags: [['craft', 'roofer'], ['craft', 'builder']], searchKeyword: 'roofing' };
  }
  if (c.includes('hvac') || c.includes('plumb')) {
    return { osmTags: [['craft', 'plumber'], ['craft', 'hvac']], searchKeyword: 'plumbing' };
  }
  return { osmTags: [['shop', 'general'], ['office', 'company']], searchKeyword: category || 'shop' };
}

export class OpenStreetMapPlacesProvider implements IPlacesProvider {
  public readonly name = 'OpenStreetMap (Free Live)';
  public readonly isMock = false;

  private async geocodeAddress(
    address: string
  ): Promise<{ latitude: number; longitude: number; displayName: string }> {
    const url = `${NOMINATIM_SEARCH_URL}?format=json&limit=1&q=${encodeURIComponent(address)}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      throw new AppError(`OpenStreetMap geocoding failed (${res.status})`, 502, 'OSM_GEOCODE_FAILED');
    }

    const items: any[] = (await res.json()) as any[];
    if (!items || items.length === 0) {
      throw new AppError(
        `Could not resolve location "${address}". Try a city name like "Dallas, TX" or "Lahore, Pakistan".`,
        404,
        'LOCATION_NOT_FOUND'
      );
    }

    return {
      latitude: parseFloat(items[0].lat),
      longitude: parseFloat(items[0].lon),
      displayName: items[0].display_name || address,
    };
  }

  private async tryOverpassSearch(
    bbox: string,
    osmTags: Array<[string, string]>,
    limit: number,
    fallbackCity: string
  ): Promise<PlaceResult[] | null> {
    try {
      const statements = osmTags
        .map(([k, v]) => `  node["${k}"="${v}"]["name"](${bbox});`)
        .join('\n');
      const query = `[out:json][timeout:6];\n(\n${statements}\n);\nout ${limit};`;

      const res = await fetch(OVERPASS_URL, {
        method: 'POST',
        headers: {
          'User-Agent': USER_AGENT,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(6000),
      });

      if (!res.ok) return null;
      const data: any = await res.json();
      const elements = (data.elements || []).filter((el: any) => el.tags?.name);
      if (elements.length === 0) return null;

      return elements.map((el: any) => this.mapOverpassElement(el, fallbackCity));
    } catch {
      return null;
    }
  }

  private async searchViaPhotonAndNominatim(
    lat: number,
    lon: number,
    radiusKm: number,
    mapping: CategoryMapping,
    limit: number,
    fallbackCity: string
  ): Promise<PlaceResult[]> {
    const latDelta = radiusKm / 111.0;
    const lonDelta = radiusKm / (111.0 * Math.max(Math.cos((lat * Math.PI) / 180), 0.1));
    // Photon bbox order: minLon,minLat,maxLon,maxLat
    const photonBbox = `${(lon - lonDelta).toFixed(5)},${(lat - latDelta).toFixed(5)},${(lon + lonDelta).toFixed(5)},${(lat + latDelta).toFixed(5)}`;

    const params = new URLSearchParams({
      q: mapping.searchKeyword,
      lat: lat.toFixed(5),
      lon: lon.toFixed(5),
      bbox: photonBbox,
      limit: String(Math.min(limit, 30)),
    });
    for (const [k, v] of mapping.osmTags) {
      params.append('osm_tag', `${k}:${v}`);
    }

    const photonRes = await fetch(`${PHOTON_API_URL}?${params.toString()}`, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      signal: AbortSignal.timeout(10000),
    });

    if (!photonRes.ok) {
      throw new AppError(`OpenStreetMap search failed (${photonRes.status})`, 502, 'OSM_SEARCH_FAILED');
    }

    const photonData: any = await photonRes.json();
    const features: any[] = (photonData.features || []).filter((f: any) => f.properties?.name);

    if (features.length === 0) {
      return [];
    }

    // Batch-enrich with Nominatim lookup to get official website + phone tags in one call
    const osmIds = features
      .slice(0, 30)
      .map((f: any) => `${f.properties.osm_type}${f.properties.osm_id}`)
      .filter((id: string) => /^[NWR]\d+$/.test(id));

    const enrichedByOsmKey = new Map<string, any>();
    if (osmIds.length > 0) {
      try {
        const lookupUrl = `${NOMINATIM_LOOKUP_URL}?format=json&extratags=1&addressdetails=1&osm_ids=${osmIds.join(',')}`;
        const lookupRes = await fetch(lookupUrl, {
          headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
          signal: AbortSignal.timeout(10000),
        });
        if (lookupRes.ok) {
          const lookupItems: any[] = (await lookupRes.json()) as any[];
          for (const item of lookupItems) {
            const prefix =
              item.osm_type === 'node' ? 'N' : item.osm_type === 'way' ? 'W' : 'R';
            enrichedByOsmKey.set(`${prefix}${item.osm_id}`, item);
          }
        }
      } catch {
        // Proceed with Photon base data if enrichment times out
      }
    }

    return features.map((f: any) => {
      const p = f.properties;
      const key = `${p.osm_type}${p.osm_id}`;
      const enriched = enrichedByOsmKey.get(key);
      const extra = enriched?.extratags || {};
      const addr = enriched?.address || {};

      const street = [p.housenumber || addr.house_number, p.street || addr.road]
        .filter(Boolean)
        .join(' ');
      const city = p.city || addr.city || addr.town || fallbackCity.split(',')[0]?.trim();
      const state = p.state || addr.state || undefined;
      const country = p.country || addr.country || undefined;

      const formattedAddress =
        [street, city, state, p.postcode || addr.postcode, country].filter(Boolean).join(', ') ||
        enriched?.display_name ||
        fallbackCity;

      return {
        placeId: `osm_${p.osm_type}_${p.osm_id}`,
        name: p.name,
        formattedAddress,
        city,
        state,
        country,
        latitude: f.geometry?.coordinates?.[1],
        longitude: f.geometry?.coordinates?.[0],
        rating: undefined,
        reviewsCount: 0,
        googleWebsite: extra.website || extra['contact:website'] || extra.url || undefined,
        nationalPhoneNumber: extra.phone || extra['contact:phone'] || extra['phone:mobile'] || undefined,
        types: [p.osm_value].filter(Boolean),
        businessStatus: 'OPERATIONAL',
      };
    });
  }

  async searchByText(params: PlaceSearchParams): Promise<PlaceSearchResponse> {
    let lat = params.location?.latitude;
    let lon = params.location?.longitude;
    const fallbackCity = params.address || 'Dallas, TX';

    if (lat === undefined || lon === undefined) {
      const geo = await this.geocodeAddress(params.address || params.query || 'Dallas, TX');
      lat = geo.latitude;
      lon = geo.longitude;
    }

    const radiusKm = Math.min(Math.max((params.location?.radiusMeters || 10000) / 1000, 1), 25);
    const limit = Math.min(params.pageSize || 20, 30);
    const mapping = mapCategory(params.category);

    // Bounding box for Overpass (south,west,north,east)
    const latDelta = Math.min(radiusKm, 8) / 111.0;
    const lonDelta = Math.min(radiusKm, 8) / (111.0 * Math.max(Math.cos((lat * Math.PI) / 180), 0.1));
    const overpassBbox = `${(lat - latDelta).toFixed(5)},${(lon - lonDelta).toFixed(5)},${(lat + latDelta).toFixed(5)},${(lon + lonDelta).toFixed(5)}`;

    // 1. Try Overpass first (6s timeout); if busy/throttled, fall back to Photon + Nominatim batch lookup
    let places = await this.tryOverpassSearch(overpassBbox, mapping.osmTags, limit, fallbackCity);
    if (!places || places.length === 0) {
      places = await this.searchViaPhotonAndNominatim(
        lat,
        lon,
        radiusKm,
        mapping,
        limit,
        fallbackCity
      );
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

  async getPlaceDetails(placeId: string): Promise<PlaceResult | null> {
    const match = placeId.match(/^osm_([NWR])_(\d+)$/);
    if (!match) return null;

    const osmId = `${match[1]}${match[2]}`;
    const res = await fetch(
      `${NOMINATIM_LOOKUP_URL}?format=json&extratags=1&addressdetails=1&osm_ids=${osmId}`,
      {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
        signal: AbortSignal.timeout(10000),
      }
    );

    if (!res.ok) return null;
    const items: any[] = (await res.json()) as any[];
    if (!items.length) return null;

    const item = items[0];
    const extra = item.extratags || {};
    const addr = item.address || {};

    return {
      placeId,
      name: item.name || item.display_name?.split(',')[0] || 'Business',
      formattedAddress: item.display_name || '',
      city: addr.city || addr.town,
      state: addr.state,
      country: addr.country,
      latitude: parseFloat(item.lat),
      longitude: parseFloat(item.lon),
      googleWebsite: extra.website || extra['contact:website'] || undefined,
      nationalPhoneNumber: extra.phone || extra['contact:phone'] || undefined,
      types: [item.type].filter(Boolean),
      businessStatus: 'OPERATIONAL',
    };
  }

  private mapOverpassElement(el: any, fallbackCity: string): PlaceResult {
    const tags = el.tags || {};
    const street = [tags['addr:housenumber'], tags['addr:street']].filter(Boolean).join(' ');
    const city =
      tags['addr:city'] || tags['addr:town'] || tags['addr:suburb'] || fallbackCity.split(',')[0]?.trim();
    const state = tags['addr:state'] || undefined;
    const country = tags['addr:country'] || undefined;

    const formattedAddress =
      [street, city, state, tags['addr:postcode'], country].filter(Boolean).join(', ') ||
      fallbackCity;

    const typePrefix = el.type === 'node' ? 'N' : el.type === 'way' ? 'W' : 'R';

    return {
      placeId: `osm_${typePrefix}_${el.id}`,
      name: tags.name,
      formattedAddress,
      city,
      state,
      country,
      latitude: el.lat ?? el.center?.lat,
      longitude: el.lon ?? el.center?.lon,
      rating: undefined,
      reviewsCount: 0,
      googleWebsite: tags.website || tags['contact:website'] || tags.url || undefined,
      nationalPhoneNumber: tags.phone || tags['contact:phone'] || tags['phone:mobile'] || undefined,
      types: [tags.amenity, tags.shop, tags.office, tags.craft, tags.tourism, tags.leisure].filter(
        Boolean
      ),
      businessStatus: 'OPERATIONAL',
    };
  }
}
