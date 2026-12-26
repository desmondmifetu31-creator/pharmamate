/**
 * Khaya AI (Ghana NLP) voice & translation client.
 *
 * Uses the unified https://api.khaya.ai v1 endpoints with native fetch (zero extra deps).
 * Config-driven so additional Ghanaian languages (Ga, Ewe, Fante, Dagbani, Hausa)
 * can be enabled by adding entries to LOCAL_LANGUAGES.
 */

export type LocalLanguageCode = 'twi';

export interface LocalLanguageConfig {
  code: LocalLanguageCode;
  label: string;
  nativeLabel: string;
  asrLanguage: string;
  ttsLanguage: string;
  translateToEng: string;
  translateFromEng: string;
  speakerId: string;
  greetingLocal: string;
}

export const LOCAL_LANGUAGES: Record<LocalLanguageCode, LocalLanguageConfig> = {
  twi: {
    code: 'twi',
    label: 'Twi',
    nativeLabel: 'Twi (Akan)',
    asrLanguage: 'twi',
    ttsLanguage: 'twi',
    translateToEng: 'twi-eng',
    translateFromEng: 'eng-twi',
    speakerId: 'female',
    greetingLocal: 'Akwaaba! Me din de Leticia. Kasa kyerɛ me sɛnea wo ho te.',
  },
};

export function isLocalLanguageCode(value: unknown): value is LocalLanguageCode {
  return typeof value === 'string' && value in LOCAL_LANGUAGES;
}

export function getKhayaApiKey(): string {
  return (process.env.KHAYA_API_KEY || '').trim();
}

export function isKhayaConfigured(): boolean {
  return getKhayaApiKey().length > 0;
}

export class KhayaApiError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.name = 'KhayaApiError';
    this.status = status;
  }
}

const KHAYA_BASE = 'https://api.khaya.ai';
const CACHE_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours
const CACHE_MAX_ENTRIES = 60;

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

const translationCache = new Map<string, CacheEntry<string>>();
const ttsCache = new Map<string, CacheEntry<{ audio: Buffer; contentType: string }>>();

function getCached<T>(map: Map<string, CacheEntry<T>>, key: string): T | null {
  const entry = map.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    map.delete(key);
    return null;
  }
  return entry.value;
}

function setCached<T>(map: Map<string, CacheEntry<T>>, key: string, value: T): void {
  if (map.size >= CACHE_MAX_ENTRIES) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) map.delete(oldestKey);
  }
  map.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, value });
}

function assertKhayaKey(): string {
  const key = getKhayaApiKey();
  if (!key) {
    throw new KhayaApiError(
      'Local language voice is not configured yet. Please add KHAYA_API_KEY to your environment.',
      503,
    );
  }
  return key;
}

function normalizeKhayaHttpError(status: number, bodyText: string, stage: string): KhayaApiError {
  if (status === 401 || status === 403) {
    return new KhayaApiError(
      'The local language voice key is invalid or unauthorized. Please check KHAYA_API_KEY.',
      401,
    );
  }
  if (status === 429) {
    return new KhayaApiError(
      'Local language voice is temporarily busy (rate limit reached). Please wait a few seconds and try again.',
      429,
    );
  }
  const snippet = bodyText.replace(/\s+/g, ' ').trim().slice(0, 180);
  return new KhayaApiError(
    `Khaya ${stage} request failed (${status})${snippet ? `: ${snippet}` : ''}.`,
    status >= 400 && status < 500 ? status : 502,
  );
}

/**
 * Translates text using Khaya AI Translation v1.
 * Verified live: endpoint returns a raw JSON string (e.g. `"Mepa wo kyɛw, wo ho te sɛn?"`).
 */
