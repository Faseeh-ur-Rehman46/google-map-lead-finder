import { IPlacesProvider } from './places.interface.js';
import { GooglePlacesNewProvider } from './google-places.provider.js';
import { GeoapifyPlacesProvider } from './geoapify-places.provider.js';
import { OpenStreetMapPlacesProvider } from './osm-places.provider.js';
import { MockPlacesProvider } from './mock-places.provider.js';

export function getPlacesProvider(): IPlacesProvider {
  const providerMode = (process.env.PLACES_PROVIDER_MODE || '').toLowerCase();
  const googleKey = process.env.GOOGLE_PLACES_API_KEY;
  const geoapifyKey = process.env.GEOAPIFY_API_KEY;

  // Test environment always uses deterministic MockPlacesProvider unless explicitly forced live
  if (process.env.NODE_ENV === 'test' && process.env.FORCE_LIVE_PLACES_IN_TEST !== 'true') {
    return new MockPlacesProvider();
  }

  if (providerMode === 'mock') {
    return new MockPlacesProvider();
  }

  if (providerMode === 'google' && googleKey) {
    return new GooglePlacesNewProvider(googleKey);
  }

  if (providerMode === 'geoapify' && geoapifyKey) {
    return new GeoapifyPlacesProvider(geoapifyKey);
  }

  if (providerMode === 'osm') {
    return new OpenStreetMapPlacesProvider();
  }

  // Auto-select best configured real provider
  if (googleKey) {
    return new GooglePlacesNewProvider(googleKey);
  }
  if (geoapifyKey) {
    return new GeoapifyPlacesProvider(geoapifyKey);
  }

  return new OpenStreetMapPlacesProvider();
}
