import { IPlacesProvider } from './places.interface.js';
import { PlaceSearchParams, PlaceSearchResponse, PlaceResult } from '@leadfinder/shared';

export class MockPlacesProvider implements IPlacesProvider {
  public readonly name = 'MockPlacesProvider';
  public readonly isMock = true;

  private mockDatabase: PlaceResult[] = [
    {
      placeId: 'ChIJ_mock_dallas_bistro_01',
      name: 'North Texas Smokehouse & BBQ',
      formattedAddress: '4210 Elm St, Dallas, TX 75226, USA',
      city: 'Dallas',
      state: 'TX',
      country: 'USA',
      latitude: 32.7845,
      longitude: -96.7821,
      rating: 4.6,
      reviewsCount: 184,
      googleWebsite: undefined, // Missing website - prime opportunity (+35 pts)!
      nationalPhoneNumber: '(214) 555-0192',
      types: ['restaurant', 'food', 'point_of_interest'],
      businessStatus: 'OPERATIONAL',
    },
    {
      placeId: 'ChIJ_mock_dallas_dental_02',
      name: 'Oak Lawn Smiles Dental Practice',
      formattedAddress: '3500 Oak Lawn Ave, Dallas, TX 75219, USA',
      city: 'Dallas',
      state: 'TX',
      country: 'USA',
      latitude: 32.8091,
      longitude: -96.8099,
      rating: 4.8,
      reviewsCount: 92,
      googleWebsite: 'http://oaklawnsmiles.freehosting.site', // Basic builder (+15 pts)
      nationalPhoneNumber: '(214) 555-0348',
      types: ['dentist', 'health', 'point_of_interest'],
      businessStatus: 'OPERATIONAL',
    },
    {
      placeId: 'ChIJ_mock_dallas_auto_03',
      name: 'Lone Star Elite Car Dealership',
      formattedAddress: '11200 LBJ Freeway, Dallas, TX 75238, USA',
      city: 'Dallas',
      state: 'TX',
      country: 'USA',
      latitude: 32.8981,
      longitude: -96.6912,
      rating: 4.3,
      reviewsCount: 110,
      googleWebsite: undefined, // Missing website (+35 pts)!
      nationalPhoneNumber: '(972) 555-0811',
      types: ['car_dealer', 'store', 'point_of_interest'],
      businessStatus: 'OPERATIONAL',
    },
    {
      placeId: 'ChIJ_mock_dallas_roofing_04',
      name: 'Pinnacle Roofing & Restoration',
      formattedAddress: '8330 Lyndon B Johnson Fwy, Dallas, TX 75243, USA',
      city: 'Dallas',
      state: 'TX',
      country: 'USA',
      latitude: 32.9234,
      longitude: -96.7589,
      rating: 4.9,
      reviewsCount: 145,
      googleWebsite: 'http://pinnacleroofingtx.com',
      nationalPhoneNumber: '(214) 555-0994',
      types: ['roofing_contractor', 'general_contractor'],
      businessStatus: 'OPERATIONAL',
    },
    {
      placeId: 'ChIJ_mock_dallas_gym_05',
      name: 'Iron Forge Fitness Gym',
      formattedAddress: '2600 Swiss Ave, Dallas, TX 75204, USA',
      city: 'Dallas',
      state: 'TX',
      country: 'USA',
      latitude: 32.7912,
      longitude: -96.7788,
      rating: 4.7,
      reviewsCount: 78,
      googleWebsite: undefined, // Missing website!
      nationalPhoneNumber: '(214) 555-0722',
      types: ['gym', 'health', 'fitness'],
      businessStatus: 'OPERATIONAL',
    },
    {
      placeId: 'ChIJ_mock_dallas_hotel_06',
      name: 'Boutique Magnolia Inn',
      formattedAddress: '1401 Commerce St, Dallas, TX 75201, USA',
      city: 'Dallas',
      state: 'TX',
      country: 'USA',
      latitude: 32.7801,
      longitude: -96.7999,
      rating: 4.1,
      reviewsCount: 64,
      googleWebsite: 'http://magnoliainndallas.com',
      nationalPhoneNumber: '(214) 555-0455',
      types: ['lodging', 'hotel'],
      businessStatus: 'OPERATIONAL',
    },
  ];

  async searchByText(params: PlaceSearchParams): Promise<PlaceSearchResponse> {
    const category = (params.category || '').toLowerCase();
    const minRating = params.minRating || 0;
    const minReviews = params.minReviews || 0;

    let filtered = this.mockDatabase.filter((p) => {
      const matchRating = (p.rating || 0) >= minRating;
      const matchReviews = (p.reviewsCount || 0) >= minReviews;
      return matchRating && matchReviews;
    });

    if (category) {
      const categoryMatch = filtered.filter((p) =>
        p.name.toLowerCase().includes(category) ||
        p.types?.some((t) => t.toLowerCase().includes(category))
      );
      if (categoryMatch.length > 0) {
        filtered = categoryMatch;
      }
    }

    return {
      places: filtered,
      totalFound: filtered.length,
      provider: this.name,
      mode: 'mock',
    };
  }

  async searchNearby(params: PlaceSearchParams): Promise<PlaceSearchResponse> {
    return this.searchByText(params);
  }

  async getPlaceDetails(placeId: string): Promise<PlaceResult | null> {
    const found = this.mockDatabase.find((p) => p.placeId === placeId);
    return found || null;
  }
}
