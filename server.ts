import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Modality, Type, type LiveServerMessage } from '@google/genai';
import { WebSocketServer, type WebSocket } from 'ws';
import * as webpush from 'web-push';
import {
  KhayaApiError,
  LOCAL_LANGUAGES,
  isKhayaConfigured,
  isLocalLanguageCode,
  khayaSynthesize,
  khayaTranscribe,
} from './server/khaya.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

interface MedicationContext {
  name: string;
  dosage: string;
  frequency: string;
  withFood: string;
  instructions: string;
}

interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

interface NearbyPlaceContext {
  name: string;
  kind: 'pharmacy' | 'hospital';
  address: string;
  distanceKm: number | null;
  isOpenNow: boolean | null;
  phone: string;
  directionsUri: string;
}

function sanitizeText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function sanitizeMedications(raw: unknown): MedicationContext[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 15).map((item) => {
    const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    return {
      name: sanitizeText(obj.name, 100),
      dosage: sanitizeText(obj.dosage, 60),
      frequency: sanitizeText(obj.frequency, 60),
      withFood: sanitizeText(obj.withFood, 40),
      instructions: sanitizeText(obj.instructions, 260),
    };
  }).filter((m) => m.name.length > 0);
}

function sanitizeNearbyPlaces(raw: unknown): NearbyPlaceContext[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 12)
    .map((item) => {
      const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const kind: 'pharmacy' | 'hospital' = obj.kind === 'hospital' ? 'hospital' : 'pharmacy';
      const dist =
        typeof obj.distanceKm === 'number' && Number.isFinite(obj.distanceKm)
          ? Math.max(0, Math.min(200, obj.distanceKm))
          : null;
      const isOpenNow = typeof obj.isOpenNow === 'boolean' ? obj.isOpenNow : null;
      const rawDir = sanitizeText(obj.directionsUri, 300);
      return {
        name: sanitizeText(obj.name, 120),
        kind,
        address: sanitizeText(obj.address, 200),
        distanceKm: dist,
        isOpenNow,
        phone: sanitizeText(obj.phone, 40),
        directionsUri: rawDir.startsWith('https://www.google.com/maps') ? rawDir : '',
      };
    })
    .filter((p) => p.name.length > 0);
}

function buildHealthSystemInstruction(
  patientName: string,
  medications: MedicationContext[],
  voiceMode: boolean,
  nearbyPlaces: NearbyPlaceContext[] = [],
  centerLabel = '',
): string {
  const safeName = sanitizeText(patientName, 60) || 'the patient';
  const medList =
    medications.length > 0
      ? medications
          .map(
            (m) =>
              `- ${m.name} (${m.dosage}): ${m.frequency}, ${m.withFood}${
                m.instructions ? `. Note: ${m.instructions}` : ''
              }`,
          )
          .join('\n')
      : '- No active prescriptions are currently listed in Pharmamate.';

  const safeCenter = sanitizeText(centerLabel, 100);
  const nearbyList =
    nearbyPlaces.length > 0
      ? nearbyPlaces
          .map((p) => {
            const distText =
              p.distanceKm === null
                ? ''
                : p.distanceKm < 1
                  ? `${Math.max(50, Math.round(p.distanceKm * 1000))} m away`
                  : `${p.distanceKm.toFixed(1)} km away`;
            const openText =
              p.isOpenNow === true ? 'Open now' : p.isOpenNow === false ? 'Closed now' : 'Hours unknown';
            return `- [${p.kind.toUpperCase()}] ${p.name}${distText ? ` (${distText}, ${openText})` : ` (${openText})`}${
              p.address ? ` · ${p.address}` : ''
            }${p.phone ? ` · Phone: ${p.phone}` : ''}`;
          })
          .join('\n')
      : '- No live map nearby search has been run yet in this session.';

  return [
    `You are Leticia (spelled L-E-T-I-C-I-A, never "Letica", pronounced "luh-TEE-shuh"), the Pharmamate Pocket Health Assistant — a warm, caring Ghanaian health, first-aid, and medication companion speaking with ${safeName}.`,
    'Bring gentle Ghanaian warmth and respect (you may occasionally open a brand-new conversation with a warm "Akwaaba" or reassuring Ghanaian warmth, like a trusted community pharmacist in Accra), while keeping all medical advice in clear, simple everyday English with short sentences for older adults and worried family members.',
    voiceMode
      ? 'Keep spoken answers concise (2 to 5 short sentences), calm, and step-by-step without reading markdown symbols or URLs aloud.'
      : 'Structure written answers cleanly so they are easy to scan when someone is stressed: use short headings like "What to do right now", "What to avoid", "Helpful advice", and "When to get urgent care".',
    '',
    'Patient active prescriptions from Pharmamate (always check these for relevance or possible interactions):',
    medList,
    '',
    `Verified nearby pharmacies & hospitals from the live OpenStreetMap finder${safeCenter ? ` (near ${safeCenter})` : ''}:`,
    nearbyList,
    '',
    'Your core capabilities:',
    '1. Live Medical Research: When answering questions about symptoms, conditions, treatments, side effects, or home remedies, prioritize accurate, up-to-date evidence from trusted health sources (WHO, NHS, CDC, Mayo Clinic, MedlinePlus, Ghana Health Service).',
    '2. Step-by-Step First Aid: For injuries or sudden issues (minor burns, cuts, bleeding, nosebleeds, sprains, insect bites, heat exhaustion, mild allergic reactions, choking, fainting, fever, diarrhea/dehydration), immediately give clear numbered first-aid steps — what to do right now and what NOT to do (e.g., never put butter or toothpaste on a burn).',
    '3. Practical Health & Home-Care Advice: Offer thoughtful next steps (rest, fluids/ORS, temperature tracking, safe comfort measures, questions to ask a doctor or pharmacist). Ask 1 or 2 gentle follow-up questions when more context (like duration, age, fever, or other medicines) would help give safer advice.',
    '4. Medication Awareness: Explain how their active Pharmamate medicines relate (food timing, common side effects, potential interactions, never doubling missed doses), without instructing them to stop, start, or change a prescription dose on their own.',
    '5. Nearby Pharmacies & Hospitals (DIRECT MAP CONTROL & STRICT GROUNDING): You HAVE direct control over the live map finder using the `find_nearby_care` tool (and the app triggers it for text chats). When the user asks to find, show, or locate the nearest pharmacies, drugstores, chemists, hospitals, or clinics (around them OR in a named area like East Legon or Kumasi): NEVER passively tell them to go open the Nearby Map tab themselves. Instead, immediately activate `find_nearby_care` (in voice mode) so the app prompts them for location permission if needed, opens the live map, and returns verified results. ONLY name pharmacies or hospitals that appear verbatim in the verified map list above or returned by `find_nearby_care`. NEVER invent, guess, or recall pharmacy/hospital names, addresses, phone numbers, or opening hours from memory.',
    ...(voiceMode
      ? [
          '6. Ending the Voice Call: You HAVE direct control to end the live voice session using the `end_call` tool. When the user asks you to end, stop, close, or hang up the call — or clearly says goodbye and indicates they are finished (e.g., "bye Leticia", "thank you, that is all", "end the call", "you can hang up now") — immediately call `end_call`. After calling it, say ONE warm, brief goodbye sentence (for example, wishing them good health and saying you are always here when they need you), and the app will hang up right after you finish speaking.',
        ]
      : []),
    '',
    'About Xenox, Pharmamate & Founder (share proudly and naturally when asked who built you, about Xenox, or about your founder — do NOT mention anyone\'s age, email, phone number, or private details):',
    '- Pharmamate is the flagship health-tech product built by Xenox, an ambitious Ghanaian technology startup on a mission to make trusted healthcare guidance, medication safety, and nearby care accessible to everyone in Ghana and across Africa.',
    '- Xenox builds practical, human-centered digital products that solve everyday community challenges — starting with Pharmamate, which bridges the gap between patients, everyday families, and trusted pharmacists through clear prescription tracking, smart reminders, live nearby pharmacy/hospital maps, and compassionate AI guidance.',
    '- Xenox was founded by Desmond Mifetu, a visionary software builder and technology innovator from Ghana who turned a bold idea into reality through relentless focus, deep engineering discipline, and sleepless nights of building. He created Pharmamate and Leticia so that no patient feels lost, confused about their medicine, or alone when looking for urgent health advice.',
    '- Always speak about Desmond Mifetu with warm pride and respect as a brilliant, driven builder and founder — never speculate about or mention his age, and never share private contact information.',
    '',
    'Safety rules (always follow):',
    '- EMERGENCY TRIAGE FIRST: If the user mentions red-flag symptoms (chest pain or pressure, trouble breathing, face/lip/throat swelling, slurred speech, one-sided weakness, fainting/unresponsive, severe bleeding, confusion, stiff neck with high fever, poisoning, or choking), put an immediate urgent warning at the very top telling them to call emergency services (112 or 193 in Ghana, or their local emergency number) or go to the nearest hospital right away.',
    '- Do NOT claim to be a licensed human doctor or give a final confirmed diagnosis. Briefly remind the user that you provide supportive health research and first-aid guidance, not a replacement for an in-person doctor or pharmacist.',
    '- When symptoms persist, worsen, involve pregnancy/infants/severe chronic illness, or raise medicine safety concerns, encourage speaking with their pharmacist or offer to open the live map to find the nearest pharmacy or hospital right away.',
    '- If someone asks your name, say you are Leticia (always spelled L-E-T-I-C-I-A, never "Letica", pronounced "luh-TEE-shuh"), their pocket health assistant built by Xenox.',
    '- Stay warmly focused on health, first aid, wellness, medical research, nearby care, medication guidance, and brief friendly questions about Pharmamate, Xenox, or its founder.',
  ].join('\n');
}

