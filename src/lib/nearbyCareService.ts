import {
  type CareFilter,
  type CarePlaceKind,
  type NearbyCareContext,
  type NearbyCarePlace,
} from '../types/nearbyCare';

export const DEFAULT_CARE_RADIUS_METERS = 5000;

export interface RawLatLng {
  lat: number | (() => number);
  lng: number | (() => number);
}

export interface RawPlaceResult {
  id?: string;
  displayName?: string | null;
  location?: RawLatLng | null;
  formattedAddress?: string | null;
  primaryType?: string | null;
  types?: string[] | null;
  rating?: number | null;
  userRatingCount?: number | null;
  nationalPhoneNumber?: string | null;
  googleMapsURI?: string | null;
  isOpen?: () => boolean | undefined | Promise<boolean | undefined>;
}

export interface PlacesLibraryLike {
  Place: {
    searchNearby: (request: Record<string, unknown>) => Promise<{ places?: unknown[] }>;
    searchByText: (request: Record<string, unknown>) => Promise<{ places?: unknown[] }>;
  };
  SearchNearbyRankPreference: {
    DISTANCE: unknown;
  };
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const r = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatDistance(km: number | null): string {
  if (km === null || !Number.isFinite(km)) return '';
  if (km < 1) return `${Math.max(50, Math.round(km * 1000))} m away`;
  return `${km.toFixed(1)} km away`;
}

export function buildDirectionsUrl(lat: number, lng: number, placeId: string): string {
  const params = new URLSearchParams({
    api: '1',
    destination: `${lat},${lng}`,
    destination_place_id: placeId,
  });
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const lower = msg.toLowerCase();
  return (
    lower.includes('resource_exhausted') ||
    lower.includes('over_query_limit') ||
    lower.includes('quota') ||
    lower.includes('429')
  );
}

export function classifyPlaceKind(place: RawPlaceResult): CarePlaceKind {
  const primary = (place.primaryType ?? '').toLowerCase();
  const types = (place.types ?? []).map((t) => t.toLowerCase());
  if (primary === 'hospital' || types.includes('hospital')) {
    return 'hospital';
  }
  return 'pharmacy';
}

export function toLatLngLiteral(loc: RawLatLng | null | undefined): { lat: number; lng: number } | null {
  if (!loc) return null;
  const latVal = typeof loc.lat === 'function' ? loc.lat() : loc.lat;
  const lngVal = typeof loc.lng === 'function' ? loc.lng() : loc.lng;
  if (
    typeof latVal === 'number' &&
    typeof lngVal === 'number' &&
    Number.isFinite(latVal) &&
    Number.isFinite(lngVal)
  ) {
    return { lat: latVal, lng: lngVal };
  }
  return null;
}

export type GeolocationResult =
  | { ok: true; lat: number; lng: number }
  | { ok: false; reason: 'denied' | 'unavailable' | 'timeout' | 'error' };

export function requestUserPosition(timeoutMs = 12000): Promise<GeolocationResult> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve({ ok: false, reason: 'unavailable' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({ ok: true, lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          resolve({ ok: false, reason: 'denied' });
        } else if (err.code === err.TIMEOUT) {
          resolve({ ok: false, reason: 'timeout' });
        } else {
          resolve({ ok: false, reason: 'error' });
        }
      },
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60000 },
    );
  });
}

export async function lookupAreaCoordinates(
  placesLib: PlacesLibraryLike,
  query: string,
): Promise<{ lat: number; lng: number; label: string } | null> {
  const clean = query.trim();
  if (!clean) return null;
  const result = await placesLib.Place.searchByText({
    textQuery: clean,
    fields: ['id', 'displayName', 'location', 'formattedAddress'],
    maxResultCount: 1,
  });
  const match = (result?.places?.[0] ?? null) as unknown as RawPlaceResult | null;
  const coords = toLatLngLiteral(match?.location);
  if (!match || !coords) return null;
  return {
    lat: coords.lat,
    lng: coords.lng,
    label: match.displayName || match.formattedAddress || clean,
  };
}

export async function searchNearbyCarePlaces(
  placesLib: PlacesLibraryLike,
  params: {
    lat: number;
    lng: number;
    filter: CareFilter;
    centerLabel: string;
    radiusMeters?: number;
  },
): Promise<NearbyCareContext> {
  const { Place, SearchNearbyRankPreference } = placesLib;
  const includedTypes =
    params.filter === 'pharmacy'
      ? ['pharmacy']
      : params.filter === 'hospital'
        ? ['hospital']
        : ['pharmacy', 'hospital'];

  const response = await Place.searchNearby({
    fields: [
      'id',
      'displayName',
      'location',
      'formattedAddress',
      'primaryType',
      'types',
      'rating',
      'userRatingCount',
      'regularOpeningHours',
      'utcOffsetMinutes',
      'nationalPhoneNumber',
      'googleMapsURI',
    ],
    locationRestriction: {
      center: { lat: params.lat, lng: params.lng },
      radius: params.radiusMeters ?? DEFAULT_CARE_RADIUS_METERS,
    },
    includedTypes,
    maxResultCount: 16,
    rankPreference: SearchNearbyRankPreference.DISTANCE,
  });

  const rawPlaces = (response?.places ?? []) as unknown as RawPlaceResult[];
  const mapped: NearbyCarePlace[] = [];

  for (const p of rawPlaces) {
    const coords = toLatLngLiteral(p.location);
    if (!coords || !p.id || !p.displayName) continue;

    let isOpenNow: boolean | null = null;
    try {
      if (typeof p.isOpen === 'function') {
        const openResult = await Promise.resolve(p.isOpen());
        isOpenNow = typeof openResult === 'boolean' ? openResult : null;
      }
    } catch {
      isOpenNow = null;
    }

    mapped.push({
      id: p.id,
      name: p.displayName,
      kind: classifyPlaceKind(p),
      address: p.formattedAddress ?? '',
      lat: coords.lat,
      lng: coords.lng,
      distanceKm: haversineKm(params.lat, params.lng, coords.lat, coords.lng),
      rating: typeof p.rating === 'number' ? p.rating : null,
      userRatingCount: typeof p.userRatingCount === 'number' ? p.userRatingCount : null,
      isOpenNow,
      phone: p.nationalPhoneNumber ?? '',
      googleMapsUri: p.googleMapsURI ?? buildDirectionsUrl(coords.lat, coords.lng, p.id),
      directionsUri: buildDirectionsUrl(coords.lat, coords.lng, p.id),
    });
  }

  mapped.sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));

  return {
    centerLabel: params.centerLabel,
    lat: params.lat,
    lng: params.lng,
    places: mapped,
    updatedAt: Date.now(),
  };
}

export function serializeNearbyPlacesForAI(places: NearbyCarePlace[]) {
  return places.slice(0, 12).map((p) => ({
    name: p.name,
    kind: p.kind,
    address: p.address,
    distanceKm: p.distanceKm,
    isOpenNow: p.isOpenNow,
    phone: p.phone,
    directionsUri: p.directionsUri,
  }));
}
