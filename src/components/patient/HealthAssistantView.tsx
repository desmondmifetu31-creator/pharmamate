import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  MapPin,
  MessageSquareText,
  Mic,
  MicOff,
  Pill,
  RotateCcw,
  Search,
  Send,
  ShieldPlus,
  Square,
  Stethoscope,
  Volume2,
} from 'lucide-react';
import { type Prescription, type UserProfile } from '../../types/medication';
import { type CareFilter, type NearbyCareContext } from '../../types/nearbyCare';
import { FOOD_META, FREQUENCY_META } from '../../lib/schedule';
import { canSpeak, speakText, stopSpeaking } from '../../lib/accessibility';
import {
  formatDistance,
  lookupApproximateIpLocation,
  lookupAreaCoordinates,
  requestUserPosition,
  searchNearbyCarePlaces,
  serializeNearbyPlacesForAI,
} from '../../lib/nearbyCareService';
import { NearbyCareMap } from './NearbyCareMap';
import { LeticiaAvatar, type LeticiaMood } from './LeticiaAvatar';
import { LocalVoicePanel } from './LocalVoicePanel';

interface HealthAssistantViewProps {
  profile: UserProfile;
  prescriptions: Prescription[];
}

interface SourceLink {
  url: string;
  title: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  sources?: SourceLink[];
  searching?: boolean;
}

type AssistantMode = 'chat' | 'voice' | 'map';
type AssistantFocus = 'symptoms' | 'first_aid' | 'medicine_check' | 'research';
type VoiceState = 'idle' | 'connecting' | 'listening' | 'speaking';

const FOCUS_OPTIONS: {
  id: AssistantFocus;
  label: string;
  icon: typeof Stethoscope;
  placeholder: string;
  prompts: string[];
}[] = [
  {
    id: 'symptoms',
    label: 'Symptoms',
    icon: Stethoscope,
    placeholder: 'Describe how you feel...',
    prompts: [
      'I have a headache and feel feverish. What should I do right now?',
      'I have a sore throat and dry cough. How can I feel better safely?',
      'What warning signs mean I should go to the hospital right away?',
    ],
  },
  {
    id: 'first_aid',
    label: 'First Aid',
    icon: ShieldPlus,
    placeholder: 'What happened? (e.g., burn, cut, nosebleed)...',
    prompts: [
      'Someone just got a minor kitchen burn. Give me first-aid steps.',
      'What is the right first aid for a sudden nosebleed?',
      'Someone feels dizzy and faint from heat. What should I do?',
      'How do I clean and care for a small bleeding cut at home?',
    ],
  },
  {
    id: 'medicine_check',
    label: 'Medicines',
    icon: Pill,
    placeholder: 'Ask about your prescriptions or side effects...',
    prompts: [
      'I missed one of my medicine doses. What should I do?',
      'My stomach feels upset after taking my medicine.',
      'Can you explain how to take my active medicines safely?',
    ],
  },
  {
    id: 'research',
    label: 'Research',
    icon: Search,
    placeholder: 'Research any health topic, symptom, or treatment...',
    prompts: [
      'What do WHO and NHS recommend for managing high blood pressure naturally?',
      'What is the best home hydration plan for fever or diarrhea?',
      'Compare common causes of persistent tiredness and when to test.',
    ],
  },
];

function downsampleTo16k(samples: Float32Array, inputSampleRate: number): Float32Array {
  const targetRate = 16000;
  if (!inputSampleRate || inputSampleRate === targetRate) {
    return samples;
  }
  const ratio = inputSampleRate / targetRate;
  const newLength = Math.max(1, Math.round(samples.length / ratio));
  const result = new Float32Array(newLength);
  for (let i = 0; i < newLength; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(samples.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j++) {
      sum += samples[j];
      count++;
    }
    result[i] = count > 0 ? sum / count : samples[Math.min(start, samples.length - 1)] || 0;
  }
  return result;
}

function createSafeAudioContext(preferredRate: number): AudioContext {
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  try {
    return new Ctx({ sampleRate: preferredRate });
  } catch {
    return new Ctx();
  }
}