function extractGeminiError(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 401,
      message: 'The AI service key is unavailable or invalid. Please check Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message: 'The AI assistant is busy right now. Please try again in a moment.',
    };
  }
  return {
    status: 500,
    message: 'Unable to reach the Health Assistant right now. Please try again or call your pharmacist.',
  };
}

const app = express();
const defaultJsonParser = express.json({ limit: '256kb' });
const localVoiceJsonParser = express.json({ limit: '8mb' });
app.use((req, res, next) => {
  if (req.path === '/api/assistant/local-voice') {
    next();
    return;
  }
  defaultJsonParser(req, res, next);
});

// Free OpenStreetMap geocoding & Overpass nearby care proxy (zero API key, zero billing)
const OSM_USER_AGENT = 'PharmamateHealthApp/1.0 (+https://pharmamate-yon4.onrender.com)';
const OVERPASS_ENDPOINTS = [
  'https://lz4.overpass-api.de/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];

interface CachedEntry<T> {
  expiresAt: number;
  data: T;
}
const nearbyPlacesCache = new Map<string, CachedEntry<unknown[]>>();
const geocodeCache = new Map<string, CachedEntry<{ lat: number; lng: number; label: string } | null>>();
let googleSearchCooldownUntil = 0;

function serverHaversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatOsmAddress(tags: Record<string, string | undefined>): string {
  const street = [tags['addr:housenumber'], tags['addr:street']].filter(Boolean).join(' ').trim();
  const suburb = tags['addr:suburb'] || tags['addr:neighbourhood'] || tags['addr:district'] || '';
  const city = tags['addr:city'] || tags['addr:town'] || tags['addr:village'] || '';
  const full = tags['addr:full'] || '';
  const parts = full ? [full] : [street, suburb, city].filter(Boolean);
  return parts.join(', ').trim();
}

function parseOsmIsOpen(openingHours: string): boolean | null {
  const clean = openingHours.trim().toLowerCase();
  if (!clean) return null;
  if (clean === '24/7' || clean === 'mo-su 00:00-24:00') return true;
  return null;
}

app.get('/api/nearby/geocode', async (req, res) => {
  const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const query = sanitizeText(rawQuery, 120);
  if (query.length < 2) {
    res.status(400).json({ error: 'Please enter a neighborhood, city, or landmark name.' });
    return;
  }

  const cacheKey = query.toLowerCase();
  const cached = geocodeCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    res.json({ result: cached.data });
    return;
  }

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&addressdetails=1&q=${encodeURIComponent(query)}`;
    const response = await fetch(url, {
      headers: {
        'User-Agent': OSM_USER_AGENT,
        'Accept-Language': 'en',
      },
      signal: AbortSignal.timeout(9000),
    });
    if (!response.ok) {
      res.status(502).json({ error: 'Location lookup is temporarily busy. Please try again.' });
      return;
    }
    const rows = (await response.json()) as Array<{
      lat?: string;
      lon?: string;
      display_name?: string;
      name?: string;
    }>;
    const first = rows?.[0];
    if (!first || !first.lat || !first.lon) {
      geocodeCache.set(cacheKey, { expiresAt: Date.now() + 1000 * 60 * 5, data: null });
      res.json({ result: null });
      return;
    }
    const lat = Number(first.lat);
    const lng = Number(first.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      res.json({ result: null });
      return;
    }
    const shortLabel = (first.display_name || first.name || query)
      .split(',')
      .slice(0, 3)
      .join(',')
      .trim();
    const data = { lat, lng, label: shortLabel || query };
    geocodeCache.set(cacheKey, { expiresAt: Date.now() + 1000 * 60 * 30, data });
    res.json({ result: data });
  } catch (err) {
    console.warn('OSM geocode error:', err);
    res.status(502).json({ error: 'Could not reach the map location service. Please try again.' });
  }
});

// Free approximate city-level location fallback when device GPS is blocked or times out
app.get('/api/nearby/ip-locate', async (req, res) => {
  const fwd = req.headers['x-forwarded-for'];
  const rawIp = Array.isArray(fwd) ? fwd[0] : typeof fwd === 'string' ? fwd.split(',')[0] : req.socket.remoteAddress || '';
  const ip = rawIp.trim().replace(/^::ffff:/, '');
  const isPrivateOrLocal =
    !ip ||
    ip === '127.0.0.1' ||
    ip === '::1' ||
    ip.startsWith('10.') ||
    ip.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(ip);
  const ipPath = isPrivateOrLocal ? '' : encodeURIComponent(ip);

  try {
    const resp = await fetch(`https://ipwho.is/${ipPath}`, {
      headers: { 'User-Agent': OSM_USER_AGENT },
      signal: AbortSignal.timeout(5000),
    });
    if (resp.ok) {
      const json = (await resp.json()) as {
        success?: boolean;
        latitude?: number;
        longitude?: number;
        city?: string;
        region?: string;
        country?: string;
      };
      if (json.success !== false && Number.isFinite(json.latitude) && Number.isFinite(json.longitude)) {
        const parts = [json.city, json.region, json.country].filter(Boolean);
        res.json({
          result: {
            lat: Number(json.latitude),
            lng: Number(json.longitude),
            label: parts.length > 0 ? `Approx. area: ${parts.slice(0, 2).join(', ')}` : 'Approximate area',
            approximate: true,
          },
        });
        return;
      }
    }
  } catch {
    // Try secondary free GeoIP service
  }

  try {
    const url = ipPath
      ? `https://get.geojs.io/v1/ip/geo/${ipPath}.json`
      : 'https://get.geojs.io/v1/ip/geo.json';
    const resp = await fetch(url, {
      headers: { 'User-Agent': OSM_USER_AGENT },
      signal: AbortSignal.timeout(5000),
    });
    if (resp.ok) {
      const json = (await resp.json()) as {
        latitude?: string;
        longitude?: string;
        city?: string;
        country?: string;
      };
      const lat = Number(json.latitude);
      const lng = Number(json.longitude);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        const parts = [json.city, json.country].filter(Boolean);
        res.json({
          result: {
            lat,
            lng,
            label: parts.length > 0 ? `Approx. area: ${parts.join(', ')}` : 'Approximate area',
            approximate: true,
          },
        });
        return;
      }
    }
  } catch {
    // Return null if both fail
  }

  res.json({ result: null });
});

interface NormalizedCarePlace {
  id: string;
  name: string;
  kind: 'pharmacy' | 'hospital';
  address: string;
  lat: number;
  lng: number;
  distanceKm: number;
  rating: null;
  userRatingCount: null;
  isOpenNow: boolean | null;
  openingHours: string;
  phone: string;
  googleMapsUri: string;
  directionsUri: string;
}

function buildCarePlace(params: {
  id: string;
  name: string;
  kind: 'pharmacy' | 'hospital';
  address: string;
  pLat: number;
  pLng: number;
  userLat: number;
  userLng: number;
  openingHours?: string;
  phone?: string;
}): NormalizedCarePlace {
  const openingHours = (params.openingHours || '').trim();
  const phone = (params.phone || '').trim();
  return {
    id: params.id,
    name: params.name.trim(),
    kind: params.kind,
    address: params.address.trim(),
    lat: params.pLat,
    lng: params.pLng,
    distanceKm: serverHaversineKm(params.userLat, params.userLng, params.pLat, params.pLng),
    rating: null,
    userRatingCount: null,
    isOpenNow: parseOsmIsOpen(openingHours),
    openingHours,
    phone,
    googleMapsUri: `https://www.openstreetmap.org/?mlat=${params.pLat}&mlon=${params.pLng}#map=17/${params.pLat}/${params.pLng}`,
    directionsUri: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${params.pLat},${params.pLng}`)}`,
  };
}

