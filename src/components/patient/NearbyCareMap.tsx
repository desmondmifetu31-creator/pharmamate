import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  APILoadingStatus,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  Building2,
  Clock,
  Crosshair,
  ExternalLink,
  Loader2,
  MapPin,
  Maximize2,
  Navigation,
  Phone,
  Pill,
  Search,
  Star,
} from 'lucide-react';
import {
  type CareFilter,
  type NearbyCareContext,
  type NearbyCarePlace,
} from '../../types/nearbyCare';
import {
  formatDistance,
  isQuotaError,
  lookupAreaCoordinates,
  type PlacesLibraryLike,
  requestUserPosition,
  searchNearbyCarePlaces,
} from '../../lib/nearbyCareService';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() ?? '';
const ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];
const DEFAULT_CENTER = { lat: 5.6037, lng: -0.187 }; // Accra center until user shares location or searches

interface NearbyCareMapProps {
  onContextUpdated: (context: NearbyCareContext | null) => void;
  onAskLeticiaAboutPlaces?: () => void;
  onExpandMap?: () => void;
  initialContext?: NearbyCareContext | null;
  initialFilter?: CareFilter;
  /** Render a compact interactive map card inside Talk Live or Type / Read */
  embedded?: boolean;
  /** Set true when already wrapped inside a parent <APIProvider> */
  useSharedProvider?: boolean;
}

interface CarePlaceMarkerProps {
  place: NearbyCarePlace;
  selected: boolean;
  onSelect: (id: string | null) => void;
}

