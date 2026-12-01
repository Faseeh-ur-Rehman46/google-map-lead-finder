import { PlaceSearchParams, PlaceSearchResponse, PlaceResult } from '@leadfinder/shared';

export interface IPlacesProvider {
  name: string;
  isMock: boolean;
  searchByText(params: PlaceSearchParams): Promise<PlaceSearchResponse>;
  searchNearby(params: PlaceSearchParams): Promise<PlaceSearchResponse>;
  getPlaceDetails(placeId: string): Promise<PlaceResult | null>;
}