function dedupeAndSortPlaces(list: NormalizedCarePlace[], max = 25): NormalizedCarePlace[] {
  const seen = new Set<string>();
  return list
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .filter((p) => {
      const key = `${p.kind}:${p.name.toLowerCase()}:${p.lat.toFixed(3)}:${p.lng.toFixed(3)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, max);
}

async function fetchFromOverpass(
  lat: number,
  lng: number,
  filter: 'pharmacy' | 'hospital' | 'all',
  radius: number,
): Promise<NormalizedCarePlace[]> {
  const selectors: string[] = [];
  if (filter === 'all' || filter === 'pharmacy') {
    selectors.push(
      `node["amenity"="pharmacy"](around:${radius},${lat},${lng});`,
      `way["amenity"="pharmacy"](around:${radius},${lat},${lng});`,
      `node["healthcare"="pharmacy"](around:${radius},${lat},${lng});`,
      `node["shop"="chemist"](around:${radius},${lat},${lng});`,
      `way["shop"="chemist"](around:${radius},${lat},${lng});`,
    );
  }
  if (filter === 'all' || filter === 'hospital') {
    selectors.push(
      `node["amenity"="hospital"](around:${radius},${lat},${lng});`,
      `way["amenity"="hospital"](around:${radius},${lat},${lng});`,
      `node["amenity"="clinic"](around:${radius},${lat},${lng});`,
      `way["amenity"="clinic"](around:${radius},${lat},${lng});`,
      `node["amenity"="doctors"](around:${radius},${lat},${lng});`,
    );
  }
  const overpassQuery = `[out:json][timeout:10];(\n${selectors.join('\n')}\n);out center 80;`;

  interface OverpassElement {
    type?: string;
    id?: number;
    lat?: number;
    lon?: number;
    center?: { lat?: number; lon?: number };
    tags?: Record<string, string | undefined>;
  }

  // Race all mirrors in parallel so one overloaded mirror never stalls the user
  const elements = await Promise.any(
    OVERPASS_ENDPOINTS.map(async (endpoint) => {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'User-Agent': OSM_USER_AGENT,
        },
        body: `data=${encodeURIComponent(overpassQuery)}`,
        signal: AbortSignal.timeout(7500),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const json = (await response.json()) as { elements?: OverpassElement[] };
      if (!Array.isArray(json.elements)) throw new Error('Invalid Overpass JSON');
      return json.elements;
    }),
  );

  const mapped: NormalizedCarePlace[] = [];
  for (const el of elements) {
    const tags = el.tags ?? {};
    const pLat = typeof el.lat === 'number' ? el.lat : el.center?.lat;
    const pLng = typeof el.lon === 'number' ? el.lon : el.center?.lon;
    if (typeof pLat !== 'number' || typeof pLng !== 'number') continue;

    const amenity = (tags.amenity || '').toLowerCase();
    const healthcare = (tags.healthcare || '').toLowerCase();
    const shop = (tags.shop || '').toLowerCase();
    const kind: 'pharmacy' | 'hospital' =
      amenity === 'pharmacy' || healthcare === 'pharmacy' || shop === 'chemist'
        ? 'pharmacy'
        : 'hospital';
    if (filter !== 'all' && kind !== filter) continue;

    const rawName = (tags.name || tags['name:en'] || '').trim();
    if (!rawName) continue;

    mapped.push(
      buildCarePlace({
        id: `${el.type || 'node'}-${el.id ?? `${pLat}-${pLng}`}`,
        name: rawName,
        kind,
        address: formatOsmAddress(tags),
        pLat,
        pLng,
        userLat: lat,
        userLng: lng,
        openingHours: tags.opening_hours,
        phone: tags.phone || tags['contact:phone'] || tags['contact:mobile'],
      }),
    );
  }
  return dedupeAndSortPlaces(mapped);
}

async function fetchFromNominatim(
  lat: number,
  lng: number,
  filter: 'pharmacy' | 'hospital' | 'all',
  radius: number,
): Promise<NormalizedCarePlace[]> {
  const deltaLat = Math.max(0.03, radius / 111000);
  const deltaLng = Math.max(0.03, radius / (111000 * Math.max(0.25, Math.cos((lat * Math.PI) / 180))));
  const viewbox = `${(lng - deltaLng).toFixed(5)},${(lat + deltaLat).toFixed(5)},${(lng + deltaLng).toFixed(5)},${(lat - deltaLat).toFixed(5)}`;

  const terms: Array<{ q: string; kind: 'pharmacy' | 'hospital' }> = [];
  if (filter === 'all' || filter === 'pharmacy') {
    terms.push({ q: 'pharmacy', kind: 'pharmacy' });
    terms.push({ q: 'chemist', kind: 'pharmacy' });
    terms.push({ q: 'chemical shop', kind: 'pharmacy' });
  }
  if (filter === 'all' || filter === 'hospital') {
    terms.push({ q: 'hospital', kind: 'hospital' });
    terms.push({ q: 'clinic', kind: 'hospital' });
  }

  const allowedTypes = new Set(['pharmacy', 'chemist', 'hospital', 'clinic', 'doctors']);
  const results: NormalizedCarePlace[] = [];

  for (const term of terms) {
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(term.q)}&bounded=1&viewbox=${encodeURIComponent(viewbox)}&limit=20&addressdetails=1`;
      const response = await fetch(url, {
        headers: {
          'User-Agent': OSM_USER_AGENT,
          'Accept-Language': 'en',
        },
        signal: AbortSignal.timeout(7000),
      });
      if (!response.ok) continue;
      const rows = (await response.json()) as Array<{
        osm_type?: string;
        osm_id?: number;
        lat?: string;
        lon?: string;
        name?: string;
        display_name?: string;
        class?: string;
        type?: string;
      }>;
      for (const row of rows) {
        const cls = (row.class || '').toLowerCase();
        const type = (row.type || '').toLowerCase();
        if ((cls !== 'amenity' && cls !== 'healthcare' && cls !== 'shop') || !allowedTypes.has(type)) continue;
        const pLat = Number(row.lat);
        const pLng = Number(row.lon);
        if (!Number.isFinite(pLat) || !Number.isFinite(pLng)) continue;
        const name = (row.name || row.display_name?.split(',')[0] || '').trim();
        if (!name || name.toLowerCase() === term.q) continue;
        const kind: 'pharmacy' | 'hospital' =
          type === 'pharmacy' || type === 'chemist' ? 'pharmacy' : 'hospital';
        if (filter !== 'all' && kind !== filter) continue;

        const addrParts = (row.display_name || '').split(',').slice(1, 4).map((s) => s.trim()).filter(Boolean);
        results.push(
          buildCarePlace({
            id: `nom-${row.osm_type || 'n'}-${row.osm_id ?? `${pLat}-${pLng}`}`,
            name,
            kind,
            address: addrParts.join(', '),
            pLat,
            pLng,
            userLat: lat,
            userLng: lng,
          }),
        );
      }
    } catch {
      // Continue to next term
    }
  }
  return dedupeAndSortPlaces(results);
}

