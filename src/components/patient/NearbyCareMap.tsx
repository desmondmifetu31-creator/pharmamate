import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Clock,
  Cross,
  ExternalLink,
  Loader2,
  LocateFixed,
  MapPin,
  Maximize2,
  Navigation,
  Phone,
  Pill,
  Search,
} from 'lucide-react';
import {
  type CareFilter,
  type NearbyCareContext,
  type NearbyCarePlace,
} from '../../types/nearbyCare';
import {
  formatDistance,
  lookupApproximateIpLocation,
  lookupAreaCoordinates,
  requestUserPosition,
  searchNearbyCarePlaces,
} from '../../lib/nearbyCareService';

interface NearbyCareMapProps {
  initialContext: NearbyCareContext | null;
  initialFilter?: CareFilter;
  embedded?: boolean;
  onContextUpdated: (context: NearbyCareContext) => void;
  onAskLeticiaAboutPlaces?: () => void;
  onExpandMap?: () => void;
}

const DEFAULT_CENTER = { lat: 5.6037, lng: -0.187 }; // Accra, Ghana default until user locates

function createUserPinIcon(): L.DivIcon {
  return L.divIcon({
    className: 'pharmamate-user-pin',
    html: `<div style="width:18px;height:18px;border-radius:9999px;background:#2563EB;border:3px solid #FFFFFF;box-shadow:0 0 0 6px rgba(37,99,235,0.22);"></div>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });
}

function createCarePinIcon(place: NearbyCarePlace, selected: boolean): L.DivIcon {
  const isPharmacy = place.kind === 'pharmacy';
  const bg = selected ? '#0F172A' : isPharmacy ? '#0F766E' : '#B91C1C';
  const size = selected ? 34 : 28;
  const glyph = isPharmacy
    ? `<svg width="${selected ? 17 : 14}" height="${selected ? 17 : 14}" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/></svg>`
    : `<svg width="${selected ? 17 : 14}" height="${selected ? 17 : 14}" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"/><path d="M5 12h14"/></svg>`;

  return L.divIcon({
    className: 'pharmamate-care-pin',
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${bg};border:2.5px solid #FFFFFF;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 12px rgba(15,23,42,0.28);transform:${selected ? 'scale(1.08)' : 'scale(1)'};transition:transform 150ms ease;">${glyph}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function NearbyCareMap({
  initialContext,
  initialFilter = 'all',
  embedded = false,
  onContextUpdated,
  onAskLeticiaAboutPlaces,
  onExpandMap,
}: NearbyCareMapProps) {
  const [filter, setFilter] = useState<CareFilter>(initialFilter);
  const [searchQuery, setSearchQuery] = useState('');
  const [center, setCenter] = useState<{ lat: number; lng: number }>(
    initialContext ? { lat: initialContext.lat, lng: initialContext.lng } : DEFAULT_CENTER,
  );
  const [centerLabel, setCenterLabel] = useState<string>(
    initialContext?.centerLabel ?? 'Accra, Ghana',
  );
  const [places, setPlaces] = useState<NearbyCarePlace[]>(initialContext?.places ?? []);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(
    initialContext?.places?.[0]?.id ?? null,
  );
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(Boolean(initialContext));

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const autoLocatedRef = useRef(false);
  const lastExternalUpdatedAtRef = useRef<number>(initialContext?.updatedAt ?? 0);

  // Sync external updates triggered by Leticia
  useEffect(() => {
    if (!initialContext || initialContext.updatedAt === lastExternalUpdatedAtRef.current) return;
    lastExternalUpdatedAtRef.current = initialContext.updatedAt;
    setCenter({ lat: initialContext.lat, lng: initialContext.lng });
    setCenterLabel(initialContext.centerLabel);
    setPlaces(initialContext.places);
    setSelectedPlaceId(initialContext.places[0]?.id ?? null);
    setHasSearched(true);
    setError(null);
  }, [initialContext]);

  useEffect(() => {
    setFilter(initialFilter);
  }, [initialFilter]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [center.lat, center.lng],
      zoom: 13,
      zoomControl: true,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    markersLayerRef.current = layerGroup;

    // Ensure tiles fill container cleanly inside tabs & animated layouts
    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 180);

    const handleResize = () => map.invalidateSize();
    window.addEventListener('resize', handleResize);

    return () => {
      window.clearTimeout(resizeTimer);
      window.removeEventListener('resize', handleResize);
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const visiblePlaces = useMemo(() => {
    if (filter === 'all') return places;
    return places.filter((p) => p.kind === filter);
  }, [places, filter]);

  const selectedPlace = useMemo(
    () => visiblePlaces.find((p) => p.id === selectedPlaceId) ?? null,
    [visiblePlaces, selectedPlaceId],
  );

  // Sync markers and fit bounds whenever center / places / selection changes
  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const bounds = L.latLngBounds([[center.lat, center.lng]]);

    const userMarker = L.marker([center.lat, center.lng], {
      icon: createUserPinIcon(),
      zIndexOffset: 500,
    }).bindPopup(`<strong>${escapeHtml(centerLabel)}</strong>`);
    userMarker.addTo(layer);

    for (const place of visiblePlaces) {
      const isSelected = place.id === selectedPlaceId;
      const distLabel = formatDistance(place.distanceKm);
      const kindLabel = place.kind === 'pharmacy' ? 'Pharmacy' : 'Hospital / Clinic';
      const popupHtml = `
        <div style="min-width:170px;font-family:system-ui,sans-serif;">
          <div style="font-size:11px;font-weight:700;color:${place.kind === 'pharmacy' ? '#0F766E' : '#B91C1C'};text-transform:uppercase;">${kindLabel}</div>
          <div style="font-size:13px;font-weight:700;color:#0F172A;margin-top:2px;">${escapeHtml(place.name)}</div>
          ${distLabel ? `<div style="font-size:12px;color:#475569;margin-top:2px;">${escapeHtml(distLabel)}</div>` : ''}
          ${place.openingHours ? `<div style="font-size:11px;color:#0F766E;margin-top:2px;">Hours: ${escapeHtml(place.openingHours)}</div>` : ''}
          <a href="${escapeHtml(place.directionsUri)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin-top:6px;font-size:12px;font-weight:700;color:#0369A1;text-decoration:underline;">Get Directions</a>
        </div>
      `;

      const marker = L.marker([place.lat, place.lng], {
        icon: createCarePinIcon(place, isSelected),
        zIndexOffset: isSelected ? 1000 : 100,
      })
        .bindPopup(popupHtml)
        .on('click', () => {
          setSelectedPlaceId(place.id);
        });
      marker.addTo(layer);
      bounds.extend([place.lat, place.lng]);
    }

    map.invalidateSize();
    if (visiblePlaces.length > 0) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
    } else {
      map.setView([center.lat, center.lng], 13);
    }
  }, [center, centerLabel, visiblePlaces, selectedPlaceId]);

  const handleSelectPlace = useCallback((place: NearbyCarePlace) => {
    setSelectedPlaceId(place.id);
    if (mapRef.current) {
      mapRef.current.flyTo([place.lat, place.lng], 16, { duration: 0.5 });
    }
  }, []);

  const runNearbySearch = useCallback(
    async (
      targetLat: number,
      targetLng: number,
      nextFilter: CareFilter,
      label: string,
    ) => {
      setLoading(true);
      setError(null);
      try {
        const ctx = await searchNearbyCarePlaces({
          lat: targetLat,
          lng: targetLng,
          filter: nextFilter,
          centerLabel: label,
        });
        lastExternalUpdatedAtRef.current = ctx.updatedAt;
        setCenter({ lat: targetLat, lng: targetLng });
        setCenterLabel(label);
        setPlaces(ctx.places);
        setSelectedPlaceId(ctx.places[0]?.id ?? null);
        setHasSearched(true);
        onContextUpdated(ctx);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Could not load nearby locations right now. Please try again.',
        );
      } finally {
        setLoading(false);
      }
    },
    [onContextUpdated],
  );

  const handleUseMyLocation = useCallback(async () => {
    setLocating(true);
    setError(null);
    const pos = await requestUserPosition();
    setLocating(false);
    if (pos.ok) {
      await runNearbySearch(pos.lat, pos.lng, filter, 'Your current location');
      return;
    }

    const approx = await lookupApproximateIpLocation();
    if (approx) {
      setError(
        pos.reason === 'denied'
          ? `Exact GPS is blocked in this browser, so showing your approximate area (${approx.label.replace(/^Approx\. area:\s*/i, '')}). Allow Location in browser settings or search your neighborhood below.`
          : `GPS did not respond yet, so showing your approximate area (${approx.label.replace(/^Approx\. area:\s*/i, '')}). You can also type your exact neighborhood below.`,
      );
      await runNearbySearch(approx.lat, approx.lng, filter, approx.label);
      return;
    }

    if (pos.reason === 'denied') {
      setError(
        'Location permission was blocked. Please allow location in your browser settings, or search by neighborhood/city below.',
      );
    } else {
      setError(
        'Could not detect your location right now. Please type a neighborhood or city (e.g., East Legon, Accra).',
      );
    }
  }, [filter, runNearbySearch]);

  useEffect(() => {
    if (embedded || initialContext || autoLocatedRef.current) return;
    autoLocatedRef.current = true;
    void runNearbySearch(DEFAULT_CENTER.lat, DEFAULT_CENTER.lng, filter, 'Accra, Ghana');
  }, [embedded, initialContext, filter, runNearbySearch]);

  const handleAreaSearch = async (e: FormEvent) => {
    e.preventDefault();
    const clean = searchQuery.trim();
    if (!clean) return;
    setLoading(true);
    setError(null);
    try {
      const found = await lookupAreaCoordinates(clean);
      if (!found) {
        setLoading(false);
        setError(`Could not find "${clean}". Try adding a city or region (e.g., "East Legon, Accra").`);
        return;
      }
      await runNearbySearch(found.lat, found.lng, filter, found.label);
    } catch (err) {
      setLoading(false);
      setError(
        err instanceof Error
          ? err.message
          : 'Could not look up that area right now. Please try again.',
      );
    }
  };

  const handleFilterClick = (nextFilter: CareFilter) => {
    setFilter(nextFilter);
    if (hasSearched) {
      void runNearbySearch(center.lat, center.lng, nextFilter, centerLabel);
    }
  };

  return (
    <section
      className={`bg-white border-2 border-[#E2E8F0] rounded-2xl sm:rounded-3xl overflow-hidden ${
        embedded ? 'space-y-3 p-3 sm:p-4' : 'space-y-4 p-3.5 sm:p-5'
      }`}
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-display text-base sm:text-lg font-bold text-[#0F172A] flex items-center gap-2 truncate">
            <MapPin className="w-4 h-4 sm:w-5 sm:h-5 text-[#0F766E] shrink-0" />
            <span className="truncate">
              {embedded ? `Live Map · ${centerLabel}` : 'Nearby Pharmacies & Hospitals'}
            </span>
          </h2>
          {!embedded && (
            <p className="text-xs sm:text-sm text-[#475569] truncate">
              Showing real care locations near <span className="font-semibold">{centerLabel}</span>
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleUseMyLocation()}
            disabled={loading || locating}
            className="h-9 sm:h-10 px-3 inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
          >
            {locating ? (
              <Loader2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin" />
            ) : (
              <LocateFixed className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            )}
            <span>Use My Location</span>
          </button>

          {embedded && onExpandMap && (
            <button
              type="button"
              onClick={onExpandMap}
              className="h-9 px-2.5 inline-flex items-center gap-1 rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#0F172A] text-xs font-semibold cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Full Map</span>
            </button>
          )}
        </div>
      </div>

      {/* Area Search & Filter Controls */}
      {!embedded && (
        <div className="space-y-2.5">
          <form onSubmit={(e) => void handleAreaSearch(e)} className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search area or city (e.g., East Legon, Kumasi)..."
                aria-label="Search neighborhood or city"
                className="w-full h-11 pl-9 pr-3 rounded-xl border-2 border-[#CBD5E1] bg-white text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading || !searchQuery.trim()}
              className="h-11 px-4 rounded-xl bg-[#0369A1] hover:bg-[#075985] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer shrink-0"
            >
              Search
            </button>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'All Care' },
                  { id: 'pharmacy', label: 'Pharmacies' },
                  { id: 'hospital', label: 'Hospitals' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleFilterClick(item.id)}
                  className={`h-9 px-3 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                    filter === item.id
                      ? item.id === 'hospital'
                        ? 'bg-[#B91C1C] text-white'
                        : 'bg-[#0F766E] text-white'
                      : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {onAskLeticiaAboutPlaces && visiblePlaces.length > 0 && (
              <button
                type="button"
                onClick={onAskLeticiaAboutPlaces}
                className="h-9 px-3 rounded-full bg-[#DCFCE7] hover:bg-[#BBF7D0] text-[#15803D] text-xs font-bold cursor-pointer"
              >
                Ask Leticia about these
              </button>
            )}
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[#B91C1C]"
        >
          {error}
        </div>
      )}

      {/* Interactive Free OpenStreetMap (Leaflet) Canvas */}
      <div className="relative isolate z-0 rounded-2xl overflow-hidden border-2 border-[#E2E8F0] bg-[#F1F5F9]">
        <div
          ref={mapContainerRef}
          className={`w-full ${embedded ? 'h-[240px]' : 'h-[320px] sm:h-[380px]'}`}
          aria-label="Interactive map of nearby pharmacies and hospitals"
        />
        {loading && (
          <div className="absolute inset-0 bg-white/70 backdrop-blur-[1px] flex items-center justify-center gap-2 text-sm font-semibold text-[#0F766E] z-[1000]">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span>Finding nearby care...</span>
          </div>
        )}
      </div>

      {/* Selected Place Quick Card (when embedded) or Scrollable List */}
      {embedded && selectedPlace ? (
        <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3 space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#0F172A] truncate">{selectedPlace.name}</p>
              <p className="text-xs text-[#475569]">
                {selectedPlace.kind === 'pharmacy' ? 'Pharmacy' : 'Hospital / Clinic'}
                {selectedPlace.distanceKm !== null
                  ? ` · ${formatDistance(selectedPlace.distanceKm)}`
                  : ''}
              </p>
            </div>
            <a
              href={selectedPlace.directionsUri}
              target="_blank"
              rel="noopener noreferrer"
              className="h-8 px-2.5 inline-flex items-center gap-1 rounded-lg bg-[#0369A1] text-white text-xs font-semibold shrink-0"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>Directions</span>
            </a>
          </div>
          {selectedPlace.address && (
            <p className="text-xs text-[#475569] truncate">{selectedPlace.address}</p>
          )}
          <div className="flex flex-wrap items-center gap-3 pt-0.5 text-xs">
            {selectedPlace.phone && (
              <a
                href={`tel:${selectedPlace.phone.replace(/\s+/g, '')}`}
                className="inline-flex items-center gap-1 font-semibold text-[#0F766E] hover:underline"
              >
                <Phone className="w-3 h-3" />
                <span>{selectedPlace.phone}</span>
              </a>
            )}
            {selectedPlace.openingHours && (
              <span className="inline-flex items-center gap-1 text-[#475569]">
                <Clock className="w-3 h-3" />
                <span>{selectedPlace.openingHours}</span>
              </span>
            )}
          </div>
        </div>
      ) : null}

      {!embedded && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs text-[#64748B]">
            <span className="font-semibold">
              {visiblePlaces.length} {visiblePlaces.length === 1 ? 'location' : 'locations'} found
            </span>
            <span>Free OpenStreetMap · Emergencies: 112 / 193</span>
          </div>

          {visiblePlaces.length === 0 && !loading ? (
            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-5 text-center text-sm text-[#475569]">
              No matching pharmacies or hospitals were listed within 6 km of {centerLabel} on
              OpenStreetMap yet. Try searching a nearby town or broader area.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[360px] overflow-y-auto pr-0.5">
              {visiblePlaces.map((place) => {
                const isSelected = place.id === selectedPlaceId;
                const isPharmacy = place.kind === 'pharmacy';
                return (
                  <div
                    key={place.id}
                    onClick={() => handleSelectPlace(place)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleSelectPlace(place);
                      }
                    }}
                    className={`text-left rounded-2xl p-3.5 border-2 transition-colors cursor-pointer space-y-2 ${
                      isSelected
                        ? 'bg-[#F0FDFA] border-[#0F766E]'
                        : 'bg-white border-[#E2E8F0] hover:border-[#CBD5E1]'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <span
                        className={`w-8 h-8 rounded-xl inline-flex items-center justify-center shrink-0 ${
                          isPharmacy
                            ? 'bg-[#DCFCE7] text-[#15803D]'
                            : 'bg-[#FEE2E2] text-[#B91C1C]'
                        }`}
                      >
                        {isPharmacy ? (
                          <Pill className="w-4 h-4" />
                        ) : (
                          <Cross className="w-4 h-4" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-[#0F172A] leading-snug">
                          {place.name}
                        </p>
                        <p className="text-xs text-[#475569]">
                          {isPharmacy ? 'Pharmacy' : 'Hospital / Clinic'}
                          {place.distanceKm !== null
                            ? ` · ${formatDistance(place.distanceKm)}`
                            : ''}
                          {place.isOpenNow === true ? ' · Open 24/7' : ''}
                        </p>
                      </div>
                    </div>

                    {place.address && (
                      <p className="text-xs text-[#475569] line-clamp-2">{place.address}</p>
                    )}

                    {place.openingHours && (
                      <p className="text-xs text-[#0F766E] flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{place.openingHours}</span>
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <a
                        href={place.directionsUri}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="h-8 px-2.5 inline-flex items-center gap-1 rounded-lg bg-[#0369A1] hover:bg-[#075985] text-white text-xs font-semibold"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                        <span>Directions</span>
                      </a>

                      {place.phone && (
                        <a
                          href={`tel:${place.phone.replace(/\s+/g, '')}`}
                          onClick={(e) => e.stopPropagation()}
                          className="h-8 px-2.5 inline-flex items-center gap-1 rounded-lg bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#0F172A] text-xs font-semibold"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>Call</span>
                        </a>
                      )}

                      <a
                        href={place.googleMapsUri}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="h-8 px-2 inline-flex items-center gap-1 rounded-lg text-[#475569] hover:text-[#0F172A] text-xs font-medium"
                      >
                        <span>OSM</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
