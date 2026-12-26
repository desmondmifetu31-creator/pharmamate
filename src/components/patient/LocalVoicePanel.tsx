import { useCallback, useEffect, useRef, useState } from 'react';
import { Languages, Loader2, Mic, Square, Volume2 } from 'lucide-react';
import { LeticiaAvatar, type LeticiaMood } from './LeticiaAvatar';

export type LocalVoiceLang = 'twi';

type LocalVoiceState = 'idle' | 'recording' | 'processing' | 'speaking';

interface LocalTurn {
  id: string;
  role: 'user' | 'assistant';
  localText: string;
  englishText: string;
  audioUrl?: string;
}

interface MedicationPayloadItem {
  name: string;
  dosage: string;
  frequency: string;
  withFood: string;
  instructions: string;
}

interface LocalVoicePanelProps {
  language: LocalVoiceLang;
  patientName: string;
  medications: MedicationPayloadItem[];
  nearbyPlaces?: unknown[];
  nearbyCenterLabel?: string;
}

const DEFAULT_GREETING_TWI = 'Akwaaba! Me din de Leticia. Kasa kyerɛ me sɛnea wo ho te.';
const DEFAULT_GREETING_ENG = 'Welcome! My name is Leticia. Tell me how you are feeling.';

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

function base64ToBlobUrl(base64: string, mimeType: string): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType || 'audio/wav' });
  return URL.createObjectURL(blob);
}