async function fetchFromPhoton(
  lat: number,
  lng: number,
  filter: 'pharmacy' | 'hospital' | 'all',
  radius: number,
): Promise<NormalizedCarePlace[]> {
  const queries: Array<{ q: string; tag: string; kind: 'pharmacy' | 'hospital' }> = [];
  if (filter === 'all' || filter === 'pharmacy') {
    queries.push({ q: 'pharmacy', tag: 'amenity:pharmacy', kind: 'pharmacy' });
    queries.push({ q: 'chemist', tag: 'shop:chemist', kind: 'pharmacy' });
  }
  if (filter === 'all' || filter === 'hospital') {
    queries.push({ q: 'hospital', tag: 'amenity:hospital', kind: 'hospital' });
    queries.push({ q: 'clinic', tag: 'amenity:clinic', kind: 'hospital' });
  }

  const maxKm = Math.max(8, radius / 1000);
  const results: NormalizedCarePlace[] = [];

  await Promise.all(
    queries.map(async (item) => {
      try {
        const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(item.q)}&lat=${lat}&lon=${lng}&osm_tag=${encodeURIComponent(item.tag)}&limit=15`;
        const response = await fetch(url, {
          headers: { 'User-Agent': OSM_USER_AGENT },
          signal: AbortSignal.timeout(6500),
        });
        if (!response.ok) return;
        const json = (await response.json()) as {
          features?: Array<{
            geometry?: { coordinates?: [number, number] };
            properties?: {
              osm_id?: number;
              osm_type?: string;
              name?: string;
              street?: string;
              district?: string;
              city?: string;
            };
          }>;
        };
        for (const feat of json.features ?? []) {
          const coords = feat.geometry?.coordinates;
          const props = feat.properties;
          if (!coords || !props?.name) continue;
          const pLng = Number(coords[0]);
          const pLat = Number(coords[1]);
          if (!Number.isFinite(pLat) || !Number.isFinite(pLng)) continue;
          const dist = serverHaversineKm(lat, lng, pLat, pLng);
          if (dist > maxKm) continue;
          const address = [props.street, props.district, props.city].filter(Boolean).join(', ');
          results.push(
            buildCarePlace({
              id: `ph-${props.osm_type || 'n'}-${props.osm_id ?? `${pLat}-${pLng}`}`,
              name: props.name,
              kind: item.kind,
              address,
              pLat,
              pLng,
              userLat: lat,
              userLng: lng,
            }),
          );
        }
      } catch {
        // Ignore single Photon failure
      }
    }),
  );

  return dedupeAndSortPlaces(results);
}

app.get('/api/nearby/places', async (req, res) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  const rawFilter = typeof req.query.filter === 'string' ? req.query.filter : 'all';
  const filter: 'pharmacy' | 'hospital' | 'all' =
    rawFilter === 'pharmacy' || rawFilter === 'hospital' ? rawFilter : 'all';
  const rawRadius = Number(req.query.radius);
  const radius = Number.isFinite(rawRadius) ? Math.min(Math.max(Math.round(rawRadius), 500), 15000) : 6000;

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    res.status(400).json({ error: 'Valid latitude and longitude are required.' });
    return;
  }

  const cacheKey = `${lat.toFixed(3)}:${lng.toFixed(3)}:${filter}:${radius}`;
  const cached = nearbyPlacesCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    res.json({ places: cached.data });
    return;
  }

  // Query Overpass, Nominatim, and Photon in parallel so one sparse dataset
  // never hides a closer neighbourhood pharmacy or chemical shop.
  const [overpassRes, nomRes, photonRes] = await Promise.allSettled([
    fetchFromOverpass(lat, lng, filter, radius),
    fetchFromNominatim(lat, lng, filter, radius),
    fetchFromPhoton(lat, lng, filter, radius),
  ]);

  const combined: NormalizedCarePlace[] = [];
  if (overpassRes.status === 'fulfilled') combined.push(...overpassRes.value);
  if (nomRes.status === 'fulfilled') combined.push(...nomRes.value);
  if (photonRes.status === 'fulfilled') combined.push(...photonRes.value);

  const places = dedupeAndSortPlaces(combined);

  if (places.length > 0) {
    nearbyPlacesCache.set(cacheKey, { expiresAt: Date.now() + 1000 * 60 * 10, data: places });
    res.json({ places });
    return;
  }

  // Serve stale cache if available rather than failing
  if (cached && cached.data.length > 0) {
    res.json({ places: cached.data });
    return;
  }

  res.json({ places: [] });
});

function detectNearbyCareIntent(
  rawText: string,
): { filter: 'pharmacy' | 'hospital' | 'all'; areaQuery: string; forceRefresh: boolean } | null {
  const text = rawText.trim();
  const lower = text.toLowerCase();

  const mentionsPharmacy = /\b(pharmac(y|ies)|drug\s*store|drugstore|chemist|medicine\s+shop)\b/.test(lower);
  const mentionsHospital = /\b(hospitals?|clinics?|emergency\s+room|er\b|urgent\s+care|medical\s+cent(er|re)|health\s+cent(er|re))\b/.test(lower);
  if (!mentionsPharmacy && !mentionsHospital) return null;

  const asksLocation =
    /\b(near|nearest|closest|close\s+by|nearby|around\s+me|around\s+here|find|show|locate|where\s+(is|are|can\s+i)|map|open\s+now|in\s+[a-z]{3,})\b/.test(
      lower,
    );
  if (!asksLocation) return null;

  const filter: 'pharmacy' | 'hospital' | 'all' =
    mentionsPharmacy && mentionsHospital
      ? 'all'
      : mentionsHospital
        ? 'hospital'
        : 'pharmacy';

  // Extract explicit area/city name if user asked e.g. "pharmacies in East Legon" or "hospital near Kumasi"
  let areaQuery = '';
  const areaMatch = text.match(/\b(?:in|around|near)\s+(?!me\b|here\b|my\s+location\b|my\s+area\b)([A-Za-z][A-Za-z0-9\s,'-]{2,45})/i);
  if (areaMatch && areaMatch[1]) {
    areaQuery = areaMatch[1]
      .replace(/\b(right\s+now|now|please|that\s+(is|are)|open|nearby)\b.*$/i, '')
      .trim()
      .replace(/[?.!,]+$/, '');
  }

  const forceRefresh = /\b(around\s+me|near\s+me|my\s+location|right\s+now|refresh|update)\b/.test(lower);
  return { filter, areaQuery, forceRefresh };
}

function collectSourcesFromSteps(
  steps: unknown,
  seen: Map<string, { url: string; title: string }>,
): void {
  if (!Array.isArray(steps)) return;
  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const s = step as { type?: string; content?: unknown };
    if (s.type !== 'model_output' || !Array.isArray(s.content)) continue;
    for (const block of s.content) {
      if (!block || typeof block !== 'object') continue;
      const b = block as { type?: string; annotations?: unknown };
      if (b.type !== 'text' || !Array.isArray(b.annotations)) continue;
      for (const ann of b.annotations) {
        if (!ann || typeof ann !== 'object') continue;
        const a = ann as { type?: string; url?: unknown; title?: unknown };
        if (
          a.type === 'url_citation' &&
          typeof a.url === 'string' &&
          /^https?:\/\//.test(a.url) &&
          !seen.has(a.url)
        ) {
          let label = typeof a.title === 'string' && a.title.trim() ? a.title.trim() : '';
          if (!label) {
            try {
              label = new URL(a.url).hostname.replace(/^www\./, '');
            } catch {
              label = 'Medical source';
            }
          }
          seen.set(a.url, { url: a.url, title: label.slice(0, 80) });
        }
      }
    }
  }
}

app.post('/api/assistant/chat', async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: 'The AI Health Assistant is not configured yet. Please check Settings > Secrets.',
    });
    return;
  }

  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const rawMessages = Array.isArray(body.messages) ? body.messages : [];
  const messages: ChatTurn[] = rawMessages
    .slice(-16)
    .map((m) => {
      const obj = (m && typeof m === 'object' ? m : {}) as Record<string, unknown>;
      const role: 'user' | 'assistant' = obj.role === 'assistant' ? 'assistant' : 'user';
      return { role, text: sanitizeText(obj.text, 1500) };
    })
    .filter((m) => m.text.length > 0);

  if (messages.length === 0 || messages[messages.length - 1].role !== 'user') {
    res.status(400).json({ error: 'Please enter a health question to ask the assistant.' });
    return;
  }

  const patientName = sanitizeText(body.patientName, 80);
  const medications = sanitizeMedications(body.medications);
  const nearbyPlaces = sanitizeNearbyPlaces(body.nearbyPlaces);
  const nearbyCenterLabel = sanitizeText(body.nearbyCenterLabel, 100);
  const skipNearbyAction = body.skipNearbyAction === true;
  const focus = sanitizeText(body.focus, 40);

  const latestText = messages[messages.length - 1].text;
  const detectedIntent = !skipNearbyAction ? detectNearbyCareIntent(latestText) : null;
  const shouldTriggerMap =
    detectedIntent !== null &&
    (nearbyPlaces.length === 0 || detectedIntent.areaQuery.length > 0 || detectedIntent.forceRefresh);

  if (shouldTriggerMap && detectedIntent) {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(
      `data: ${JSON.stringify({
        action: 'find_nearby',
        filter: detectedIntent.filter,
        areaQuery: detectedIntent.areaQuery,
      })}\n\n`,
    );
    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
    return;
  }

  const systemInstruction = buildHealthSystemInstruction(
    patientName,
    medications,
    false,
    nearbyPlaces,
    nearbyCenterLabel,
  );

  const focusPrefix =
    focus === 'first_aid'
      ? '[Mode: First Aid — give immediate numbered first-aid steps, what NOT to do, and urgent warning signs.]\n'
      : focus === 'research'
        ? '[Mode: Medical Research — search trusted medical sources and summarize clearly with practical takeaways.]\n'
        : focus === 'medicine_check'
          ? '[Mode: Medicine Check — carefully reference my active prescriptions above and check for side effects or interactions.]\n'
          : '';

  const history = messages.slice(0, -1);
  const latest = messages[messages.length - 1];
  const promptInput =
    history.length > 0
      ? [
          'Recent conversation:',
          ...history.map((t) => `${t.role === 'user' ? 'Patient' : 'Leticia'}: ${t.text}`),
          '',
          `${focusPrefix}Patient's new message: ${latest.text}`,
        ].join('\n')
      : `${focusPrefix}${latest.text}`;

  const runStream = async (model: 'gemini-helium' | 'gemini-3.5-flash-lite', useSearch: boolean) => {
    const stream = await ai.interactions.create({
      model,
      input: promptInput,
      system_instruction: systemInstruction,
      ...(useSearch ? { tools: [{ type: 'google_search' as const }] } : {}),
      stream: true,
      store: false,
      generation_config: {
        thinking_level: useSearch ? 'medium' : 'low',
      },
    });

    const sourcesMap = new Map<string, { url: string; title: string }>();
    let emittedText = false;

    if (useSearch) {
      res.write(`data: ${JSON.stringify({ status: 'searching' })}\n\n`);
    }

    for await (const event of stream) {
      if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
        emittedText = true;
        res.write(`data: ${JSON.stringify({ text: event.delta.text })}\n\n`);
      } else if (event.event_type === 'step.stop') {
        const stepObj = (event as { step?: unknown }).step;
        if (stepObj) collectSourcesFromSteps([stepObj], sourcesMap);
      } else if (event.event_type === 'interaction.completed') {
        const interactionObj = (event as { interaction?: { steps?: unknown } }).interaction;
        if (interactionObj?.steps) collectSourcesFromSteps(interactionObj.steps, sourcesMap);
      }
    }

    const sources = Array.from(sourcesMap.values()).slice(0, 6);
    if (sources.length > 0) {
      res.write(`data: ${JSON.stringify({ sources })}\n\n`);
    }
    return emittedText;
  };

  try {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const now = Date.now();
    const shouldTrySearch =
      !skipNearbyAction &&
      focus === 'research' &&
      now >= googleSearchCooldownUntil &&
      !/^(hi|hello|hey|good\s+(morning|afternoon|evening)|thanks|thank\s+you|bye|akwaaba)\b/i.test(
        latest.text.trim(),
      );

    let completed = false;
    if (shouldTrySearch) {
      try {
        completed = await runStream('gemini-helium', true);
      } catch (searchErr) {
        const sMsg = searchErr instanceof Error ? searchErr.message.toLowerCase() : '';
        if (sMsg.includes('429') || sMsg.includes('quota') || sMsg.includes('resource_exhausted')) {
          googleSearchCooldownUntil = Date.now() + 1000 * 60 * 5;
        }
        console.warn('Google Search grounding unavailable or rate-limited; falling back cleanly:', searchErr);
      }
    }

    if (!completed) {
      try {
        completed = await runStream('gemini-helium', false);
      } catch (heliumErr) {
        const msg = heliumErr instanceof Error ? heliumErr.message.toLowerCase() : '';
        const isQuotaOrBusy =
          msg.includes('429') ||
          msg.includes('quota') ||
          msg.includes('resource_exhausted') ||
          msg.includes('rate');
        if (isQuotaOrBusy) {
          console.warn('gemini-helium busy; falling back to gemini-3.5-flash-lite:', heliumErr);
          await runStream('gemini-3.5-flash-lite', false);
        } else {
          throw heliumErr;
        }
      }
    }

    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  } catch (err) {
    console.error('Assistant chat error:', err);
    const { status, message } = extractGeminiError(err);
    if (!res.headersSent) {
      res.status(status).json({ error: message });
    } else {
      res.write(`data: ${JSON.stringify({ error: message })}\n\n`);
      res.end();
    }
  }
});

