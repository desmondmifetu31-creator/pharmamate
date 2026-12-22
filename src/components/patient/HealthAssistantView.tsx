import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  MessageSquareText,
  Mic,
  MicOff,
  PhoneCall,
  RotateCcw,
  Send,
  Square,
  Stethoscope,
  Volume2,
} from 'lucide-react';
import { type Prescription, type UserProfile } from '../../types/medication';
import { FOOD_META, FREQUENCY_META } from '../../lib/schedule';
import { canSpeak, speakText, stopSpeaking } from '../../lib/accessibility';

interface HealthAssistantViewProps {
  profile: UserProfile;
  prescriptions: Prescription[];
  onCallPharmacist: (rx: Prescription | null) => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

type AssistantMode = 'chat' | 'voice';
type VoiceState = 'idle' | 'connecting' | 'listening' | 'speaking';

const QUICK_QUESTIONS = [
  'I have a headache and feel feverish. What should I do right now?',
  'I missed one of my medicine doses. What should I do?',
  'My stomach feels upset after taking my medicine.',
  'What warning signs mean I should go to the hospital right away?',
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
  onCallPharmacist,
}: HealthAssistantViewProps) {
  const [mode, setMode] = useState<AssistantMode>('voice');

  // Chat state
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Live voice state
  const [voiceState, setVoiceState] = useState<VoiceState>('idle');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceTranscripts, setVoiceTranscripts] = useState<ChatMessage[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextStartTimeRef = useRef<number>(0);
  const liveActiveRef = useRef<boolean>(false);
  const sessionReadyRef = useRef<boolean>(false);
  const silentGainRef = useRef<GainNode | null>(null);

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

  const primaryRx = useMemo(
    () =>
      prescriptions.find((r) => r.status === 'active' && Boolean(r.pharmacistPhone)) ??
      prescriptions.find((r) => r.status === 'active') ??
      prescriptions[0] ??
      null,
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
        updated[updated.length - 1] = { ...last, text: `${last.text}${chunk}` };
        return updated;
      }
      return [...prev, { id: `${role}_${Date.now()}_${prev.length}`, role, text: chunk }];
    });
  }, []);

  const startVoiceSession = async () => {
    setVoiceError(null);
    stopSpeaking();
    setSpeakingId(null);
    setVoiceState('connecting');
    setVoiceTranscripts([]);
    sessionReadyRef.current = false;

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
        }),
      );

      const source = inputCtx.createMediaStreamSource(micStream);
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

      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(inputCtx.destination);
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
          sourceNode.connect(ctx.destination);

          const startAt = Math.max(ctx.currentTime + 0.02, nextStartTimeRef.current);
          nextStartTimeRef.current = startAt + buffer.duration;
          activeSourcesRef.current.add(sourceNode);
          setVoiceState('speaking');

          sourceNode.onended = () => {
            activeSourcesRef.current.delete(sourceNode);
            if (activeSourcesRef.current.size === 0 && liveActiveRef.current) {
              setVoiceState('listening');
            }
          };
          sourceNode.start(startAt);
        } catch {
          // Ignore malformed audio chunk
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

  const sendChatMessage = async (rawText: string) => {
    const clean = rawText.trim();
    if (!clean || streaming) return;
    setChatError(null);
    stopSpeaking();
    setSpeakingId(null);

    const userMsg: ChatMessage = { id: `u_${Date.now()}`, role: 'user', text: clean };
    const assistantId = `a_${Date.now()}`;
    const nextHistory = [...messages, userMsg];

    setMessages([...nextHistory, { id: assistantId, role: 'assistant', text: '' }]);
    setInputText('');
    setStreaming(true);

    try {
      const response = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patientName: profile.displayName,
          medications: medicationsPayload,
          messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
        }),
      });

      if (!response.ok) {
        let errorMsg = 'Unable to reach the Health Assistant right now.';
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
          let payload: { text?: string; error?: string; done?: boolean };
          try {
            payload = JSON.parse(payloadStr) as { text?: string; error?: string; done?: boolean };
          } catch {
            continue;
          }
          if (payload.error) {
            setChatError(payload.error);
          }
          if (payload.text) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, text: `${m.text}${payload.text}` } : m,
              ),
            );
          }
        }
      }
    } catch {
      setMessages((prev) => prev.filter((m) => m.id !== assistantId || m.text.length > 0));
      setChatError('Connection failed. Please try again or call your pharmacist.');
    } finally {
      setStreaming(false);
    }
  };

  const handleChatSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendChatMessage(inputText);
  };

  const handleToggleSpeak = (msg: ChatMessage) => {
    if (speakingId === msg.id) {
      stopSpeaking();
      setSpeakingId(null);
      return;
    }
    setSpeakingId(msg.id);
    speakText(renderSimpleText(msg.text));
  };

  const handleModeSwitch = (nextMode: AssistantMode) => {
    if (nextMode === mode) return;
    if (mode === 'voice') stopVoiceSession();
    stopSpeaking();
    setSpeakingId(null);
    setMode(nextMode);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
            Health Assistant
          </h1>
          <p className="text-sm sm:text-base text-[#475569] mt-0.5">
            Calm, plain-language guidance for how you feel and your medicines.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onCallPharmacist(primaryRx)}
          className="h-12 px-5 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#15803D] hover:bg-[#166534] text-white text-sm font-semibold transition-colors whitespace-nowrap self-start sm:self-auto cursor-pointer"
        >
          <PhoneCall className="w-4 h-4" />
          <span>Call Pharmacist</span>
        </button>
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

      {/* Simple Mode Switcher: Talk Live vs Type / Read */}
      <div className="grid grid-cols-2 gap-2 p-1.5 bg-white border-2 border-[#E2E8F0] rounded-2xl">
        <button
          type="button"
          onClick={() => handleModeSwitch('voice')}
          className={`h-13 inline-flex items-center justify-center gap-2 rounded-xl text-base font-semibold transition-colors cursor-pointer ${
            mode === 'voice'
              ? 'bg-[#DCFCE7] text-[#15803D]'
              : 'text-[#475569] hover:bg-[#F8FAFC]'
          }`}
        >
          <Mic className="w-5 h-5" />
          <span>Talk Live</span>
        </button>

        <button
          type="button"
          onClick={() => handleModeSwitch('chat')}
          className={`h-13 inline-flex items-center justify-center gap-2 rounded-xl text-base font-semibold transition-colors cursor-pointer ${
            mode === 'chat'
              ? 'bg-[#F0FDFA] text-[#0F766E]'
              : 'text-[#475569] hover:bg-[#F8FAFC]'
          }`}
        >
          <MessageSquareText className="w-5 h-5" />
          <span>Type / Read</span>
        </button>
      </div>

      {/* Live Voice Companion Mode */}
      {mode === 'voice' && (
        <section className="bg-white border-2 border-[#E2E8F0] rounded-2xl sm:rounded-3xl p-4 sm:p-8 space-y-5 sm:space-y-6">
          <div className="flex flex-col items-center text-center space-y-4 sm:space-y-5">
            <div
              className={`w-24 h-24 sm:w-36 sm:h-36 rounded-full flex items-center justify-center transition-all duration-300 border-4 ${
                voiceState === 'speaking'
                  ? 'bg-[#CCFBF1] border-[#0F766E] text-[#0F766E] scale-105'
                  : voiceState === 'listening'
                    ? 'bg-[#DCFCE7] border-[#15803D] text-[#15803D]'
                    : voiceState === 'connecting'
                      ? 'bg-[#FEF3C7] border-[#D97706] text-[#B45309]'
                      : 'bg-[#F2F7F5] border-[#CBD5E1] text-[#334155]'
              }`}
            >
              {voiceState === 'speaking' ? (
                <Volume2 className="w-10 h-10 sm:w-16 sm:h-16" />
              ) : voiceState === 'listening' ? (
                <Mic className="w-10 h-10 sm:w-16 sm:h-16" />
              ) : (
                <Stethoscope className="w-10 h-10 sm:w-16 sm:h-16" />
              )}
            </div>

            <div className="space-y-1">
              <h2 className="font-display text-2xl font-bold text-[#0F172A]">
                {voiceState === 'idle' && 'Speak with your Health Assistant'}
                {voiceState === 'connecting' && 'Connecting voice...'}
                {voiceState === 'listening' && 'Listening to you...'}
                {voiceState === 'speaking' && 'Assistant is speaking'}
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
                    {item.role === 'user' ? 'You' : 'Health Assistant'}
                  </p>
                  <p>{item.text}</p>
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>
          )}
        </section>
      )}

      {/* Streaming Text Chat Mode */}
      {mode === 'chat' && (
        <section className="bg-white border-2 border-[#E2E8F0] rounded-2xl sm:rounded-3xl overflow-hidden flex flex-col min-h-[360px] sm:min-h-[420px]">
          <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
            <p className="text-sm font-semibold text-[#334155]">
              Aware of {medicationsPayload.length} active{' '}
              {medicationsPayload.length === 1 ? 'medicine' : 'medicines'}
            </p>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  stopSpeaking();
                  setSpeakingId(null);
                  setMessages([]);
                  setChatError(null);
                }}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F766E] hover:underline cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>New Chat</span>
              </button>
            )}
          </div>

          <div className="flex-1 p-3.5 sm:p-6 space-y-3.5 sm:space-y-4 overflow-y-auto max-h-[52dvh] sm:max-h-[480px]">
            {messages.length === 0 ? (
              <div className="space-y-3.5 sm:space-y-4">
                <p className="text-base sm:text-lg font-bold text-[#0F172A]">
                  How are you feeling today? Tap a question or type below.
                </p>
                <div className="grid grid-cols-1 gap-2.5">
                  {QUICK_QUESTIONS.map((q) => (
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
                  <p className="text-xs font-bold uppercase tracking-wide text-[#475569]">
                    {msg.role === 'user' ? 'You' : 'Health Assistant'}
                  </p>
                  <p className="text-base sm:text-lg leading-relaxed whitespace-pre-wrap">
                    {msg.text ? renderSimpleText(msg.text) : streaming ? 'Thinking...' : ''}
                  </p>
                  {msg.role === 'assistant' && msg.text && canSpeak() && (
                    <button
                      type="button"
                      onClick={() => handleToggleSpeak(msg)}
                      className="pt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F766E] hover:underline cursor-pointer"
                    >
                      {speakingId === msg.id ? (
                        <Square className="w-4 h-4" />
                      ) : (
                        <Volume2 className="w-4 h-4" />
                      )}
                      <span>{speakingId === msg.id ? 'Stop reading' : 'Read Aloud'}</span>
                    </button>
                  )}
                </div>
              ))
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
              placeholder="Describe how you feel..."
              aria-label="Ask the Health Assistant"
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