export function LocalVoicePanel({
  language,
  patientName,
  medications,
  nearbyPlaces = [],
  nearbyCenterLabel = '',
}: LocalVoicePanelProps) {
  const [state, setState] = useState<LocalVoiceState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [turns, setTurns] = useState<LocalTurn[]>([]);
  const [audioLevel, setAudioLevel] = useState(0);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const pulseRef = useRef<number | null>(null);
  const createdUrlsRef = useRef<string[]>([]);
  const endRef = useRef<HTMLDivElement | null>(null);
  const mountedRef = useRef(true);
  const autoGreetedRef = useRef(false);

  const stopAudioPlayback = useCallback(() => {
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.currentTime = 0;
      audioElRef.current = null;
    }
    if (pulseRef.current !== null) {
      window.clearInterval(pulseRef.current);
      pulseRef.current = null;
    }
    setAudioLevel(0);
  }, []);

  const releaseRecorder = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    recorderRef.current = null;
    setRecordingSeconds(0);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopAudioPlayback();
      releaseRecorder();
      for (const url of createdUrlsRef.current) {
        URL.revokeObjectURL(url);
      }
      createdUrlsRef.current = [];
    };
  }, [releaseRecorder, stopAudioPlayback]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [turns]);

  const playAudioUrl = useCallback(
    (url: string) => {
      stopAudioPlayback();
      const audio = new Audio(url);
      audioElRef.current = audio;
      setState('speaking');
      pulseRef.current = window.setInterval(() => {
        setAudioLevel(0.25 + Math.random() * 0.6);
      }, 120);

      audio.onended = () => {
        if (!mountedRef.current) return;
        stopAudioPlayback();
        setState('idle');
      };
      audio.onerror = () => {
        if (!mountedRef.current) return;
        stopAudioPlayback();
        setState('idle');
        setError('Could not play audio on this device. Tap the speaker icon to retry.');
      };
      void audio.play().catch(() => {
        if (!mountedRef.current) return;
        stopAudioPlayback();
        setState('idle');
        setStatusNote('Tap the speaker icon on Leticia’s message to hear it in Twi.');
      });
    },
    [stopAudioPlayback],
  );

  const handleHearGreeting = useCallback(async () => {
    setError(null);
    setStatusNote('Leticia is getting ready to greet you in Twi...');
    setState('processing');
    try {
      const res = await fetch('/api/assistant/local-voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          language,
          speakOnlyText: DEFAULT_GREETING_TWI,
        }),
      });
      const data = (await res.json()) as {
        audioBase64?: string;
        audioMimeType?: string;
        error?: string;
      };
      if (!res.ok || !data.audioBase64) {
        throw new Error(data.error || 'Could not load Twi greeting right now.');
      }
      const url = base64ToBlobUrl(data.audioBase64, data.audioMimeType || 'audio/wav');
      createdUrlsRef.current.push(url);
      if (!mountedRef.current) return;

      setTurns((prev) =>
        prev.length > 0
          ? prev
          : [
              {
                id: `greet-${Date.now()}`,
                role: 'assistant',
                localText: DEFAULT_GREETING_TWI,
                englishText: DEFAULT_GREETING_ENG,
                audioUrl: url,
              },
            ],
      );
      setStatusNote(null);
      playAudioUrl(url);
    } catch (err) {
      if (!mountedRef.current) return;
      setStatusNote(null);
      setState('idle');
      setError(err instanceof Error ? err.message : 'Could not load Twi greeting right now.');
    }
  }, [language, playAudioUrl]);

  // Greet automatically in Twi the first time the user switches into Twi mode
  useEffect(() => {
    if (autoGreetedRef.current) return;
    autoGreetedRef.current = true;
    void handleHearGreeting();
  }, [handleHearGreeting]);

  const sendRecordedBlob = async (blob: Blob) => {
    setError(null);
    setStatusNote('Hearing your Twi voice note...');
    setState('processing');
    const stageTimers: number[] = [];
    stageTimers.push(
      window.setTimeout(() => {
        if (mountedRef.current) setStatusNote('Checking your question safely with Leticia...');
      }, 2200),
    );
    stageTimers.push(
      window.setTimeout(() => {
        if (mountedRef.current) setStatusNote('Generating Leticia’s Twi voice reply...');
      }, 5000),
    );
    try {
      const audioBase64 = await blobToBase64(blob);
      const history = turns.slice(-6).map((t) => ({
        role: t.role,
        text: t.englishText,
      }));

      const res = await fetch('/api/assistant/local-voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          language,
          audioBase64,
          mimeType: blob.type || 'audio/webm',
          patientName,
          medications,
          nearbyPlaces,
          nearbyCenterLabel,
          history,
        }),
      });

      const data = (await res.json()) as {
        userLocalText?: string;
        userEnglishText?: string;
        replyEnglishText?: string;
        replyLocalText?: string;
        audioBase64?: string;
        audioMimeType?: string;
        error?: string;
      };

      if (!res.ok) {
        throw new Error(data.error || 'Could not process your Twi voice note right now.');
      }

      const audioUrl = data.audioBase64
        ? base64ToBlobUrl(data.audioBase64, data.audioMimeType || 'audio/wav')
        : undefined;
      if (audioUrl) createdUrlsRef.current.push(audioUrl);

      const nowId = `${Date.now()}`;
      setTurns((prev) => [
        ...prev,
        {
          id: `u-${nowId}`,
          role: 'user',
          localText: data.userLocalText || '',
          englishText: data.userEnglishText || '',
        },
        {
          id: `a-${nowId}`,
          role: 'assistant',
          localText: data.replyLocalText || '',
          englishText: data.replyEnglishText || '',
          audioUrl,
        },
      ]);

      setStatusNote(null);
      if (audioUrl) {
        playAudioUrl(audioUrl);
      } else {
        setState('idle');
      }
    } catch (err) {
      setStatusNote(null);
      setState('idle');
      setError(
        err instanceof Error ? err.message : 'Something went wrong while processing your Twi message.',
      );
    } finally {
      for (const timer of stageTimers) window.clearTimeout(timer);
    }
  };

  const startRecording = async () => {
    setError(null);
    setStatusNote(null);
    stopAudioPlayback();

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setError('Microphone recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const mimeType = pickSupportedAudioMime();
      // 32 kbps is crystal clear for speech and ~4x smaller on 3G/4G networks
      const recorderOptions: MediaRecorderOptions = {
        audioBitsPerSecond: 32000,
        ...(mimeType ? { mimeType } : {}),
      };
      const recorder = new MediaRecorder(stream, recorderOptions);
      recorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const finalMime = recorder.mimeType || mimeType || 'audio/webm';
        const recordedBlob = new Blob(chunksRef.current, { type: finalMime });
        chunksRef.current = [];
        releaseRecorder();

        if (!mountedRef.current) return;
        if (recordedBlob.size < 500) {
          setState('idle');
          setError('Recording was too short. Tap the button and speak a sentence in Twi.');
          return;
        }
        void sendRecordedBlob(recordedBlob);
      };

      recorder.start();
      setState('recording');
      setRecordingSeconds(0);
      setAudioLevel(0.45);
      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((prev) => {
          const next = prev + 1;
          setAudioLevel(0.35 + Math.random() * 0.5);
          if (next >= 35) {
            recorder.stop();
          }
          return next;
        });
      }, 1000);
    } catch {
      releaseRecorder();
      setState('idle');
      setError('Please allow microphone access so Leticia can hear you speak in Twi.');
    }
  };

  const stopRecordingAndSend = () => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    } else {
      releaseRecorder();
      setState('idle');
    }
  };

  const avatarMood: LeticiaMood =
    state === 'speaking'
      ? 'speaking'
      : state === 'recording'
        ? 'listening'
        : state === 'processing'
          ? 'thinking'
          : 'idle';

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col items-center text-center space-y-4 sm:space-y-5">
        <LeticiaAvatar mood={avatarMood} level={audioLevel} size="lg" />

        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F0FDFA] border border-[#99F6E4] text-xs font-semibold text-[#0F766E]">
            <Languages className="w-3.5 h-3.5" />
            <span>Twi (Akan) • Powered by Khaya AI</span>
          </div>
          <h2 className="font-display text-2xl font-bold text-[#0F172A]">
            {state === 'idle' && 'Akwaaba — kasa Twi kyerɛ Leticia'}
            {state === 'recording' && `Listening in Twi (${recordingSeconds}s)...`}
            {state === 'processing' && 'Leticia is thinking...'}
            {state === 'speaking' && 'Leticia is speaking in Twi'}
          </h2>
          <p className="text-sm sm:text-base text-[#475569] max-w-md mx-auto">
            {state === 'idle' &&
              'Tap to record a short Twi voice note (like WhatsApp). Leticia understands in Twi, reasons safely with your active prescriptions, and replies in Twi.'}
            {state === 'recording' && 'Speak clearly in Twi, then tap Stop & Send.'}
            {state === 'processing' &&
              'Using our safe medical translation pipeline — takes a few seconds.'}
            {state === 'speaking' && 'Tap the button below anytime to stop playback.'}
          </p>
        </div>

        <div className="w-full max-w-sm space-y-2.5">
          {state === 'idle' && (
            <button
              type="button"
              onClick={() => void startRecording()}
              className="w-full h-16 inline-flex items-center justify-center gap-3 rounded-2xl bg-[#15803D] hover:bg-[#166534] text-white text-lg sm:text-xl font-bold transition-colors cursor-pointer"
            >
              <Mic className="w-6 h-6" />
              <span>Tap to Speak Twi</span>
            </button>
          )}

          {state === 'recording' && (
            <button
              type="button"
              onClick={stopRecordingAndSend}
              className="w-full h-16 inline-flex items-center justify-center gap-3 rounded-2xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-lg sm:text-xl font-bold transition-colors cursor-pointer"
            >
              <Square className="w-5 h-5 fill-current" />
              <span>Stop &amp; Send</span>
            </button>
          )}

          {state === 'processing' && (
            <button
              type="button"
              disabled
              className="w-full h-16 inline-flex items-center justify-center gap-3 rounded-2xl bg-[#0F766E] text-white text-lg font-bold opacity-90 cursor-wait"
            >
              <Loader2 className="w-6 h-6 animate-spin" />
              <span>Preparing Twi Reply...</span>
            </button>
          )}

          {state === 'speaking' && (
            <button
              type="button"
              onClick={() => {
                stopAudioPlayback();
                setState('idle');
              }}
              className="w-full h-16 inline-flex items-center justify-center gap-3 rounded-2xl bg-[#0F766E] hover:bg-[#115E59] text-white text-lg font-bold transition-colors cursor-pointer"
            >
              <Square className="w-5 h-5 fill-current" />
              <span>Stop Audio</span>
            </button>
          )}

          {state === 'idle' && turns.length === 0 && (
            <button
              type="button"
              onClick={() => void handleHearGreeting()}
              className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#0F172A] text-sm font-semibold transition-colors cursor-pointer"
            >
              <Volume2 className="w-4 h-4 text-[#0F766E]" />
              <span>Hear Leticia’s Twi Greeting</span>
            </button>
          )}
        </div>
      </div>

      {statusNote && (
        <div className="bg-[#F0FDFA] border border-[#99F6E4] rounded-2xl px-4 py-3 text-sm text-[#0F766E] text-center">
          {statusNote}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-2xl px-4 py-3 text-sm font-medium text-[#B91C1C] text-center"
        >
          {error}
        </div>
      )}

      {turns.length > 0 && (
        <div className="pt-5 border-t-2 border-[#E2E8F0] space-y-3 max-h-80 overflow-y-auto">
          <p className="text-xs font-semibold text-[#64748B] uppercase tracking-wide">
            Twi &amp; English Transcript
          </p>
          {turns.map((turn) => (
            <div
              key={turn.id}
              className={`rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3 text-sm sm:text-base leading-relaxed space-y-1 ${
                turn.role === 'user'
                  ? 'bg-[#F1F5F9] text-[#0F172A] ml-2 sm:ml-6'
                  : 'bg-[#F0FDFA] border border-[#99F6E4] text-[#0F172A] mr-2 sm:mr-6'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#475569]">
                  {turn.role === 'user' ? 'You (Twi)' : 'Leticia (Twi)'}
                </p>
                {turn.role === 'assistant' && turn.audioUrl && (
                  <button
                    type="button"
                    onClick={() => playAudioUrl(turn.audioUrl!)}
                    aria-label="Replay Twi audio"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] hover:text-[#115E59] cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Replay</span>
                  </button>
                )}
              </div>
              <p className="font-medium text-[#0F172A]">{turn.localText}</p>
              {turn.englishText && (
                <p className="text-xs text-[#64748B] pt-1 border-t border-[#CBD5E1]/60">
                  English: {turn.englishText}
                </p>
              )}
            </div>
          ))}
          <div ref={endRef} />
        </div>
      )}
    </div>
  );
}