export async function khayaTranslate(text: string, langPair: string): Promise<string> {
  const clean = text.trim();
  if (!clean) return '';

  const cacheKey = `${langPair}::${clean.toLowerCase()}`;
  const cached = getCached(translationCache, cacheKey);
  if (cached !== null) return cached;

  const key = assertKhayaKey();
  const res = await fetch(`${KHAYA_BASE}/translate/v1/translate`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      in: clean,
      lang: langPair,
    }),
  });

  const rawBody = await res.text();
  if (!res.ok) {
    throw normalizeKhayaHttpError(res.status, rawBody, 'translation');
  }

  let translated = '';
  try {
    const parsed: unknown = JSON.parse(rawBody);
    if (typeof parsed === 'string') {
      translated = parsed.trim();
    } else if (parsed && typeof parsed === 'object') {
      const obj = parsed as Record<string, unknown>;
      const candidate = obj.translation ?? obj.out ?? obj.text ?? obj.result;
      if (typeof candidate === 'string') translated = candidate.trim();
    }
  } catch {
    translated = rawBody.trim();
  }

  if (!translated) {
    throw new KhayaApiError('Khaya translation returned an empty response.', 502);
  }

  setCached(translationCache, cacheKey, translated);
  return translated;
}

/**
 * Synthesizes natural Ghanaian speech (WAV) using Khaya AI TTS v1.
 * Verified live: returns 200 audio/wav (RIFF header).
 */
export async function khayaSynthesize(
  text: string,
  languageCode: LocalLanguageCode,
): Promise<{ audio: Buffer; contentType: string }> {
  const clean = text.trim();
  if (!clean) {
    throw new KhayaApiError('Cannot synthesize empty text.', 400);
  }

  const config = LOCAL_LANGUAGES[languageCode];
  const cacheKey = `${config.ttsLanguage}:${config.speakerId}::${clean}`;
  const cached = getCached(ttsCache, cacheKey);
  if (cached !== null) return cached;

  const key = assertKhayaKey();
  const res = await fetch(`${KHAYA_BASE}/tts/v1/synthesize`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      text: clean,
      language: config.ttsLanguage,
      speaker_id: config.speakerId,
      stream: false,
      format: 'wav',
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw normalizeKhayaHttpError(res.status, errText, 'text-to-speech');
  }

  const contentType = res.headers.get('content-type') || 'audio/wav';
  const audio = Buffer.from(await res.arrayBuffer());
  if (audio.length === 0) {
    throw new KhayaApiError('Khaya text-to-speech returned empty audio.', 502);
  }

  const result = { audio, contentType };
  setCached(ttsCache, cacheKey, result);
  return result;
}

/**
 * Transcribes spoken audio into text using Khaya AI ASR v1.
 * Accepts browser-recorded audio buffers (e.g. audio/webm, audio/ogg, audio/wav, audio/mp4).
 */
export async function khayaTranscribe(
  audioBuffer: Buffer,
  mimeType: string,
  languageCode: LocalLanguageCode,
): Promise<string> {
  if (!audioBuffer || audioBuffer.length === 0) {
    throw new KhayaApiError('No audio was received. Please try speaking again.', 400);
  }

  const key = assertKhayaKey();
  const config = LOCAL_LANGUAGES[languageCode];

  const baseMime = (mimeType || 'audio/webm').split(';')[0].trim().toLowerCase();
  const safeContentType =
    baseMime.startsWith('audio/') || baseMime.startsWith('video/')
      ? baseMime
      : 'application/octet-stream';

  const transcribeUrl = `${KHAYA_BASE}/asr/v1/transcribe?language=${encodeURIComponent(config.asrLanguage)}`;
  const res = await fetch(transcribeUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': safeContentType,
    },
    body: Uint8Array.from(audioBuffer),
  });

  const rawBody = await res.text();
  if (!res.ok) {
    throw normalizeKhayaHttpError(res.status, rawBody, 'speech recognition');
  }

  let transcript = '';
  try {
    const parsed: unknown = JSON.parse(rawBody);
    if (typeof parsed === 'string') {
      transcript = parsed.trim();
    } else if (parsed && typeof parsed === 'object') {
      const obj = parsed as Record<string, unknown>;
      const candidate = obj.text ?? obj.transcription ?? obj.transcript ?? obj.result;
      if (typeof candidate === 'string') transcript = candidate.trim();
    }
  } catch {
    transcript = rawBody.trim();
  }

  return transcript;
}
