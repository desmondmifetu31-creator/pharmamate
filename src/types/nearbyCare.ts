export type CarePlaceKind = 'pharmacy' | 'hospital';

export type CareFilter = 'all' | 'pharmacy' | 'hospital';

export interface NearbyCarePlace {
  id: string;
  name: string;
  kind: CarePlaceKind;
  address: string;
  lat: number;
  lng: number;
  distanceKm: number | null;
  rating: number | null;
  userRatingCount: number | null;
  isOpenNow: boolean | null;
  openingHours?: string;
  phone: string;
  googleMapsUri: string;
  directionsUri: string;
}

export interface NearbyCareContext {
  centerLabel: string;
  lat: number;
  lng: number;
  places: NearbyCarePlace[];
  updatedAt: number;
}