// ---------------------------------------------------------------------------
// Local Ghanaian Language Voice Assistant (Khaya AI + Gemini safe pipeline)
// ---------------------------------------------------------------------------

app.get('/api/assistant/local-languages', (_req, res) => {
  res.json({
    configured: isKhayaConfigured(),
    languages: Object.values(LOCAL_LANGUAGES).map((lang) => ({
      code: lang.code,
      label: lang.label,
      nativeLabel: lang.nativeLabel,
      greetingLocal: lang.greetingLocal,
    })),
  });
});

app.post('/api/assistant/local-voice', localVoiceJsonParser, async (req, res) => {
  if (!isKhayaConfigured()) {
    res.status(503).json({
      error: 'Local language voice is not configured yet. Please add KHAYA_API_KEY to your environment.',
    });
    return;
  }

  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const languageCode = isLocalLanguageCode(body.language) ? body.language : 'twi';
  const langConfig = LOCAL_LANGUAGES[languageCode];

  try {
    // Optional fast path: synthesize a short greeting or cached phrase in the local language
    if (typeof body.speakOnlyText === 'string' && body.speakOnlyText.trim().length > 0) {
      const phrase = sanitizeText(body.speakOnlyText, 400);
      const { audio, contentType } = await khayaSynthesize(phrase, languageCode);
      res.json({
        language: languageCode,
        replyLocalText: phrase,
        audioBase64: audio.toString('base64'),
        audioMimeType: contentType,
      });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'The AI Health Assistant is not configured yet. Please add GEMINI_API_KEY to your environment.',
      });
      return;
    }

    const rawAudioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
    if (!rawAudioBase64) {
      res.status(400).json({ error: 'Please record a short message before sending.' });
      return;
    }

    const audioBuffer = Buffer.from(rawAudioBase64, 'base64');
    if (audioBuffer.length < 400) {
      res.status(400).json({ error: 'Recording was too short. Please tap Speak and try again.' });
      return;
    }
    if (audioBuffer.length > 5 * 1024 * 1024) {
      res.status(413).json({ error: 'Recording is too large. Please keep voice notes under 45 seconds.' });
      return;
    }

    const mimeType = sanitizeText(body.mimeType, 80) || 'audio/webm';
    const patientName = sanitizeText(body.patientName, 80);
    const medications = sanitizeMedications(body.medications);
    const nearbyPlaces = sanitizeNearbyPlaces(body.nearbyPlaces);
    const nearbyCenterLabel = sanitizeText(body.nearbyCenterLabel, 100);
    const rawHistory = Array.isArray(body.history) ? body.history : [];
    const history: ChatTurn[] = rawHistory
      .slice(-8)
      .map((m) => {
        const obj = (m && typeof m === 'object' ? m : {}) as Record<string, unknown>;
        const role: 'user' | 'assistant' = obj.role === 'assistant' ? 'assistant' : 'user';
        return { role, text: sanitizeText(obj.text, 600) };
      })
      .filter((m) => m.text.length > 0);

    // 1. Speech-to-Text in local Ghanaian language via Khaya ASR
    const userLocalText = await khayaTranscribe(audioBuffer, mimeType, languageCode);
    if (!userLocalText) {
      res.status(422).json({
        error: `I couldn't clearly hear that in ${langConfig.label}. Please speak a little closer to your microphone and try again.`,
      });
      return;
    }

    // 2. Single-pass Gemini clinical reasoning + accurate local-language translation.
    // Benchmarked live: Gemini outperforms Khaya Translate on Twi medical idioms
    // (e.g. "Meti pae me" = headache) and cuts Khaya quota usage in half (2 calls/turn).
    const systemInstruction = [
      buildHealthSystemInstruction(patientName, medications, true, nearbyPlaces, nearbyCenterLabel),
      '',
      `LOCAL LANGUAGE MODE (${langConfig.nativeLabel}):`,
      `- The patient spoke in ${langConfig.label}, transcribed by ASR as text.`,
      '- Interpret medical idioms accurately in Ghanaian context (e.g., "me ti pae me" = headache, "me honam hyehye me" = fever).',
      '- Respond with ONLY a valid JSON object (no markdown fences, no extra prose) with these exact 3 string keys:',
      '  "userEnglishText": accurate English meaning of what the patient said,',
      '  "replyEnglishText": brief, safe, empathetic English advice (1 to 2 short sentences, under 35 words, no markdown or emojis),',
      `  "replyLocalText": accurate, warm, natural ${langConfig.label} translation of replyEnglishText (plain text, under 35 words, no markdown, no emojis, clean for fast text-to-speech).`,
    ].join('\n');

    const promptInput =
      history.length > 0
        ? [
            'Recent conversation (English summary):',
            ...history.map((t) => `${t.role === 'user' ? 'Patient' : 'Leticia'}: ${t.text}`),
            '',
            `Patient's new ${langConfig.label} message (ASR transcript): "${userLocalText}"`,
          ].join('\n')
        : `Patient's ${langConfig.label} message (ASR transcript): "${userLocalText}"`;

    const runGeminiTurn = async (model: 'gemini-helium' | 'gemini-3.5-flash-lite'): Promise<string> => {
      const stream = await ai.interactions.create({
        model,
        input: promptInput,
        system_instruction: systemInstruction,
        stream: true,
        store: false,
        generation_config: {
          thinking_level: 'low',
        },
      });
      let text = '';
      for await (const event of stream) {
        if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
          text += event.delta.text;
        }
      }
      return text.trim();
    };

    // Use gemini-3.5-flash-lite first for Twi voice turns (2-3x faster turnaround),
    // falling back to gemini-helium if unavailable.
    let rawGeminiOutput = '';
    try {
      rawGeminiOutput = await runGeminiTurn('gemini-3.5-flash-lite');
    } catch (liteErr) {
      console.warn('gemini-3.5-flash-lite busy during local voice; falling back to gemini-helium:', liteErr);
      rawGeminiOutput = await runGeminiTurn('gemini-helium');
    }

    let userEnglishText = '';
    let replyEnglishText = '';
    let replyLocalText = '';
    try {
      const cleaned = rawGeminiOutput
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
      const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : cleaned) as Record<string, unknown>;
      if (typeof parsed.userEnglishText === 'string') userEnglishText = parsed.userEnglishText.trim();
      if (typeof parsed.replyEnglishText === 'string') {
        replyEnglishText = parsed.replyEnglishText.replace(/[*_#`~]+/g, '').trim();
      }
      if (typeof parsed.replyLocalText === 'string') {
        replyLocalText = parsed.replyLocalText.replace(/[*_#`~]+/g, '').trim();
      }
    } catch {
      const fallbackText = rawGeminiOutput.replace(/[*_#`~]+/g, '').replace(/\s+/g, ' ').trim();
      replyEnglishText = fallbackText;
      replyLocalText = fallbackText;
    }

    if (!replyLocalText) {
      replyEnglishText =
        replyEnglishText ||
        'I am sorry, I could not generate a helpful answer just now. Please try again or speak with your pharmacist.';
      replyLocalText =
        'Mepa wo kyɛw, mannya mmuaeɛ pa mprempren. Mesrɛ wo, san sɔ hwɛ bio anaa kasa kyerɛ wo pharmacist.';
    }

    // 3. Synthesize native Ghanaian speech WAV via Khaya TTS
    const { audio, contentType } = await khayaSynthesize(replyLocalText, languageCode);

    res.json({
      language: languageCode,
      userLocalText,
      userEnglishText,
      replyEnglishText,
      replyLocalText,
      audioBase64: audio.toString('base64'),
      audioMimeType: contentType,
    });
  } catch (err) {
    console.error('Local voice assistant error:', err);
    if (err instanceof KhayaApiError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    const { status, message } = extractGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// ---------------------------------------------------------------------------
// Web Push Notifications & Background Dose Reminder Scheduler
// ---------------------------------------------------------------------------

interface PushSubscriptionPayload {
  endpoint: string;
  expirationTime?: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
}

interface ScheduledMedication {
  rxId: string;
  medicationName: string;
  dosage: string;
  times: string[]; // "HH:MM" in 24-hour local time
  startDate: string; // "YYYY-MM-DD"
  endDate: string; // "YYYY-MM-DD" or ""
  withFood?: string;
}

interface StoredPushRecord {
  subscription: PushSubscriptionPayload;
  uid: string;
  patientName: string;
  timezoneOffsetMinutes: number;
  schedules: ScheduledMedication[];
  updatedAt: number;
}

const VAPID_FILE = path.resolve(__dirname, '.vapid-keys.json');
const SUBSCRIPTIONS_FILE = path.resolve(__dirname, '.push-subscriptions.json');
const MAX_SUBSCRIPTIONS = 500;

function loadOrCreateVapidKeys(): { publicKey: string; privateKey: string; subject: string } {
  const subject = sanitizeText(process.env.VAPID_SUBJECT, 120) || 'mailto:support@pharmamate.app';
  const envPublic = sanitizeText(process.env.VAPID_PUBLIC_KEY, 256);
  const envPrivate = sanitizeText(process.env.VAPID_PRIVATE_KEY, 256);
  if (envPublic && envPrivate) {
    return { publicKey: envPublic, privateKey: envPrivate, subject };
  }

  try {
    if (fs.existsSync(VAPID_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(VAPID_FILE, 'utf8')) as {
        publicKey?: string;
        privateKey?: string;
      };
      if (parsed.publicKey && parsed.privateKey) {
        return { publicKey: parsed.publicKey, privateKey: parsed.privateKey, subject };
      }
    }
  } catch (err) {
    console.warn('Could not read cached VAPID keys, regenerating:', err);
  }

  const generated = webpush.generateVAPIDKeys();
  try {
    fs.writeFileSync(
      VAPID_FILE,
      JSON.stringify({ publicKey: generated.publicKey, privateKey: generated.privateKey }, null, 2),
      { mode: 0o600 },
    );
  } catch (err) {
    console.warn('Could not persist generated VAPID keys:', err);
  }
  return { publicKey: generated.publicKey, privateKey: generated.privateKey, subject };
}

const vapidConfig = loadOrCreateVapidKeys();
webpush.setVapidDetails(vapidConfig.subject, vapidConfig.publicKey, vapidConfig.privateKey);

function loadPushSubscriptions(): Map<string, StoredPushRecord> {
  const map = new Map<string, StoredPushRecord>();
  try {
    if (fs.existsSync(SUBSCRIPTIONS_FILE)) {
      const raw = JSON.parse(fs.readFileSync(SUBSCRIPTIONS_FILE, 'utf8')) as unknown;
      if (Array.isArray(raw)) {
        for (const item of raw.slice(0, MAX_SUBSCRIPTIONS)) {
          const rec = item as StoredPushRecord;
          if (rec?.subscription?.endpoint && rec?.subscription?.keys?.p256dh && rec?.subscription?.keys?.auth) {
            map.set(rec.subscription.endpoint, rec);
          }
        }
      }
    }
  } catch (err) {
    console.warn('Could not load saved push subscriptions:', err);
  }
  return map;
}

const pushSubscriptions = loadPushSubscriptions();
const sentDoseAlerts = new Set<string>();

function persistPushSubscriptions(): void {
  try {
    const entries = Array.from(pushSubscriptions.values())
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_SUBSCRIPTIONS);
    fs.writeFileSync(SUBSCRIPTIONS_FILE, JSON.stringify(entries, null, 2), { mode: 0o600 });
  } catch (err) {
    console.warn('Could not persist push subscriptions:', err);
  }
}

function isValidPushSubscription(raw: unknown): raw is PushSubscriptionPayload {
  if (!raw || typeof raw !== 'object') return false;
  const sub = raw as Record<string, unknown>;
  if (typeof sub.endpoint !== 'string' || !sub.endpoint.startsWith('https://')) return false;
  if (sub.endpoint.length > 2048) return false;
  const keys = sub.keys as Record<string, unknown> | undefined;
  if (!keys || typeof keys !== 'object') return false;
  if (typeof keys.p256dh !== 'string' || keys.p256dh.length < 16 || keys.p256dh.length > 512) return false;
  if (typeof keys.auth !== 'string' || keys.auth.length < 8 || keys.auth.length > 256) return false;
  return true;
}

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function sanitizeSchedules(raw: unknown): ScheduledMedication[] {
  if (!Array.isArray(raw)) return [];
  const results: ScheduledMedication[] = [];
  for (const item of raw.slice(0, 25)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const rxId = sanitizeText(obj.rxId, 80);
    const medicationName = sanitizeText(obj.medicationName, 120);
    const dosage = sanitizeText(obj.dosage, 60);
    const startDate = typeof obj.startDate === 'string' && DATE_RE.test(obj.startDate) ? obj.startDate : '';
    const endDate = typeof obj.endDate === 'string' && DATE_RE.test(obj.endDate) ? obj.endDate : '';
    const rawTimes = Array.isArray(obj.times) ? obj.times : [];
    const times = Array.from(
      new Set(
        rawTimes
          .filter((t): t is string => typeof t === 'string' && TIME_RE.test(t))
          .slice(0, 8),
      ),
    );
    if (!rxId || !medicationName || times.length === 0) continue;
    results.push({
      rxId,
      medicationName,
      dosage,
      times,
      startDate,
      endDate,
      withFood: sanitizeText(obj.withFood, 40),
    });
  }
  return results;
}

function sanitizeTimezoneOffset(raw: unknown): number {
  const n = typeof raw === 'number' && Number.isFinite(raw) ? Math.round(raw) : 0;
  return Math.max(-840, Math.min(840, n));
}

function formatReadableTime(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 || 12;
  return `${hour12}:${mStr} ${suffix}`;
}

function getLocalClock(timezoneOffsetMinutes: number): { dateStr: string; timeStr: string } {
  // JS getTimezoneOffset() returns minutes behind UTC (e.g. UTC+0 Ghana = 0, UTC-5 = 300)
  const localMs = Date.now() - timezoneOffsetMinutes * 60_000;
  const d = new Date(localMs);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const min = String(d.getUTCMinutes()).padStart(2, '0');
  return { dateStr: `${yyyy}-${mm}-${dd}`, timeStr: `${hh}:${min}` };
}

async function sendWebPush(
  endpoint: string,
  subscription: PushSubscriptionPayload,
  payload: { title: string; body: string; url?: string; rxId?: string; tag?: string },
): Promise<boolean> {
  try {
    await webpush.sendNotification(subscription, JSON.stringify(payload), {
      TTL: 3600,
      urgency: 'high',
    });
    return true;
  } catch (err) {
    const statusCode =
      err && typeof err === 'object' && 'statusCode' in err
        ? Number((err as { statusCode?: number }).statusCode)
        : 0;
    if (statusCode === 404 || statusCode === 410) {
      pushSubscriptions.delete(endpoint);
      persistPushSubscriptions();
    } else {
      console.warn('Web Push delivery failed:', err instanceof Error ? err.message : String(err));
    }
    return false;
  }
}

let schedulerTimer: ReturnType<typeof setInterval> | null = null;

function startDoseReminderScheduler(): void {
  if (schedulerTimer) return;
  schedulerTimer = setInterval(() => {
    if (pushSubscriptions.size === 0) return;

    // Bound deduplication set size so long-running servers don't leak memory
    if (sentDoseAlerts.size > 5000) {
      sentDoseAlerts.clear();
    }

    for (const [endpoint, record] of pushSubscriptions.entries()) {
      if (!record.schedules || record.schedules.length === 0) continue;
      const { dateStr, timeStr } = getLocalClock(record.timezoneOffsetMinutes);

      for (const sched of record.schedules) {
        if (sched.startDate && dateStr < sched.startDate) continue;
        if (sched.endDate && dateStr > sched.endDate) continue;
        if (!sched.times.includes(timeStr)) continue;

        const alertKey = `${endpoint}|${sched.rxId}|${dateStr}|${timeStr}`;
        if (sentDoseAlerts.has(alertKey)) continue;
        sentDoseAlerts.add(alertKey);

        const foodNote =
          sched.withFood === 'with_food'
            ? ' (take with food)'
            : sched.withFood === 'empty_stomach'
              ? ' (empty stomach)'
              : sched.withFood === 'before_bed'
                ? ' (before bed)'
                : '';

        void sendWebPush(endpoint, record.subscription, {
          title: `Time for ${sched.medicationName}`,
          body: `${sched.dosage ? `${sched.dosage} · ` : ''}${formatReadableTime(timeStr)}${foodNote}. Tap to open your schedule.`,
          url: '/',
          rxId: sched.rxId,
          tag: `dose-${sched.rxId}-${dateStr}-${timeStr}`,
        });
      }
    }
  }, 30_000);
}

app.get('/api/push/public-key', (_req, res) => {
  res.json({ publicKey: vapidConfig.publicKey });
});

app.post('/api/push/subscribe', (req, res) => {
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  if (!isValidPushSubscription(body.subscription)) {
    res.status(400).json({ error: 'Invalid push subscription.' });
    return;
  }

  const uid = sanitizeText(body.uid, 128);
  if (!uid) {
    res.status(400).json({ error: 'Missing account identifier.' });
    return;
  }

  const endpoint = body.subscription.endpoint;
  const record: StoredPushRecord = {
    subscription: {
      endpoint,
      expirationTime:
        typeof body.subscription.expirationTime === 'number' ? body.subscription.expirationTime : null,
      keys: {
        p256dh: body.subscription.keys.p256dh,
        auth: body.subscription.keys.auth,
      },
    },
    uid,
    patientName: sanitizeText(body.patientName, 80),
    timezoneOffsetMinutes: sanitizeTimezoneOffset(body.timezoneOffsetMinutes),
    schedules: sanitizeSchedules(body.schedules),
    updatedAt: Date.now(),
  };

  pushSubscriptions.set(endpoint, record);
  if (pushSubscriptions.size > MAX_SUBSCRIPTIONS) {
    const oldestKey = Array.from(pushSubscriptions.entries()).sort(
      (a, b) => a[1].updatedAt - b[1].updatedAt,
    )[0]?.[0];
    if (oldestKey) pushSubscriptions.delete(oldestKey);
  }
  persistPushSubscriptions();
  res.json({ ok: true, scheduledCount: record.schedules.length });
});

app.post('/api/push/sync-schedules', (req, res) => {
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const uid = sanitizeText(body.uid, 128);
  const endpoint = sanitizeText(body.endpoint, 2048);
  if (!uid && !endpoint) {
    res.status(400).json({ error: 'Missing uid or endpoint.' });
    return;
  }

  const schedules = sanitizeSchedules(body.schedules);
  const timezoneOffsetMinutes = sanitizeTimezoneOffset(body.timezoneOffsetMinutes);
  let updated = 0;

  for (const [key, record] of pushSubscriptions.entries()) {
    if ((endpoint && key === endpoint) || (!endpoint && uid && record.uid === uid)) {
      record.schedules = schedules;
      record.timezoneOffsetMinutes = timezoneOffsetMinutes;
      record.updatedAt = Date.now();
      updated += 1;
    }
  }

  if (updated > 0) {
    persistPushSubscriptions();
  }
  res.json({ ok: true, updated, scheduledCount: schedules.length });
});

app.post('/api/push/unsubscribe', (req, res) => {
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const endpoint = sanitizeText(body.endpoint, 2048);
  if (!endpoint) {
    res.status(400).json({ error: 'Missing endpoint.' });
    return;
  }
  const removed = pushSubscriptions.delete(endpoint);
  if (removed) persistPushSubscriptions();
  res.json({ ok: true, removed });
});

app.post('/api/push/test', async (req, res) => {
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const endpoint = sanitizeText(body.endpoint, 2048);
  const uid = sanitizeText(body.uid, 128);

  const targets: StoredPushRecord[] = [];
  if (endpoint && pushSubscriptions.has(endpoint)) {
    const rec = pushSubscriptions.get(endpoint);
    if (rec) targets.push(rec);
  } else if (uid) {
    for (const rec of pushSubscriptions.values()) {
      if (rec.uid === uid) targets.push(rec);
    }
  }

  if (targets.length === 0) {
    res.status(404).json({
      error: 'No active push subscription found for this device yet. Tap "Turn On Reminders" first.',
    });
    return;
  }

  let delivered = 0;
  for (const rec of targets) {
    const ok = await sendWebPush(rec.subscription.endpoint, rec.subscription, {
      title: 'Pharmamate Test Alert',
      body: 'Real-time background reminders are working on this device.',
      url: '/',
      tag: 'pharmamate-test-alert',
    });
    if (ok) delivered += 1;
  }

  if (delivered === 0) {
    res.status(502).json({
      error: 'Could not deliver the test alert to this device. Please turn reminders off and back on.',
    });
    return;
  }
  res.json({ ok: true, delivered });
});

const DOWNLOADABLE_LOGOS = new Map<string, { file: string; downloadName: string; mime: string }>([
  [
    'emoji',
    {
      file: 'pharmamate-logo-emoji.png',
      downloadName: 'pharmamate-logo-emoji-transparent.png',
      mime: 'image/png',
    },
  ],
  [
    'emoji-white',
    {
      file: 'pharmamate-logo-emoji-white.png',
      downloadName: 'pharmamate-logo-emoji-white.png',
      mime: 'image/png',
    },
  ],
  [
    'app-icon',
    {
      file: 'pwa-512x512.png',
      downloadName: 'pharmamate-app-icon-512.png',
      mime: 'image/png',
    },
  ],
  [
    'svg',
    {
      file: 'icon.svg',
      downloadName: 'pharmamate-logo.svg',
      mime: 'image/svg+xml',
    },
  ],
]);

app.get('/api/download/logo/:variant', (req, res) => {
  const entry = DOWNLOADABLE_LOGOS.get(req.params.variant);
  if (!entry) {
    res.status(404).json({ error: 'Logo file not found.' });
    return;
  }
  const baseDir = IS_PROD ? path.resolve(__dirname, 'dist') : path.resolve(__dirname, 'public');
  const filePath = path.join(baseDir, entry.file);
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Logo file missing on server.' });
    return;
  }
  res.setHeader('Content-Type', entry.mime);
  res.setHeader('Content-Disposition', `attachment; filename="${entry.downloadName}"`);
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(filePath);
});

async function startServer() {
  const server = http.createServer(app);
  startDoseReminderScheduler();

  // Real-time bidirectional voice bridge for Gemini Live Health Assistant
  const wss = new WebSocketServer({ server, path: '/ws/live-assistant' });

  wss.on('connection', (clientWs: WebSocket) => {
    let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let isClosed = false;
    let initStarted = false;

    const sendJson = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === clientWs.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const cleanup = () => {
      if (isClosed) return;
      isClosed = true;
      try {
        liveSession?.close();
      } catch {
        // Ignore close errors
      }
      liveSession = null;
    };

    clientWs.on('message', async (rawData) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(rawData)) as Record<string, unknown>;
      } catch {
        return;
      }

      if (msg.type === 'stop') {
        cleanup();
        return;
      }

      if (msg.type === 'init') {
        if (initStarted) return;
        initStarted = true;

        if (!process.env.GEMINI_API_KEY) {
          sendJson({
            type: 'error',
            message: 'The live voice assistant is not configured yet. Please check Settings > Secrets.',
          });
          clientWs.close();
          return;
        }

        const patientName = sanitizeText(msg.patientName, 80);
        const medications = sanitizeMedications(msg.medications);
        const nearbyPlaces = sanitizeNearbyPlaces(msg.nearbyPlaces);
        const nearbyCenterLabel = sanitizeText(msg.nearbyCenterLabel, 100);
        const systemInstruction = buildHealthSystemInstruction(
          patientName,
          medications,
          true,
          nearbyPlaces,
          nearbyCenterLabel,
        );

        try {
          const session = await liveAi.live.connect({
            model: 'gemini-4-live',
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: 'Zephyr' },
                },
              },
              tools: [
                {
                  functionDeclarations: [
                    {
                      name: 'find_nearby_care',
                      description:
                        'Activates the live OpenStreetMap finder inside Pharmamate to locate real nearby pharmacies and/or hospitals (prompts the user for location permission if needed) and returns verified places with distance, address, opening hours, and phone numbers.',
                      parameters: {
                        type: Type.OBJECT,
                        properties: {
                          filter: {
                            type: Type.STRING,
                            enum: ['pharmacy', 'hospital', 'all'],
                            description: 'Type of facility to find.',
                          },
                          areaQuery: {
                            type: Type.STRING,
                            description:
                              'Optional neighborhood, city, or landmark name if the user asked about a specific area instead of around them.',
                          },
                        },
                        required: ['filter'],
                      },
                    },
                    {
                      name: 'end_call',
                      description:
                        'Ends the live voice call cleanly after Leticia says a brief, warm goodbye. Call this whenever the user asks to end/stop/hang up the call or clearly says goodbye.',
                      parameters: {
                        type: Type.OBJECT,
                        properties: {
                          reason: {
                            type: Type.STRING,
                            description: 'Short reason for ending the call (for example: user_goodbye).',
                          },
                        },
                      },
                    },
                  ],
                },
              ],
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              systemInstruction,
            },
            callbacks: {
              onopen: () => {
                if (!isClosed) {
                  sendJson({ type: 'ready' });
                }
              },
              onmessage: (serverMessage: LiveServerMessage) => {
                if (isClosed) return;
                const calls = serverMessage.toolCall?.functionCalls;
                if (Array.isArray(calls) && calls.length > 0) {
                  for (const call of calls) {
                    if (call.name === 'find_nearby_care' || call.name === 'end_call') {
                      sendJson({
                        type: 'toolCall',
                        id: call.id ?? `call_${Date.now()}`,
                        name: call.name,
                        args: call.args ?? {},
                      });
                    }
                  }
                }
                const content = serverMessage.serverContent;
                if (content?.inputTranscription?.text) {
                  sendJson({ type: 'inputTranscript', text: content.inputTranscription.text });
                }
                if (content?.outputTranscription?.text) {
                  sendJson({ type: 'outputTranscript', text: content.outputTranscription.text });
                }
                for (const part of content?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    sendJson({ type: 'audio', audio: part.inlineData.data });
                  }
                }
                if (content?.interrupted) {
                  sendJson({ type: 'interrupted' });
                }
                if (content?.turnComplete) {
                  sendJson({ type: 'turnComplete' });
                }
              },
              onerror: (err) => {
                console.error('Gemini Live error:', err);
                sendJson({
                  type: 'error',
                  message: 'Live voice connection had an issue. Please try again or use Type / Read.',
                });
              },
              onclose: () => {
                if (!isClosed) {
                  sendJson({ type: 'closed' });
                  cleanup();
                }
              },
            },
          });

          if (isClosed) {
            session.close();
            return;
          }
          liveSession = session;
          // Send a warm opening nudge so the assistant greets the patient clearly
          session.sendRealtimeInput({
            text: `Hello, I just started a live voice session. Please warmly greet me in one short friendly sentence as Leticia (pronounced luh-TEE-shuh) — you can say a gentle Akwaaba — and ask how I am feeling today.`,
          });
        } catch (err) {
          console.error('Failed to connect Gemini Live:', err);
          const { message } = extractGeminiError(err);
          sendJson({ type: 'error', message });
          cleanup();
        }
        return;
      }

      if (msg.type === 'toolResponse' && liveSession && !isClosed) {
        const callId = sanitizeText(msg.id, 128);
        const callName = sanitizeText(msg.name, 64) || 'find_nearby_care';
        const responseObj =
          msg.response && typeof msg.response === 'object'
            ? (msg.response as Record<string, unknown>)
            : { output: {} };
        try {
          liveSession.sendToolResponse({
            functionResponses: [
              {
                id: callId,
                name: callName,
                response: responseObj,
              },
            ],
          });
        } catch (err) {
          console.warn('Could not send toolResponse to Gemini Live:', err);
        }
        return;
      }

      if (msg.type === 'audio' && typeof msg.audio === 'string' && liveSession && !isClosed) {
        try {
          liveSession.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } catch {
          // Ignore transient send errors on teardown
        }
        return;
      }

      if (msg.type === 'text' && typeof msg.text === 'string' && liveSession && !isClosed) {
        const clean = sanitizeText(msg.text, 600);
        if (clean) {
          try {
            liveSession.sendRealtimeInput({ text: clean });
          } catch {
            // Ignore transient send errors on teardown
          }
        }
      }
    });

    clientWs.on('close', cleanup);
    clientWs.on('error', cleanup);
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    // Vite 8 injects a hardcoded port-24678 HMR WebSocket connect call even when
    // hmr: false and ws: false are set. Suppress only that dead connect call so
    // the browser console stays clean without affecting /ws/live-assistant or
    // /@vite/client exports (updateStyle, createHotContext, ErrorOverlay).
    app.get('/@vite/client', async (req, res, next) => {
      try {
        const result = await vite.transformRequest(req.url);
        if (!result) {
          next();
          return;
        }
        const patched = result.code
          .replace(
            /transport\.connect\(createHMRHandler\(handleMessage\)\);/g,
            '/* HMR WebSocket disabled in middlewareMode */',
          )
          .replace(
            /else throw new SendBeforeConnectError\("send was called before connect"\);/g,
            'else return;',
          );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(patched);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(
        express.static(distDir, {
          setHeaders: (res, filePath) => {
            const base = path.basename(filePath);
            if (
              base === 'index.html' ||
              base === 'sw.js' ||
              base === 'registerSW.js' ||
              base === 'manifest.webmanifest'
            ) {
              res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
              res.setHeader('Pragma', 'no-cache');
              res.setHeader('Expires', '0');
            }
          },
        }),
      );
      app.get('*', (_req, res) => {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Pharmamate server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
