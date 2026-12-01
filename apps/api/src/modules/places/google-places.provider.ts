import { IPlacesProvider } from './places.interface.js';
import { PlaceSearchParams, PlaceSearchResponse, PlaceResult } from '@leadfinder/shared';
import { AppError } from '../../utils/errors.util.js';

export class GooglePlacesNewProvider implements IPlacesProvider {
  public readonly name = 'GooglePlacesNewProvider';
  public readonly isMock = false;
  private readonly apiKey: string;
  private readonly baseUrl = 'https://places.googleapis.com/v1';

  constructor(apiKey: string) {
    if (!apiKey) {
      throw new AppError('Google Places API key is required for GooglePlacesNewProvider', 500, 'MISSING_API_KEY');
    }
    this.apiKey = apiKey;
  }

  // Explicit, minimal required field mask complying with Places API (New)
  private getFieldMask(): string {
    return [
      'places.id',
      'places.displayName',
      'places.formattedAddress',
      'places.location',
      'places.rating',
      'places.userRatingCount',
      'places.websiteUri',
      'places.nationalPhoneNumber',
      'places.types',
      'places.businessStatus',
      'nextPageToken',
    ].join(',');
  }

  async searchByText(params: PlaceSearchParams): Promise<PlaceSearchResponse> {
    const textQuery = params.query || (params.category ? `${params.category} in ${params.address || 'city'}` : 'local businesses');
    const url = `${this.baseUrl}/places:searchText`;

    const requestBody: Record<string, unknown> = {
      textQuery,
      pageSize: Math.min(params.pageSize || 20, 20),
    };

    if (params.location) {
      requestBody.locationBias = {
        circle: {
          center: {
            latitude: params.location.latitude,
            longitude: params.location.longitude,
          },
          radius: params.location.radiusMeters || 15000,
        },
      };
    }

    if (params.minRating && params.minRating > 0) {
      requestBody.minRating = params.minRating;
    }

    if (params.pageToken) {
      requestBody.pageToken = params.pageToken;
    }

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': this.apiKey,
        'X-Goog-FieldMask': this.getFieldMask(),
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new AppError(`Google Places API error (${response.status}): ${errText}`, response.status, 'PLACES_API_ERROR');
    }

    const data: any = await response.json();
    const rawPlaces = data.places || [];

    const places: PlaceResult[] = rawPlaces.map((p: any) => this.mapGooglePlaceToResult(p));

    return {
      places,
      nextPageToken: data.nextPageToken,
      totalFound: places.length,
      provider: this.name,
      mode: 'real',
    };
  }

  async searchNearby(params: PlaceSearchParams): Promise<PlaceSearchResponse> {
    if (!params.location) {
      throw new AppError('Location coordinates are required for Nearby Search', 400, 'LOCATION_REQUIRED');
    }

    const url = `${this.baseUrl}/places:searchNearby`;
    const requestBody: Record<string, unknown> = {
      locationRestriction: {
        circle: {
          center: {
            latitude: params.location.latitude,
            longitude: params.location.longitude,
          },
          radius: params.location.radiusMeters || 15000,
        },
      },
      maxResultCount: Math.min(params.pageSize || 20, 20),
    };

    if (params.pageToken) {
      requestBody.pageToken = params.pageToken;
    }

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': this.apiKey,
        'X-Goog-FieldMask': this.getFieldMask(),
      },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new AppError(`Google Places API error (${response.status}): ${errText}`, response.status, 'PLACES_API_ERROR');
    }

    const data: any = await response.json();
    const rawPlaces = data.places || [];
    const places: PlaceResult[] = rawPlaces.map((p: any) => this.mapGooglePlaceToResult(p));

    return {
      places,
      nextPageToken: data.nextPageToken,
      totalFound: places.length,
      provider: this.name,
      mode: 'real',
    };
  }

  async getPlaceDetails(placeId: string): Promise<PlaceResult | null> {
    const url = `${this.baseUrl}/places/${placeId}`;
    const fieldMask = [
      'id',
      'displayName',
      'formattedAddress',
      'location',
      'rating',
      'userRatingCount',
      'websiteUri',
      'nationalPhoneNumber',
      'types',
      'businessStatus',
    ].join(',');

    const response = await fetch(url, {
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': this.apiKey,
        'X-Goog-FieldMask': fieldMask,
      },
    });

    if (response.status === 404) {
      return null;
    }

    if (!response.ok) {
      const errText = await response.text();
      throw new AppError(`Google Place Details error (${response.status}): ${errText}`, response.status, 'PLACES_API_ERROR');
    }

    const data: any = await response.json();
    return this.mapGooglePlaceToResult(data);
  }

  private mapGooglePlaceToResult(p: any): PlaceResult {
    const addressParts = (p.formattedAddress || '').split(',').map((s: string) => s.trim());
    const city = addressParts.length > 2 ? addressParts[addressParts.length - 3] : undefined;
    const stateCountry = addressParts.length > 1 ? addressParts[addressParts.length - 2] : undefined;

    return {
      placeId: p.id,
      name: p.displayName?.text || p.displayName || 'Unknown Business',
      formattedAddress: p.formattedAddress || '',
      city,
      state: stateCountry?.split(' ')[0],
      country: addressParts[addressParts.length - 1],
      latitude: p.location?.latitude,
      longitude: p.location?.longitude,
      rating: p.rating,
      reviewsCount: p.userRatingCount || 0,
      googleWebsite: p.websiteUri || undefined,
      nationalPhoneNumber: p.nationalPhoneNumber || undefined,
      types: p.types || [],
      businessStatus: p.businessStatus || 'OPERATIONAL',
    };
  }
}
