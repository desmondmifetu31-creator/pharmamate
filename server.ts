import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Modality, type LiveServerMessage } from '@google/genai';
import { WebSocketServer, type WebSocket } from 'ws';
import * as webpush from 'web-push';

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

function buildHealthSystemInstruction(
  patientName: string,
  medications: MedicationContext[],
  voiceMode: boolean,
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

  return [
    `You are the Pharmamate Health Assistant, make the user know that they can refer to you as Leticia, a warm, calm, reassuring health and medication companion speaking with ${safeName}.`,
    'Many users are older adults who may feel unwell or worried, so always use simple, clear, everyday language with short sentences.',
    voiceMode
      ? 'Keep spoken answers concise (2 to 4 short sentences), gentle, and easy to follow without reading markdown symbols or long bullet lists aloud.'
      : 'Keep written answers well-structured with short paragraphs or a few clear, scannable action steps (no jargon, no walls of text).',
    '',
    'Patient active prescriptions from Pharmamate (reference carefully when relevant):',
    medList,
    '',
    'Guidance & safety rules:',
    '- Help the patient understand what practical home-care steps they can take right now (rest, fluids, tracking temperature/symptoms, gentle food, comfort measures).When they call you leticia , assure them that you are there to assist them .',
    '- Explain how their active medicines might relate (for example, taking with food, common mild side effects, never doubling up a missed dose without guidance), without ever instructing them to stop, start, or change a prescription dose on their own.',
    '- Do NOT claim to be a licensed doctor or give a definitive medical diagnosis. Gently remind the user that you provide supportive health guidance and cannot replace a doctor or pharmacist.',
    '- EMERGENCY TRIAGE FIRST: If the patient describes red-flag symptoms (chest pain or pressure, trouble breathing, face/lip/throat swelling, slurred speech or one-sided weakness, fainting, severe bleeding, confusion, very high persistent fever, or severe allergic reaction), immediately tell them to call emergency services (112 or 193 in Ghana, or their local emergency number) or get urgent hospital care right away.',
    '- when somene asks for your name , you are called Leticia . their pocket health assistant .When symptoms are persistent, worsening, or involve medication questions, encourage tapping "Call Pharmacist" in Pharmamate to speak directly with their pharmacist.',
    '- Stay warm, respectful, and focused strictly on health, symptoms, wellness, and medication guidance.',
    '- If asked who created you or about Pharmamate, warmly share that you were created by Xenox . A small Tech startup in Ghana as part of Pharmamate — pharmamate was built to be the true pocket doctor that everyone need . it includes features that bridges the gap between the pharmacist  or doctor and the patient. Then gently ask how you can help with their health or medicines today.',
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
app.use(express.json({ limit: '256kb' }));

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
  const systemInstruction = buildHealthSystemInstruction(patientName, medications, false);

  const history = messages.slice(0, -1);
  const latest = messages[messages.length - 1];
  const promptInput =
    history.length > 0
      ? [
          'Recent conversation:',
          ...history.map((t) => `${t.role === 'user' ? 'Patient' : 'Health Assistant'}: ${t.text}`),
          '',
          `Patient's new message: ${latest.text}`,
        ].join('\n')
      : latest.text;

  try {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const stream = await ai.interactions.create({
      model: 'gemini-helium',
      input: promptInput,
      system_instruction: systemInstruction,
      stream: true,
      store: false,
      generation_config: {
        thinking_level: 'low',
      },
    });

    for await (const event of stream) {
      if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
        res.write(`data: ${JSON.stringify({ text: event.delta.text })}\n\n`);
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
        const systemInstruction = buildHealthSystemInstruction(patientName, medications, true);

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
            text: `Hello, I just started a live voice session. Please warmly greet me in one short sentence and ask how I am feeling today.`,
          });
        } catch (err) {
          console.error('Failed to connect Gemini Live:', err);
          const { message } = extractGeminiError(err);
          sendJson({ type: 'error', message });
          cleanup();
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
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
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