function CarePlaceMarker({ place, selected, onSelect }: CarePlaceMarkerProps) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const isHospital = place.kind === 'hospital';

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: place.lat, lng: place.lng }}
        title={place.name}
        zIndex={selected ? 50 : isHospital ? 20 : 10}
        onClick={() => onSelect(place.id)}
      >
        <Pin
          background={isHospital ? '#DC2626' : '#0F766E'}
          borderColor={isHospital ? '#991B1B' : '#115E59'}
          glyphColor="#FFFFFF"
          glyphText={isHospital ? 'H' : 'P'}
          scale={selected ? 1.25 : 1.05}
        />
      </AdvancedMarker>
      {selected && marker && (
        <InfoWindow anchor={marker} maxWidth={260} onCloseClick={() => onSelect(null)}>
          <div className="space-y-1.5 p-0.5 text-[#0F172A]">
            <p className="text-xs font-bold uppercase tracking-wide text-[#0F766E]">
              {isHospital ? 'Hospital' : 'Pharmacy'}
              {place.distanceKm !== null ? ` · ${formatDistance(place.distanceKm)}` : ''}
            </p>
            <p className="text-sm font-bold leading-snug">{place.name}</p>
            {place.address && (
              <p className="text-xs text-[#475569] leading-relaxed">{place.address}</p>
            )}
            <div className="flex items-center gap-2 text-xs text-[#334155]">
              {place.isOpenNow !== null && (
                <span
                  className={
                    place.isOpenNow ? 'text-[#15803D] font-semibold' : 'text-[#B91C1C] font-semibold'
                  }
                >
                  {place.isOpenNow ? 'Open now' : 'Closed'}
                </span>
              )}
              {place.rating !== null && (
                <span className="inline-flex items-center gap-0.5">
                  <Star className="w-3 h-3 fill-[#F59E0B] text-[#F59E0B]" />
                  <span>{place.rating.toFixed(1)}</span>
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 pt-1">
              <a
                href={place.directionsUri}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0F766E] text-white text-xs font-semibold"
              >
                <Navigation className="w-3 h-3" />
                <span>Directions</span>
              </a>
              {place.phone && (
                <a
                  href={`tel:${place.phone.replace(/\s+/g, '')}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F1F5F9] text-[#0F172A] text-xs font-semibold"
                >
                  <Phone className="w-3 h-3" />
                  <span>Call</span>
                </a>
              )}
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

interface ViewportSyncProps {
  centerKey: string;
  center: { lat: number; lng: number };
  selectedPlace: NearbyCarePlace | null;
}

function ViewportSync({ centerKey, center, selectedPlace }: ViewportSyncProps) {
  const map = useMap();
  const lastCenterKeyRef = useRef<string>('');
  const lastSelectedIdRef = useRef<string>('');

  useEffect(() => {
    if (!map || lastCenterKeyRef.current === centerKey) return;
    lastCenterKeyRef.current = centerKey;
    map.panTo(center);
    map.setZoom(13);
  }, [map, centerKey, center]);

  useEffect(() => {
    if (!map || !selectedPlace || lastSelectedIdRef.current === selectedPlace.id) return;
    lastSelectedIdRef.current = selectedPlace.id;
    map.panTo({ lat: selectedPlace.lat, lng: selectedPlace.lng });
  }, [map, selectedPlace]);

  return null;
}

function NearbyCareMapInner({
  onContextUpdated,
  onAskLeticiaAboutPlaces,
  onExpandMap,
  initialContext,
  initialFilter = 'all',
  embedded = false,
}: NearbyCareMapProps) {
  const loadingStatus = useApiLoadingStatus();
  const placesLib = useMapsLibrary('places') as unknown as PlacesLibraryLike | null;

  const [center, setCenter] = useState<{ lat: number; lng: number }>(() =>
    initialContext ? { lat: initialContext.lat, lng: initialContext.lng } : DEFAULT_CENTER,
  );
  const [centerLabel, setCenterLabel] = useState<string>(
    initialContext?.centerLabel ?? 'Accra (tap My Location to center on you)',
  );
  const [hasUserLocation, setHasUserLocation] = useState<boolean>(Boolean(initialContext));
  const [filter, setFilter] = useState<CareFilter>(initialFilter);
  const [openNowOnly, setOpenNowOnly] = useState(false);

  const [places, setPlaces] = useState<NearbyCarePlace[]>(initialContext?.places ?? []);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [searching, setSearching] = useState(false);
  const [areaQuery, setAreaQuery] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);

  const onContextUpdatedRef = useRef(onContextUpdated);
  useEffect(() => {
    onContextUpdatedRef.current = onContextUpdated;
  }, [onContextUpdated]);

  const lastFetchedKeyRef = useRef<string>(
    initialContext
      ? `${initialContext.lat.toFixed(4)},${initialContext.lng.toFixed(4)}|${initialFilter}`
      : '',
  );
  const inFlightRef = useRef<{ key: string; promise: Promise<void> } | null>(null);
  const areaSearchInFlightRef = useRef(false);

  // Sync external updates when Leticia refreshes places while map is already mounted
  useEffect(() => {
    if (!initialContext) return;
    setCenter({ lat: initialContext.lat, lng: initialContext.lng });
    setCenterLabel(initialContext.centerLabel);
    setHasUserLocation(true);
    setPlaces(initialContext.places);
    lastFetchedKeyRef.current = `${initialContext.lat.toFixed(4)},${initialContext.lng.toFixed(4)}|${filter}`;
  }, [initialContext?.updatedAt]);

  useEffect(() => {
    setFilter(initialFilter);
  }, [initialFilter]);

  const centerKey = `${center.lat.toFixed(4)},${center.lng.toFixed(4)}`;
  const searchKey = `${centerKey}|${filter}`;

  useEffect(() => {
    if (!placesLib || !hasUserLocation) return;
    if (lastFetchedKeyRef.current === searchKey) return;

    let cancelled = false;

    const runSearch = async () => {
      setSearching(true);
      setErrorMsg(null);
      try {
        const ctx = await searchNearbyCarePlaces(placesLib, {
          lat: center.lat,
          lng: center.lng,
          filter,
          centerLabel,
        });
        if (!cancelled) {
          lastFetchedKeyRef.current = searchKey;
          setPlaces(ctx.places);
          setSelectedId((prev) => (prev && ctx.places.some((m) => m.id === prev) ? prev : null));
          onContextUpdatedRef.current(ctx);
        }
      } catch (err) {
        if (!cancelled) {
          lastFetchedKeyRef.current = searchKey;
          if (isQuotaError(err)) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
            setErrorMsg('Map search limit reached right now. Please try again later.');
          } else {
            console.error('Nearby search error:', err);
            setErrorMsg(
              'Could not load nearby places right now. Try searching a city or tap My Location again.',
            );
          }
        }
      } finally {
        if (!cancelled) setSearching(false);
        if (inFlightRef.current?.key === searchKey) inFlightRef.current = null;
      }
    };

    if (inFlightRef.current?.key === searchKey) return;
    inFlightRef.current = { key: searchKey, promise: runSearch() };

    return () => {
      cancelled = true;
    };
  }, [placesLib, hasUserLocation, searchKey, center.lat, center.lng, filter, centerLabel]);

  const handleUseMyLocation = useCallback(async () => {
    setErrorMsg(null);
    setInfoNotice(null);
    setLocating(true);
    const pos = await requestUserPosition();
    setLocating(false);

    if (!pos.ok) {
      if (pos.reason === 'denied') {
        setErrorMsg(
          'Location permission was blocked. Allow location in your browser settings, or type your city or neighborhood below.',
        );
      } else if (pos.reason === 'unavailable') {
        setErrorMsg(
          'Location is not available on this device. Search your neighborhood or city below.',
        );
      } else {
        setErrorMsg('Could not detect your location right now. Type your city or neighborhood below.');
      }
      return;
    }

    lastFetchedKeyRef.current = '';
    setCenter({ lat: pos.lat, lng: pos.lng });
    setCenterLabel('Your current location');
    setHasUserLocation(true);
    setInfoNotice('Showing real pharmacies and hospitals within 5 km of you.');
  }, []);

  const handleAreaSearch = async (e: FormEvent) => {
    e.preventDefault();
    const clean = areaQuery.trim();
    if (!clean || !placesLib || areaSearchInFlightRef.current) return;

    areaSearchInFlightRef.current = true;
    setSearching(true);
    setErrorMsg(null);
    setInfoNotice(null);

    try {
      const match = await lookupAreaCoordinates(placesLib, clean);
      if (!match) {
        setErrorMsg(`Could not find "${clean}". Try adding the city or country name.`);
        return;
      }
      lastFetchedKeyRef.current = '';
      setCenter({ lat: match.lat, lng: match.lng });
      setCenterLabel(match.label);
      setHasUserLocation(true);
      setInfoNotice(`Showing pharmacies and hospitals near ${match.label}.`);
    } catch (err) {
      if (isQuotaError(err)) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        setErrorMsg('Map search limit reached right now. Please try again later.');
      } else {
        console.error('Area lookup failed:', err);
        setErrorMsg('Could not look up that area right now. Please try again.');
      }
    } finally {
      areaSearchInFlightRef.current = false;
      setSearching(false);
    }
  };

  const visiblePlaces = useMemo(() => {
    return places.filter((p) => {
      if (filter !== 'all' && p.kind !== filter) return false;
      if (openNowOnly && p.isOpenNow !== true) return false;
      return true;
    });
  }, [places, filter, openNowOnly]);

  const selectedPlace = useMemo(
    () => visiblePlaces.find((p) => p.id === selectedId) ?? null,
    [visiblePlaces, selectedId],
  );

  if (loadingStatus === APILoadingStatus.FAILED || loadingStatus === APILoadingStatus.AUTH_FAILURE) {
    return (
      <div className="bg-white border-2 border-[#E2E8F0] rounded-2xl p-5 text-center space-y-2">
        <AlertTriangle className="w-7 h-7 text-[#B45309] mx-auto" />
        <h2 className="text-base font-bold text-[#0F172A]">Google Maps could not load</h2>
        <p className="text-xs sm:text-sm text-[#475569] max-w-md mx-auto">
          Please check your connection or try again in a moment. For urgent emergencies, call{' '}
          <a href="tel:112" className="font-bold underline">112</a> or{' '}
          <a href="tel:193" className="font-bold underline">193</a>.
        </p>
      </div>
    );
  }

  return (
    <section className={embedded ? 'space-y-3' : 'space-y-4'}>
      {/* Embedded compact header */}
      {embedded ? (
        <div className="flex items-center justify-between gap-2 px-1">
          <p className="text-xs sm:text-sm font-bold text-[#0F172A] truncate">
            Live Map · {centerLabel}
          </p>
          {onExpandMap && (
            <button
              type="button"
              onClick={onExpandMap}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E0F2FE] text-[#0369A1] text-xs font-semibold hover:bg-[#BAE6FD] cursor-pointer shrink-0"
            >
              <Maximize2 className="w-3 h-3" />
              <span>Full Map</span>
            </button>
          )}
        </div>
      ) : (
        /* Full Controls Card */
        <div className="bg-white border-2 border-[#E2E8F0] rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 space-y-3.5">
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={() => void handleUseMyLocation()}
              disabled={locating || searching}
              className="h-12 px-4 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer shrink-0"
            >
              {locating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Crosshair className="w-4 h-4" />
              )}
              <span>{locating ? 'Finding you...' : 'Use My Location'}</span>
            </button>

            <form onSubmit={(e) => void handleAreaSearch(e)} className="flex-1 flex items-center gap-2 min-w-0">
              <input
                type="text"
                value={areaQuery}
                onChange={(e) => setAreaQuery(e.target.value)}
                placeholder="Or search area (e.g., East Legon, Accra)"
                aria-label="Search neighborhood or city"
                className="flex-1 min-w-0 h-12 rounded-2xl border-2 border-[#CBD5E1] bg-[#F8FAFC] px-3.5 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={searching || !areaQuery.trim()}
                aria-label="Search area"
                className="h-12 w-12 inline-flex items-center justify-center rounded-2xl bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-50 text-white transition-colors cursor-pointer shrink-0"
              >
                <Search className="w-4 h-4" />
              </button>
            </form>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All Care', icon: MapPin },
                { id: 'pharmacy', label: 'Pharmacies', icon: Pill },
                { id: 'hospital', label: 'Hospitals', icon: Building2 },
              ] as { id: CareFilter; label: string; icon: typeof MapPin }[]
            ).map((item) => {
              const Icon = item.icon;
              const active = filter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFilter(item.id)}
                  className={`h-9 px-3.5 inline-flex items-center gap-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? item.id === 'hospital'
                        ? 'bg-[#DC2626] text-white'
                        : 'bg-[#0F766E] text-white'
                      : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setOpenNowOnly((prev) => !prev)}
              className={`h-9 px-3.5 inline-flex items-center gap-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                openNowOnly
                  ? 'bg-[#DCFCE7] text-[#15803D] border border-[#86EFAC]'
                  : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Open now</span>
            </button>

            {hasUserLocation && visiblePlaces.length > 0 && onAskLeticiaAboutPlaces && (
              <button
                type="button"
                onClick={onAskLeticiaAboutPlaces}
                className="ml-auto h-9 px-3.5 inline-flex items-center gap-1.5 rounded-full bg-[#F0FDFA] border border-[#5EEAD4] text-[#0F766E] hover:bg-[#CCFBF1] text-xs font-semibold transition-colors cursor-pointer"
              >
                <span>Ask Leticia about these</span>
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 text-xs text-[#64748B]">
            <span className="truncate">Center: {centerLabel}</span>
            {searching && (
              <span className="inline-flex items-center gap-1 text-[#0F766E] font-medium shrink-0">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Searching...</span>
              </span>
            )}
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-medium text-[#B91C1C]"
            >
              {errorMsg}
            </div>
          )}
          {infoNotice && !errorMsg && (
            <p className="text-xs font-medium text-[#15803D]">{infoNotice}</p>
          )}
        </div>
      )}

      {/* Interactive Google Map (explicit height required!) */}
      <div className="bg-white border-2 border-[#E2E8F0] rounded-2xl sm:rounded-3xl overflow-hidden">
        <div className={embedded ? 'relative h-[240px] sm:h-[260px] w-full' : 'relative h-[320px] sm:h-[380px] w-full'}>
          <GoogleMap
            defaultCenter={center}
            defaultZoom={hasUserLocation ? 13 : 12}
            mapId="DEMO_MAP_ID"
            internalUsageAttributionIds={ATTRIBUTION_IDS}
            gestureHandling="greedy"
            mapTypeControl={false}
            streetViewControl={false}
            fullscreenControl={false}
            className="w-full h-full"
          >
            <ViewportSync centerKey={centerKey} center={center} selectedPlace={selectedPlace} />

            {hasUserLocation && (
              <AdvancedMarker position={center} title="Search center" zIndex={5}>
                <div className="w-4 h-4 rounded-full bg-[#2563EB] border-[3px] border-white shadow-md" />
              </AdvancedMarker>
            )}

            {visiblePlaces.map((place) => (
              <CarePlaceMarker
                key={place.id}
                place={place}
                selected={selectedId === place.id}
                onSelect={setSelectedId}
              />
            ))}
          </GoogleMap>

          {!hasUserLocation && (
            <div className="absolute inset-x-3 bottom-3 bg-white/95 backdrop-blur-md border border-[#CBD5E1] rounded-2xl px-4 py-3 flex items-center justify-between gap-3 shadow-sm">
              <p className="text-xs sm:text-sm font-medium text-[#0F172A]">
                Tap <strong>Use My Location</strong> or search your neighborhood to see real nearby pharmacies and hospitals.
              </p>
              <button
                type="button"
                onClick={() => void handleUseMyLocation()}
                className="h-9 px-3 rounded-xl bg-[#0F766E] text-white text-xs font-semibold whitespace-nowrap cursor-pointer shrink-0"
              >
                Locate Me
              </button>
            </div>
          )}
        </div>

        <div className="px-3.5 py-2 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B]">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-[#0F766E]" />
              Pharmacy (P)
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626]" />
              Hospital (H)
            </span>
          </div>
          <span>Powered by Google Maps · Emergencies: 112 / 193</span>
        </div>
      </div>

      {/* Results List */}
      {hasUserLocation && !embedded && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-bold text-[#0F172A]">
              Nearby Results ({visiblePlaces.length})
            </h2>
            {visiblePlaces.length > 0 && (
              <span className="text-xs text-[#64748B]">Sorted by nearest</span>
            )}
          </div>

          {searching && visiblePlaces.length === 0 ? (
            <div className="bg-white border-2 border-[#E2E8F0] rounded-2xl p-6 text-center text-sm text-[#475569]">
              <Loader2 className="w-5 h-5 animate-spin text-[#0F766E] mx-auto mb-2" />
              Finding pharmacies and hospitals near you...
            </div>
          ) : visiblePlaces.length === 0 ? (
            <div className="bg-white border-2 border-[#E2E8F0] rounded-2xl p-6 text-center space-y-1.5">
              <p className="text-sm font-semibold text-[#0F172A]">
                {openNowOnly
                  ? 'No open places found in this filter.'
                  : 'No matching pharmacies or hospitals found within 5 km.'}
              </p>
              <p className="text-xs text-[#64748B]">
                {openNowOnly
                  ? 'Turn off "Open now" to see all nearby locations.'
                  : 'Try searching a larger nearby town or switching the filter to All Care.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5">
              {visiblePlaces.map((place) => {
                const isHospital = place.kind === 'hospital';
                const isSelected = selectedId === place.id;
                return (
                  <article
                    key={place.id}
                    onClick={() => setSelectedId(place.id)}
                    className={`bg-white border-2 rounded-2xl p-3.5 sm:p-4 transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[#0F766E] bg-[#F0FDFA]/40'
                        : 'border-[#E2E8F0] hover:border-[#94A3B8]'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            isHospital
                              ? 'bg-[#FEE2E2] text-[#B91C1C]'
                              : 'bg-[#CCFBF1] text-[#0F766E]'
                          }`}
                        >
                          {isHospital ? (
                            <Building2 className="w-3 h-3" />
                          ) : (
                            <Pill className="w-3 h-3" />
                          )}
                          {isHospital ? 'Hospital' : 'Pharmacy'}
                        </span>
                        {place.distanceKm !== null && (
                          <span className="text-xs font-semibold text-[#334155]">
                            {formatDistance(place.distanceKm)}
                          </span>
                        )}
                        {place.isOpenNow !== null && (
                          <span
                            className={`text-xs font-semibold ${
                              place.isOpenNow ? 'text-[#15803D]' : 'text-[#B91C1C]'
                            }`}
                          >
                            {place.isOpenNow ? 'Open now' : 'Closed'}
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-[#0F172A] leading-snug">
                        {place.name}
                      </h3>
                      {place.address && (
                        <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                          {place.address}
                        </p>
                      )}
                      {place.rating !== null && (
                        <p className="inline-flex items-center gap-1 text-xs text-[#475569]">
                          <Star className="w-3.5 h-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                          <span className="font-semibold text-[#0F172A]">
                            {place.rating.toFixed(1)}
                          </span>
                          {place.userRatingCount !== null && (
                            <span>({place.userRatingCount})</span>
                          )}
                        </p>
                      )}
                    </div>

                    <div
                      className="flex flex-wrap items-center gap-2 pt-3 mt-3 border-t border-[#E2E8F0]"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <a
                        href={place.directionsUri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-9 px-3.5 inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold transition-colors"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                        <span>Directions</span>
                      </a>

                      {place.phone && (
                        <a
                          href={`tel:${place.phone.replace(/\s+/g, '')}`}
                          className="h-9 px-3.5 inline-flex items-center gap-1.5 rounded-xl bg-[#DCFCE7] hover:bg-[#BBF7D0] text-[#15803D] text-xs font-semibold transition-colors"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>{place.phone}</span>
                        </a>
                      )}

                      <a
                        href={place.googleMapsUri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-9 px-3 inline-flex items-center gap-1 rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#334155] text-xs font-semibold transition-colors"
                      >
                        <span>View on Maps</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export function NearbyCareMap(props: NearbyCareMapProps) {
  if (!MAPS_API_KEY) {
    return (
      <div className="bg-white border-2 border-[#E2E8F0] rounded-2xl p-6 text-center space-y-2">
        <MapPin className="w-8 h-8 text-[#0F766E] mx-auto" />
        <h2 className="text-lg font-bold text-[#0F172A]">Google Maps key not configured yet</h2>
        <p className="text-sm text-[#475569] max-w-md mx-auto">
          Add{' '}
          <code className="font-mono text-xs bg-[#F1F5F9] px-1.5 py-0.5 rounded">
            VITE_GOOGLE_MAPS_API_KEY
          </code>{' '}
          in Settings &rarr; Secrets to view nearby pharmacies and hospitals on the map.
        </p>
      </div>
    );
  }

  if (props.useSharedProvider) {
    return <NearbyCareMapInner {...props} />;
  }

  return (
    <APIProvider apiKey={MAPS_API_KEY} libraries={['places', 'marker']} language="en">
      <NearbyCareMapInner {...props} />
    </APIProvider>
  );
}