function float32ToPcm16Base64(samples: Float32Array): string {
  const pcm = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(pcm.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function pcm16Base64ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const pcm = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(pcm.length);
  for (let i = 0; i < pcm.length; i++) {
    float32[i] = pcm[i] / 32768;
  }
  return float32;
}

function renderSimpleText(text: string): string {
  return text.replace(/\*\*/g, '');
}

export function HealthAssistantView({
  profile,
  prescriptions,
}: HealthAssistantViewProps) {
  const [mode, setMode] = useState<AssistantMode>('voice');
  const [voiceLanguage, setVoiceLanguage] = useState<'en' | 'twi'>('en');
  const [focus, setFocus] = useState<AssistantFocus>('symptoms');
  const [nearbyContext, setNearbyContext] = useState<NearbyCareContext | null>(null);
  const [activeMapFilter, setActiveMapFilter] = useState<CareFilter>('all');
  const [mapStatusText, setMapStatusText] = useState<string | null>(null);
  const [showInlineMapInVoice, setShowInlineMapInVoice] = useState(false);
  const [showInlineMapInChat, setShowInlineMapInChat] = useState(false);
  const [locationFallbackNote, setLocationFallbackNote] = useState<string | null>(null);

  // Chat state
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const activeFocusOption =
    FOCUS_OPTIONS.find((opt) => opt.id === focus) ?? FOCUS_OPTIONS[0];

  // Live voice state
  const [voiceState, setVoiceState] = useState<VoiceState>('idle');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceTranscripts, setVoiceTranscripts] = useState<ChatMessage[]>([]);
  const [audioLevel, setAudioLevel] = useState<number>(0);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const inputAnalyserRef = useRef<AnalyserNode | null>(null);
  const outputAnalyserRef = useRef<AnalyserNode | null>(null);
  const levelRafRef = useRef<number | null>(null);
  const voiceStateRef = useRef<VoiceState>('idle');
  const ttsPulseTimerRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextStartTimeRef = useRef<number>(0);
  const liveActiveRef = useRef<boolean>(false);
  const sessionReadyRef = useRef<boolean>(false);
  const silentGainRef = useRef<GainNode | null>(null);
  const pendingEndCallRef = useRef<boolean>(false);
  const endCallTurnDoneRef = useRef<boolean>(false);
  const endCallTimerRef = useRef<number | null>(null);

  useEffect(() => {
    voiceStateRef.current = voiceState;
  }, [voiceState]);

  const medicationsPayload = useMemo(
    () =>
      prescriptions
        .filter((rx) => rx.status === 'active')
        .slice(0, 15)
        .map((rx) => ({
          name: rx.medicationName,
          dosage: rx.dosage,
          frequency: FREQUENCY_META[rx.frequency].label,
          withFood: FOOD_META[rx.withFood].label,
          instructions: rx.instructions,
        })),
    [prescriptions],
  );

  const clearPlaybackQueue = useCallback(() => {
    for (const source of activeSourcesRef.current) {
      try {
        source.stop();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    activeSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
  }, []);

  const stopVoiceSession = useCallback(() => {
    liveActiveRef.current = false;
    sessionReadyRef.current = false;
    pendingEndCallRef.current = false;
    endCallTurnDoneRef.current = false;
    if (endCallTimerRef.current !== null) {
      window.clearTimeout(endCallTimerRef.current);
      endCallTimerRef.current = null;
    }
    clearPlaybackQueue();

    try {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'stop' }));
      }
      wsRef.current?.close();
    } catch {
      // Ignore close errors
    }
    wsRef.current = null;

    try {
      processorRef.current?.disconnect();
    } catch {
      // Ignore disconnect errors
    }
    processorRef.current = null;

    try {
      silentGainRef.current?.disconnect();
    } catch {
      // Ignore disconnect errors
    }
    silentGainRef.current = null;

    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }

    if (levelRafRef.current !== null) {
      cancelAnimationFrame(levelRafRef.current);
      levelRafRef.current = null;
    }
    inputAnalyserRef.current = null;
    outputAnalyserRef.current = null;
    setAudioLevel(0);

    if (inputCtxRef.current) {
      void inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }

    if (outputCtxRef.current) {
      void outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }

    setVoiceState('idle');
  }, [clearPlaybackQueue]);

  useEffect(() => {
    return () => {
      if (ttsPulseTimerRef.current !== null) {
        window.clearInterval(ttsPulseTimerRef.current);
        ttsPulseTimerRef.current = null;
      }
      stopVoiceSession();
      stopSpeaking();
    };
  }, [stopVoiceSession]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, voiceTranscripts]);

  const appendTranscriptDelta = useCallback((role: 'user' | 'assistant', chunk: string) => {
    if (!chunk) return;
    setVoiceTranscripts((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === role) {
        const updated = [...prev];
        const merged = `${last.text}${chunk}`.replace(/\bLetica\b/gi, 'Leticia');
        updated[updated.length - 1] = { ...last, text: merged };
        return updated;
      }
      const cleaned = chunk.replace(/\bLetica\b/gi, 'Leticia');
      return [...prev, { id: `${role}_${Date.now()}_${prev.length}`, role, text: cleaned }];
    });
  }, []);

  const startVoiceSession = async () => {
    setVoiceError(null);
    stopSpeaking();
    setSpeakingId(null);
    setVoiceState('connecting');
    setVoiceTranscripts([]);
    sessionReadyRef.current = false;
    pendingEndCallRef.current = false;
    endCallTurnDoneRef.current = false;
    if (endCallTimerRef.current !== null) {
      window.clearTimeout(endCallTimerRef.current);
      endCallTimerRef.current = null;
    }

    // Create & unlock AudioContexts synchronously inside the tap gesture
    // so iOS Safari and mobile browsers allow voice playback after getUserMedia.
    let inputCtx: AudioContext;
    let outputCtx: AudioContext;
    try {
      inputCtx = createSafeAudioContext(16000);
      outputCtx = createSafeAudioContext(24000);
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      void inputCtx.resume().catch(() => {});
      void outputCtx.resume().catch(() => {});
    } catch (err) {
      console.error('AudioContext init failed:', err);
      setVoiceState('idle');
      setVoiceError('Voice audio is not supported in this browser. Please tap "Type / Read" instead.');
      return;
    }

    let micStream: MediaStream;
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('mediaDevices unavailable');
      }
      micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (err) {
      console.error('Microphone access failed:', err);
      try {
        void inputCtx.close();
        void outputCtx.close();
      } catch {
        // Ignore close errors
      }
      inputCtxRef.current = null;
      outputCtxRef.current = null;

      const errName = err instanceof DOMException ? err.name : '';
      setVoiceState('idle');
      if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setVoiceError(
          'No microphone was found on this device. Please connect one, or tap "Type / Read" to chat by text.',
        );
      } else {
        setVoiceError(
          'Microphone access was blocked. Please allow the microphone in your browser (or open the published link), or tap "Type / Read" to chat by text.',
        );
      }
      return;
    }

    streamRef.current = micStream;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws/live-assistant`);
    wsRef.current = ws;
    liveActiveRef.current = true;
    nextStartTimeRef.current = 0;

    void inputCtx.resume().catch(() => {});
    void outputCtx.resume().catch(() => {});

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          type: 'init',
          patientName: profile.displayName,
          medications: medicationsPayload,
          nearbyCenterLabel: nearbyContext?.centerLabel ?? '',
          nearbyPlaces: serializeNearbyPlacesForAI(nearbyContext?.places ?? []),
        }),
      );

      const source = inputCtx.createMediaStreamSource(micStream);
      const inputAnalyser = inputCtx.createAnalyser();
      inputAnalyser.fftSize = 256;
      inputAnalyser.smoothingTimeConstant = 0.65;
      inputAnalyserRef.current = inputAnalyser;

      const outputAnalyser = outputCtx.createAnalyser();
      outputAnalyser.fftSize = 256;
      outputAnalyser.smoothingTimeConstant = 0.52;
      outputAnalyser.connect(outputCtx.destination);
      outputAnalyserRef.current = outputAnalyser;

      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      const silentGain = inputCtx.createGain();
      silentGain.gain.value = 0;
      processorRef.current = processor;
      silentGainRef.current = silentGain;

      processor.onaudioprocess = (event) => {
        if (
          !liveActiveRef.current ||
          !sessionReadyRef.current ||
          !wsRef.current ||
          wsRef.current.readyState !== WebSocket.OPEN
        ) {
          return;
        }
        const channel = event.inputBuffer.getChannelData(0);
        const resampled = downsampleTo16k(channel, inputCtx.sampleRate);
        const base64 = float32ToPcm16Base64(resampled);
        wsRef.current.send(JSON.stringify({ type: 'audio', audio: base64 }));
      };

      source.connect(inputAnalyser);
      inputAnalyser.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(inputCtx.destination);

      // Drive Leticia's lip-sync & voice aura smoothly from real Web Audio amplitude
      const sampleBuf = new Uint8Array(128);
      const sampleLevels = () => {
        if (!liveActiveRef.current) return;
        const activeAnalyser =
          voiceStateRef.current === 'speaking'
            ? outputAnalyserRef.current
            : inputAnalyserRef.current;
        if (activeAnalyser) {
          activeAnalyser.getByteTimeDomainData(sampleBuf);
          let sumSq = 0;
          for (let i = 0; i < sampleBuf.length; i++) {
            const norm = (sampleBuf[i] - 128) / 128;
            sumSq += norm * norm;
          }
          const rms = Math.sqrt(sumSq / sampleBuf.length);
          const scaled = Math.min(1, Math.max(0, rms * 3.8));
          setAudioLevel((prev) => prev * 0.45 + scaled * 0.55);
        }
        levelRafRef.current = requestAnimationFrame(sampleLevels);
      };
      levelRafRef.current = requestAnimationFrame(sampleLevels);
    };

    ws.onmessage = (event) => {
      if (!liveActiveRef.current) return;
      let data: Record<string, unknown>;
      try {
        data = JSON.parse(String(event.data)) as Record<string, unknown>;
      } catch {
        return;
      }

      if (data.type === 'ready') {
        sessionReadyRef.current = true;
        setVoiceState('listening');
        return;
      }

      if (data.type === 'toolCall' && data.name === 'find_nearby_care') {
        const callId = typeof data.id === 'string' ? data.id : `call_${Date.now()}`;
        const rawArgs =
          data.args && typeof data.args === 'object'
            ? (data.args as { filter?: unknown; areaQuery?: unknown })
            : {};
        const reqFilter: CareFilter =
          rawArgs.filter === 'hospital'
            ? 'hospital'
            : rawArgs.filter === 'pharmacy'
              ? 'pharmacy'
              : 'all';
        const areaQuery = typeof rawArgs.areaQuery === 'string' ? rawArgs.areaQuery.trim() : '';

        void (async () => {
          const result = await executeFindNearbyCare({
            filter: reqFilter,
            areaQuery,
            targetView: 'voice',
          });
          if (!liveActiveRef.current || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
            return;
          }
          if (result.ok) {
            const top = result.context.places.slice(0, 6).map((p) => ({
              name: p.name,
              type: p.kind,
              distance: formatDistance(p.distanceKm),
              openNow: p.isOpenNow === true ? 'Open now' : p.isOpenNow === false ? 'Closed now' : 'Hours unknown',
              address: p.address,
              phone: p.phone || 'Not listed',
            }));
            wsRef.current.send(
              JSON.stringify({
                type: 'toolResponse',
                id: callId,
                name: 'find_nearby_care',
                response: {
                  output: {
                    center: result.context.centerLabel,
                    count: result.context.places.length,
                    nearestPlaces: top,
                    note:
                      top.length > 0
                        ? result.context.centerLabel.startsWith('Approx. area:')
                          ? 'GPS was blocked or unavailable, so the live map is showing approximate city-level results. Read back a couple of options warmly, clearly mention it is approximate, and let them know they can tap "Share Exact Location" or tell you their exact neighborhood.'
                          : 'The live map is now displayed on the user screen with pins and directions. Read back the closest options warmly and clearly.'
                        : 'No matching facilities were found within 6 km. Kindly ask if the user would like to try another neighborhood or broader search.',
                  },
                },
              }),
            );
          } else {
            wsRef.current.send(
              JSON.stringify({
                type: 'toolResponse',
                id: callId,
                name: 'find_nearby_care',
                response: {
                  output: {
                    error: result.message,
                  },
                },
              }),
            );
          }
        })();
        return;
      }

      if (data.type === 'toolCall' && data.name === 'end_call') {
        const callId = typeof data.id === 'string' ? data.id : `call_${Date.now()}`;
        pendingEndCallRef.current = true;
        endCallTurnDoneRef.current = false;
        if (endCallTimerRef.current !== null) {
          window.clearTimeout(endCallTimerRef.current);
        }
        // Fallback safety hangup in case final turnComplete or audio never arrives
        endCallTimerRef.current = window.setTimeout(() => {
          if (liveActiveRef.current) stopVoiceSession();
        }, 9000);
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(
            JSON.stringify({
              type: 'toolResponse',
              id: callId,
              name: 'end_call',
              response: {
                output: {
                  status: 'ending_call',
                  instruction:
                    'Say one warm, brief goodbye sentence (wish them good health and let them know you are always here when they need you). The app will hang up cleanly once you finish speaking.',
                },
              },
            }),
          );
        }
        return;
      }

      if (data.type === 'inputTranscript' && typeof data.text === 'string') {
        appendTranscriptDelta('user', data.text);
        return;
      }

      if (data.type === 'outputTranscript' && typeof data.text === 'string') {
        appendTranscriptDelta('assistant', data.text);
        return;
      }

      if (data.type === 'audio' && typeof data.audio === 'string' && outputCtxRef.current) {
        const ctx = outputCtxRef.current;
        try {
          const float32 = pcm16Base64ToFloat32(data.audio);
          const buffer = ctx.createBuffer(1, float32.length, 24000);
          buffer.getChannelData(0).set(float32);

          const sourceNode = ctx.createBufferSource();
          sourceNode.buffer = buffer;
          if (outputAnalyserRef.current) {
            sourceNode.connect(outputAnalyserRef.current);
          } else {
            sourceNode.connect(ctx.destination);
          }

          const startAt = Math.max(ctx.currentTime + 0.02, nextStartTimeRef.current);
          nextStartTimeRef.current = startAt + buffer.duration;
          activeSourcesRef.current.add(sourceNode);
          setVoiceState('speaking');

          sourceNode.onended = () => {
            activeSourcesRef.current.delete(sourceNode);
            if (activeSourcesRef.current.size === 0 && liveActiveRef.current) {
              if (pendingEndCallRef.current && endCallTurnDoneRef.current) {
                if (endCallTimerRef.current !== null) {
                  window.clearTimeout(endCallTimerRef.current);
                }
                endCallTimerRef.current = window.setTimeout(() => {
                  if (liveActiveRef.current) stopVoiceSession();
                }, 400);
              } else {
                setVoiceState('listening');
              }
            }
          };
          sourceNode.start(startAt);
        } catch {
          // Ignore malformed audio chunk
        }
        return;
      }

      if (data.type === 'turnComplete') {
        if (pendingEndCallRef.current) {
          endCallTurnDoneRef.current = true;
          if (activeSourcesRef.current.size === 0) {
            if (endCallTimerRef.current !== null) {
              window.clearTimeout(endCallTimerRef.current);
            }
            endCallTimerRef.current = window.setTimeout(() => {
              if (liveActiveRef.current) stopVoiceSession();
            }, 450);
          }
        }
        return;
      }

      if (data.type === 'interrupted') {
        clearPlaybackQueue();
        if (liveActiveRef.current) setVoiceState('listening');
        return;
      }

      if (data.type === 'error') {
        setVoiceError(
          typeof data.message === 'string'
            ? data.message
            : 'Live voice could not start. Please try "Type / Read" instead.',
        );
        stopVoiceSession();
        return;
      }

      if (data.type === 'closed') {
        stopVoiceSession();
      }
    };

    ws.onerror = () => {
      if (liveActiveRef.current) {
        setVoiceError('Connection interrupted. Please try again or switch to "Type / Read".');
        stopVoiceSession();
      }
    };

    ws.onclose = () => {
      if (liveActiveRef.current) {
        stopVoiceSession();
      }
    };
  };

  const executeFindNearbyCare = useCallback(
    async (params: {
      filter: CareFilter;
      areaQuery?: string;
      targetView: 'voice' | 'chat';
    }): Promise<
      | { ok: true; context: NearbyCareContext }
      | { ok: false; message: string }
    > => {
      setActiveMapFilter(params.filter);
      const areaClean = (params.areaQuery ?? '').trim();
      const targetLabel =
        params.filter === 'hospital'
          ? 'hospitals'
          : params.filter === 'pharmacy'
            ? 'pharmacies'
            : 'pharmacies and hospitals';

      let lat: number;
      let lng: number;
      let centerLabel: string;

      if (areaClean) {
        setLocationFallbackNote(null);
        setMapStatusText(`Looking up ${areaClean}...`);
        try {
          const found = await lookupAreaCoordinates(areaClean);
          if (!found) {
            setMapStatusText(null);
            return {
              ok: false,
              message: `I could not find "${areaClean}" on the map. Please try a fuller area or city name (for example, "East Legon, Accra").`,
            };
          }
          lat = found.lat;
          lng = found.lng;
          centerLabel = found.label;
        } catch (err) {
          setMapStatusText(null);
          return {
            ok: false,
            message:
              err instanceof Error
                ? err.message
                : `I could not look up "${areaClean}" right now. Please try again.`,
          };
        }
      } else {
        setMapStatusText(`Please tap Allow if asked for location to find nearby ${targetLabel}...`);
        const pos = await requestUserPosition();
        if (pos.ok) {
          lat = pos.lat;
          lng = pos.lng;
          centerLabel = 'Your current location';
          setLocationFallbackNote(null);
        } else {
          // GPS was blocked, timed out, or requires a direct tap on mobile Safari:
          // try free city-level approximate lookup so Leticia can still help immediately
          setMapStatusText('GPS unavailable — checking approximate area...');
          const approx = await lookupApproximateIpLocation();
          if (approx) {
            lat = approx.lat;
            lng = approx.lng;
            centerLabel = approx.label;
            setLocationFallbackNote(
              pos.reason === 'denied'
                ? `Using your approximate area (${approx.label.replace(/^Approx\. area:\s*/i, '')}) because browser location permission was blocked.`
                : `Using your approximate area (${approx.label.replace(/^Approx\. area:\s*/i, '')}) because GPS did not respond yet.`,
            );
          } else {
            setMapStatusText(null);
            setLocationFallbackNote(
              'Tap below to share your exact location, or tell Leticia your neighborhood (for example, "East Legon, Accra").',
            );
            return {
              ok: false,
              message:
                pos.reason === 'denied'
                  ? 'Location permission is blocked in this browser. Tap "Share Exact Location" below (or enable Location in your browser settings), or simply tell me your neighborhood or city such as "pharmacies in East Legon".'
                  : 'I could not get your GPS location right now. Tap "Share Exact Location" below, or tell me your neighborhood or city name and I will pull up the map for you.',
            };
          }
        }
      }

      setMapStatusText(`Finding real ${targetLabel} near ${centerLabel}...`);
      try {
        const ctx = await searchNearbyCarePlaces({
          lat,
          lng,
          filter: params.filter,
          centerLabel,
        });
        setNearbyContext(ctx);
        if (params.targetView === 'voice') setShowInlineMapInVoice(true);
        if (params.targetView === 'chat') setShowInlineMapInChat(true);
        setMapStatusText(null);
        return { ok: true, context: ctx };
      } catch (err) {
        setMapStatusText(null);
        return {
          ok: false,
          message:
            err instanceof Error
              ? err.message
              : 'I had trouble loading nearby locations right now. Please try again.',
        };
      }
    },
    [],
  );

  const sendChatMessage = async (
    rawText: string,
    opts?: { skipNearbyAction?: boolean; overrideContext?: NearbyCareContext | null; existingHistory?: ChatMessage[]; reuseAssistantId?: string },
  ) => {
    const clean = rawText.trim();
    if (!clean || (streaming && !opts?.skipNearbyAction)) return;
    setChatError(null);
    stopSpeaking();
    setSpeakingId(null);

    const activeContext = opts?.overrideContext !== undefined ? opts.overrideContext : nearbyContext;
    const assistantId = opts?.reuseAssistantId ?? `a_${Date.now()}`;
    const nextHistory = opts?.existingHistory ?? [
      ...messages,
      { id: `u_${Date.now()}`, role: 'user' as const, text: clean },
    ];

    if (!opts?.reuseAssistantId) {
      setMessages([...nextHistory, { id: assistantId, role: 'assistant', text: '' }]);
      setInputText('');
    }
    setStreaming(true);

    let triggeredNearbyAction: { filter: CareFilter; areaQuery: string } | null = null;

    try {
      const response = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patientName: profile.displayName,
          medications: medicationsPayload,
          nearbyCenterLabel: activeContext?.centerLabel ?? '',
          nearbyPlaces: serializeNearbyPlacesForAI(activeContext?.places ?? []),
          skipNearbyAction: Boolean(opts?.skipNearbyAction),
          focus,
          messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
        }),
      });

      if (!response.ok) {
        let errorMsg = 'Unable to reach Leticia right now.';
        try {
          const json = (await response.json()) as { error?: string };
          if (json.error) errorMsg = json.error;
        } catch {
          // Use fallback
        }
        setMessages((prev) => prev.filter((m) => m.id !== assistantId));
        setChatError(errorMsg);
        return;
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('Missing stream reader');
      }

      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() ?? '';

        for (const ev of events) {
          const line = ev.trim();
          if (!line.startsWith('data:')) continue;
          const payloadStr = line.slice(5).trim();
          if (!payloadStr) continue;
          let payload: {
            text?: string;
            error?: string;
            done?: boolean;
            status?: string;
            sources?: SourceLink[];
            action?: string;
            filter?: string;
            areaQuery?: string;
          };
          try {
            payload = JSON.parse(payloadStr) as typeof payload;
          } catch {
            continue;
          }
          if (payload.action === 'find_nearby') {
            triggeredNearbyAction = {
              filter:
                payload.filter === 'hospital'
                  ? 'hospital'
                  : payload.filter === 'pharmacy'
                    ? 'pharmacy'
                    : 'all',
              areaQuery: typeof payload.areaQuery === 'string' ? payload.areaQuery : '',
            };
            continue;
          }
          if (payload.error) {
            setChatError(payload.error);
          }
          if (payload.status === 'searching') {
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, searching: true } : m)),
            );
          }
          if (payload.text) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, searching: false, text: `${m.text}${payload.text}` }
                  : m,
              ),
            );
          }
          if (Array.isArray(payload.sources) && payload.sources.length > 0) {
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, sources: payload.sources } : m)),
            );
          }
        }
      }

      if (triggeredNearbyAction) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  searching: true,
                  text: triggeredNearbyAction?.areaQuery
                    ? `Pulling up the live map for ${triggeredNearbyAction.areaQuery}...`
                    : 'Checking your location — please tap Allow if your browser asks...',
                }
              : m,
          ),
        );
        const mapResult = await executeFindNearbyCare({
          filter: triggeredNearbyAction.filter,
          areaQuery: triggeredNearbyAction.areaQuery,
          targetView: 'chat',
        });

        if (mapResult.ok) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, searching: false, text: '' } : m,
            ),
          );
          await sendChatMessage(clean, {
            skipNearbyAction: true,
            overrideContext: mapResult.context,
            existingHistory: nextHistory,
            reuseAssistantId: assistantId,
          });
          return;
        } else {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? { ...m, searching: false, text: mapResult.message }
                : m,
            ),
          );
        }
      }
    } catch {
      setMessages((prev) => prev.filter((m) => m.id !== assistantId || m.text.length > 0));
      setChatError('Connection failed. Please try again or call your pharmacist.');
    } finally {
      if (!triggeredNearbyAction) {
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, searching: false } : m)),
        );
        setStreaming(false);
      } else {
        setStreaming(false);
      }
    }
  };

  const handleChatSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendChatMessage(inputText);
  };

  const stopTtsPulse = useCallback(() => {
    if (ttsPulseTimerRef.current !== null) {
      window.clearInterval(ttsPulseTimerRef.current);
      ttsPulseTimerRef.current = null;
    }
    setAudioLevel(0);
  }, []);

  const handleToggleSpeak = (msg: ChatMessage) => {
    if (speakingId === msg.id) {
      stopSpeaking();
      stopTtsPulse();
      setSpeakingId(null);
      return;
    }
    stopTtsPulse();
    setSpeakingId(msg.id);
    const startCadence = () => {
      if (ttsPulseTimerRef.current !== null) return;
      ttsPulseTimerRef.current = window.setInterval(() => {
        setAudioLevel(0.22 + Math.random() * 0.58);
      }, 115);
    };
    speakText(renderSimpleText(msg.text), {
      onStart: startCadence,
      onBoundary: () => setAudioLevel(0.55 + Math.random() * 0.4),
      onEnd: () => {
        stopTtsPulse();
        setSpeakingId(null);
      },
    });
  };

  const handleModeSwitch = (nextMode: AssistantMode) => {
    if (nextMode === mode) return;
    if (mode === 'voice') stopVoiceSession();
    stopSpeaking();
    stopTtsPulse();
    setSpeakingId(null);
    setMode(nextMode);
  };

  const voiceMood: LeticiaMood =
    voiceState === 'speaking'
      ? 'speaking'
      : voiceState === 'listening'
        ? 'listening'
        : voiceState === 'connecting'
          ? 'connecting'
          : 'idle';

  const chatMood: LeticiaMood = speakingId
    ? 'speaking'
    : streaming
      ? 'thinking'
      : 'idle';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
          Ask Leticia
        </h1>
        <p className="text-sm sm:text-base text-[#475569] mt-0.5">
          First aid, live health research, nearby pharmacies &amp; hospitals, and medication advice.
        </p>
      </div>

      {/* Clear Safety Disclaimer */}
      <div className="bg-[#FFFBEB] border-2 border-[#FDE68A] rounded-2xl px-4 py-3 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" />
        <p className="text-sm text-[#78350F] leading-relaxed">
          For supportive health guidance only — not a replacement for a doctor. For emergencies like
          chest pain, trouble breathing, or severe swelling, call{' '}
          <a href="tel:112" className="font-bold underline">
            112
          </a>{' '}
          or{' '}
          <a href="tel:193" className="font-bold underline">
            193
          </a>{' '}
          right away.
        </p>
      </div>

      {/* Simple Mode Switcher: Talk Live vs Type / Read vs Nearby Map */}
      <div className="grid grid-cols-3 gap-1.5 sm:gap-2 p-1.5 bg-white border-2 border-[#E2E8F0] rounded-2xl">
        <button
          type="button"
          onClick={() => handleModeSwitch('voice')}
          className={`h-12 sm:h-13 inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl text-xs sm:text-base font-semibold transition-colors cursor-pointer ${
            mode === 'voice'
              ? 'bg-[#DCFCE7] text-[#15803D]'
              : 'text-[#475569] hover:bg-[#F8FAFC]'
          }`}
        >
          <Mic className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
          <span className="truncate">Talk Live</span>
        </button>

        <button
          type="button"
          onClick={() => handleModeSwitch('chat')}
          className={`h-12 sm:h-13 inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl text-xs sm:text-base font-semibold transition-colors cursor-pointer ${
            mode === 'chat'
              ? 'bg-[#F0FDFA] text-[#0F766E]'
              : 'text-[#475569] hover:bg-[#F8FAFC]'
          }`}
        >
          <MessageSquareText className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
          <span className="truncate">Type / Read</span>
        </button>

        <button
          type="button"
          onClick={() => handleModeSwitch('map')}
          className={`h-12 sm:h-13 inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl text-xs sm:text-base font-semibold transition-colors cursor-pointer ${
            mode === 'map'
              ? 'bg-[#E0F2FE] text-[#0369A1]'
              : 'text-[#475569] hover:bg-[#F8FAFC]'
          }`}
        >
          <MapPin className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
          <span className="truncate">Nearby Map</span>
        </button>
      </div>

      {/* Nearby Pharmacies & Hospitals Free OpenStreetMap Mode */}
      {mode === 'map' && (
        <NearbyCareMap
          initialContext={nearbyContext}
          initialFilter={activeMapFilter}
          onContextUpdated={setNearbyContext}
          onAskLeticiaAboutPlaces={() => {
            handleModeSwitch('chat');
            setShowInlineMapInChat(true);
            void sendChatMessage(
              'Which nearby pharmacies and hospitals from my map are closest and open right now? Please share the best options with addresses and phone numbers.',
              { skipNearbyAction: true },
            );
          }}
        />
      )}

      {/* Live Voice Companion Mode */}
      {mode === 'voice' && (
        <section className="bg-white border-2 border-[#E2E8F0] rounded-2xl sm:rounded-3xl p-4 sm:p-8 space-y-5 sm:space-y-6">
          {/* Voice Language Switcher: English (Live) vs Twi (Khaya AI) */}
          <div className="flex justify-center">
            <div className="inline-flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-xl border border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => {
                  if (voiceLanguage !== 'en') setVoiceLanguage('en');
                }}
                className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                  voiceLanguage === 'en'
                    ? 'bg-white text-[#0F172A] shadow-sm'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                English (Live)
              </button>
              <button
                type="button"
                onClick={() => {
                  if (voiceLanguage !== 'twi') {
                    stopVoiceSession();
                    setVoiceLanguage('twi');
                  }
                }}
                className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                  voiceLanguage === 'twi'
                    ? 'bg-white text-[#0F766E] shadow-sm'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Twi (Akan)
              </button>
            </div>
          </div>

          {voiceLanguage === 'twi' ? (
            <LocalVoicePanel
              language="twi"
              patientName={profile.displayName || ''}
              medications={medicationsPayload}
              nearbyPlaces={nearbyContext ? serializeNearbyPlacesForAI(nearbyContext.places) : []}
              nearbyCenterLabel={nearbyContext?.centerLabel || ''}
            />
          ) : (
            <>
              <div className="flex flex-col items-center text-center space-y-4 sm:space-y-5">
                <LeticiaAvatar mood={voiceMood} level={audioLevel} size="lg" />

                <div className="space-y-1">
                  <h2 className="font-display text-2xl font-bold text-[#0F172A]">
                    {voiceState === 'idle' && 'Akwaaba — talk with Leticia'}
                    {voiceState === 'connecting' && 'Connecting with Leticia...'}
                    {voiceState === 'listening' && 'Leticia is listening...'}
                    {voiceState === 'speaking' && 'Leticia is speaking'}
                  </h2>
                  <p className="text-base text-[#475569] max-w-md mx-auto">
                    {voiceState === 'idle'
                      ? `Tap the button below and tell me how you are feeling. I can see your ${medicationsPayload.length} active ${medicationsPayload.length === 1 ? 'medicine' : 'medicines'}.`
                      : 'Speak normally. You can interrupt anytime to ask another question.'}
                  </p>
                </div>

                {voiceState === 'idle' ? (
                  <button
                    type="button"
                    onClick={() => void startVoiceSession()}
                    className="w-full max-w-sm h-16 inline-flex items-center justify-center gap-3 rounded-2xl bg-[#15803D] hover:bg-[#166534] text-white text-xl font-bold transition-colors cursor-pointer"
                  >
                    <Mic className="w-6 h-6" />
                    <span>Start Talking</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopVoiceSession}
                    className="w-full max-w-sm h-16 inline-flex items-center justify-center gap-3 rounded-2xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xl font-bold transition-colors cursor-pointer"
                  >
                    <MicOff className="w-6 h-6" />
                    <span>End Talk</span>
                  </button>
                )}
              </div>

              {voiceError && (
                <div
                  role="alert"
                  className="bg-red-50 border border-red-200 rounded-2xl px-4 py-3 text-sm font-medium text-[#B91C1C] text-center"
                >
                  {voiceError}
                </div>
              )}

              {mapStatusText && (
                <div className="bg-[#E0F2FE] border border-[#7DD3FC] rounded-2xl px-4 py-3 text-sm font-medium text-[#0369A1] text-center">
                  {mapStatusText}
                </div>
              )}

              {locationFallbackNote && (
                <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-2xl px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-center sm:text-left">
                  <p className="text-xs sm:text-sm text-[#78350F]">{locationFallbackNote}</p>
                  <button
                    type="button"
                    onClick={() =>
                      void executeFindNearbyCare({ filter: activeMapFilter, targetView: 'voice' })
                    }
                    className="h-9 px-3.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold whitespace-nowrap cursor-pointer shrink-0 inline-flex items-center gap-1.5"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Share Exact Location</span>
                  </button>
                </div>
              )}

              {showInlineMapInVoice && nearbyContext && (
                <div className="pt-4 border-t-2 border-[#E2E8F0]">
                  <NearbyCareMap
                    embedded
                    initialContext={nearbyContext}
                    initialFilter={activeMapFilter}
                    onContextUpdated={setNearbyContext}
                    onExpandMap={() => handleModeSwitch('map')}
                  />
                </div>
              )}

              {voiceTranscripts.length > 0 && (
                <div className="pt-5 border-t-2 border-[#E2E8F0] space-y-3 max-h-72 overflow-y-auto">
                  <p className="text-xs font-semibold text-[#64748B] uppercase tracking-wide">
                    Live Captions
                  </p>
                  {voiceTranscripts.map((item) => (
                    <div
                      key={item.id}
                      className={`rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3 text-sm sm:text-base leading-relaxed ${
                        item.role === 'user'
                          ? 'bg-[#F1F5F9] text-[#0F172A] ml-2 sm:ml-6'
                          : 'bg-[#F0FDFA] border border-[#99F6E4] text-[#0F172A] mr-2 sm:mr-6'
                      }`}
                    >
                      <p className="text-xs font-bold mb-0.5 text-[#475569]">
                        {item.role === 'user' ? 'You' : 'Leticia'}
                      </p>
                      <p>{item.text}</p>
                    </div>
                  ))}
                  <div ref={chatEndRef} />
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* Streaming Text Chat Mode */}
      {mode === 'chat' && (
        <section className="bg-white border-2 border-[#E2E8F0] rounded-2xl sm:rounded-3xl overflow-hidden flex flex-col min-h-[360px] sm:min-h-[420px]">
          <div className="px-3.5 sm:px-5 py-3 border-b border-[#E2E8F0] space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <LeticiaAvatar mood={chatMood} level={audioLevel} size="sm" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#0F172A] leading-tight">Leticia</p>
                  <p className="text-xs text-[#475569] truncate">
                    {medicationsPayload.length} active{' '}
                    {medicationsPayload.length === 1 ? 'medicine' : 'medicines'} · Live medical search
                    {nearbyContext && nearbyContext.places.length > 0
                      ? ` · ${nearbyContext.places.length} nearby`
                      : ''}
                  </p>
                </div>
              </div>
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    stopSpeaking();
                    setSpeakingId(null);
                    setMessages([]);
                    setChatError(null);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#0F766E] hover:underline cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>New Chat</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {FOCUS_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = focus === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFocus(opt.id)}
                    className={`h-9 px-3 inline-flex items-center gap-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                      active
                        ? 'bg-[#0F766E] text-white'
                        : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => handleModeSwitch('map')}
                className="h-9 px-3 inline-flex items-center gap-1.5 rounded-full text-xs font-semibold whitespace-nowrap bg-[#E0F2FE] text-[#0369A1] hover:bg-[#BAE6FD] transition-colors cursor-pointer shrink-0"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>{nearbyContext ? 'Show Map' : 'Find Nearby'}</span>
              </button>
            </div>
          </div>

          <div className="flex-1 p-3.5 sm:p-6 space-y-3.5 sm:space-y-4 overflow-y-auto max-h-[52dvh] sm:max-h-[480px]">
            {messages.length === 0 ? (
              <div className="space-y-3.5 sm:space-y-4">
                <p className="text-base sm:text-lg font-bold text-[#0F172A]">
                  {focus === 'first_aid'
                    ? 'Tell Leticia what happened for step-by-step first aid.'
                    : focus === 'research'
                      ? 'Ask Leticia to research a health topic from trusted sources.'
                      : focus === 'medicine_check'
                        ? 'Ask about your active prescriptions, timing, or side effects.'
                        : 'How are you feeling today? Tap a question or type below.'}
                </p>
                <div className="grid grid-cols-1 gap-2.5">
                  {activeFocusOption.prompts.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => void sendChatMessage(q)}
                      disabled={streaming}
                      className="text-left px-4 py-3.5 sm:px-5 sm:py-4 rounded-2xl bg-[#F8FAFC] hover:bg-[#F0FDFA] border-2 border-[#E2E8F0] hover:border-[#0F766E] text-sm sm:text-base font-medium text-[#0F172A] transition-colors cursor-pointer"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-2xl px-4 py-3 sm:px-5 sm:py-4 space-y-1.5 sm:space-y-2 ${
                    msg.role === 'user'
                      ? 'bg-[#DCFCE7] text-[#14532D] ml-2 sm:ml-12'
                      : 'bg-[#F8FAFC] border-2 border-[#E2E8F0] text-[#0F172A] mr-1 sm:mr-8'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {msg.role === 'assistant' && (
                      <LeticiaAvatar
                        mood={speakingId === msg.id ? 'speaking' : msg.searching ? 'thinking' : 'idle'}
                        level={speakingId === msg.id ? audioLevel : 0}
                        size="xs"
                      />
                    )}
                    <p className="text-xs font-bold uppercase tracking-wide text-[#475569]">
                      {msg.role === 'user' ? 'You' : 'Leticia'}
                    </p>
                  </div>
                  <p className="text-base sm:text-lg leading-relaxed whitespace-pre-wrap">
                    {msg.text
                      ? renderSimpleText(msg.text)
                      : msg.searching
                        ? 'Searching trusted medical sources...'
                        : streaming
                          ? 'Thinking...'
                          : ''}
                  </p>
                  {msg.role === 'assistant' && msg.sources && msg.sources.length > 0 && (
                    <div className="pt-2 border-t border-[#E2E8F0] space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                        Sources
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {msg.sources.map((src) => (
                          <a
                            key={src.url}
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-[#CBD5E1] hover:border-[#0F766E] text-xs font-medium text-[#0F766E] transition-colors"
                          >
                            <span className="truncate max-w-[180px]">{src.title}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                  {msg.role === 'assistant' && msg.text && (
                    <div className="pt-1 flex flex-wrap items-center gap-3">
                      {canSpeak() && (
                        <button
                          type="button"
                          onClick={() => handleToggleSpeak(msg)}
                          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F766E] hover:underline cursor-pointer"
                        >
                          {speakingId === msg.id ? (
                            <Square className="w-4 h-4" />
                          ) : (
                            <Volume2 className="w-4 h-4" />
                          )}
                          <span>{speakingId === msg.id ? 'Stop reading' : 'Read Aloud'}</span>
                        </button>
                      )}
                      {/\b(pharmac|hospital|clinic|nearby map)\b/i.test(msg.text) && (
                        <button
                          type="button"
                          onClick={() => handleModeSwitch('map')}
                          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0369A1] hover:underline cursor-pointer"
                        >
                          <MapPin className="w-4 h-4" />
                          <span>Open Nearby Map</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
            {locationFallbackNote && (
              <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-2xl px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-2.5">
                <p className="text-xs sm:text-sm text-[#78350F]">{locationFallbackNote}</p>
                <button
                  type="button"
                  onClick={() =>
                    void executeFindNearbyCare({ filter: activeMapFilter, targetView: 'chat' }).then(
                      (res) => {
                        if (res.ok) setShowInlineMapInChat(true);
                      },
                    )
                  }
                  className="h-9 px-3.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold whitespace-nowrap cursor-pointer shrink-0 inline-flex items-center gap-1.5"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>Share Exact Location</span>
                </button>
              </div>
            )}
            {showInlineMapInChat && nearbyContext && (
              <div className="pt-2">
                <NearbyCareMap
                  embedded
                  initialContext={nearbyContext}
                  initialFilter={activeMapFilter}
                  onContextUpdated={setNearbyContext}
                  onExpandMap={() => handleModeSwitch('map')}
                />
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {chatError && (
            <div
              role="alert"
              className="mx-5 mb-3 bg-red-50 border border-red-200 rounded-xl px-4 py-2.5 text-sm font-medium text-[#B91C1C]"
            >
              {chatError}
            </div>
          )}

          <form
            onSubmit={handleChatSubmit}
            className="p-3 sm:p-4 border-t-2 border-[#E2E8F0] bg-[#F8FAFC] flex items-center gap-2"
          >
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              disabled={streaming}
              maxLength={1200}
              placeholder={activeFocusOption.placeholder}
              aria-label="Ask Leticia"
              className="flex-1 min-w-0 h-12 sm:h-14 rounded-2xl border-2 border-[#CBD5E1] bg-white px-3.5 sm:px-4 text-base text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:outline-none"
            />
            <button
              type="submit"
              disabled={streaming || !inputText.trim()}
              aria-label="Send message"
              className="h-12 sm:h-14 px-4 sm:px-5 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-50 text-white text-base font-semibold transition-colors cursor-pointer shrink-0"
            >
              <Send className="w-5 h-5" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
