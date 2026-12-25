import { type CareFilter, type NearbyCareContext, type NearbyCarePlace } from '../types/nearbyCare';

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatDistance(km: number | null): string {
  if (km === null || Number.isNaN(km)) return '';
  if (km < 1) return `${Math.max(50, Math.round(km * 1000))} m away`;
  return `${km.toFixed(1)} km away`;
}

export function buildDirectionsUrl(lat: number, lng: number, _name?: string): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${lat},${lng}`)}`;
}

function getPositionOnce(options: PositionOptions): Promise<
  | { ok: true; lat: number; lng: number }
  | { ok: false; code: number }
> {
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          ok: true,
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
      },
      (err) => {
        resolve({ ok: false, code: err.code });
      },
      options,
    );
  });
}

export async function requestUserPosition(): Promise<
  | { ok: true; lat: number; lng: number }
  | { ok: false; reason: 'unsupported' | 'denied' | 'unavailable' }
> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return { ok: false, reason: 'unsupported' };
  }

  // First try fast network/cell location (works reliably indoors & on mobile data)
  const fast = await getPositionOnce({
    enableHighAccuracy: false,
    timeout: 8000,
    maximumAge: 180000,
  });
  if (fast.ok) return fast;

  // If permission was explicitly blocked, don't retry
  if (fast.code === 1) {
    return { ok: false, reason: 'denied' };
  }

  // Retry once with high accuracy in case device requires GPS lock
  const retry = await getPositionOnce({
    enableHighAccuracy: true,
    timeout: 12000,
    maximumAge: 60000,
  });
  if (retry.ok) return retry;
  return {
    ok: false,
    reason: retry.code === 1 ? 'denied' : 'unavailable',
  };
}

export async function lookupApproximateIpLocation(): Promise<{
  lat: number;
  lng: number;
  label: string;
} | null> {
  try {
    const response = await fetch('/api/nearby/ip-locate');
    if (!response.ok) return null;
    const data = (await response.json()) as {
      result?: { lat: number; lng: number; label: string } | null;
    };
    return data.result ?? null;
  } catch {
    return null;
  }
}

export async function lookupAreaCoordinates(
  query: string,
): Promise<{ lat: number; lng: number; label: string } | null> {
  const clean = query.trim();
  if (!clean) return null;

  const response = await fetch(`/api/nearby/geocode?q=${encodeURIComponent(clean)}`);
  if (!response.ok) {
    let msg = 'Could not look up that location right now.';
    try {
      const json = (await response.json()) as { error?: string };
      if (json.error) msg = json.error;
    } catch {
      // Keep fallback message
    }
    throw new Error(msg);
  }
  const data = (await response.json()) as {
    result?: { lat: number; lng: number; label: string } | null;
  };
  return data.result ?? null;
}

export async function searchNearbyCarePlaces(params: {
  lat: number;
  lng: number;
  filter: CareFilter;
  centerLabel: string;
  radiusMeters?: number;
}): Promise<NearbyCareContext> {
  const radius = params.radiusMeters ?? 6000;
  const qs = new URLSearchParams({
    lat: String(params.lat),
    lng: String(params.lng),
    filter: params.filter,
    radius: String(radius),
  });
  const response = await fetch(`/api/nearby/places?${qs.toString()}`);
  if (!response.ok) {
    let msg = 'Could not load nearby pharmacies and hospitals right now.';
    try {
      const json = (await response.json()) as { error?: string };
      if (json.error) msg = json.error;
    } catch {
      // Keep fallback message
    }
    throw new Error(msg);
  }

  const data = (await response.json()) as { places?: NearbyCarePlace[] };
  const places = Array.isArray(data.places) ? data.places : [];

  return {
    centerLabel: params.centerLabel,
    lat: params.lat,
    lng: params.lng,
    places,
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
  }));
}
