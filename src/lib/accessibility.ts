/**
 * Gentle accessibility helpers for Pharmamate:
 * - Soft Web Audio chime for due medication reminders
 * - Speech synthesis read-aloud for elderly/low-vision users
 * - Safe tel: link normalization for direct calling
 */

export function playGentleReminderChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [523.25, 659.25]; // Soft C5 -> E5 harmonic chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.22);

      gain.gain.setValueAtTime(0.001, now + idx * 0.22);
      gain.gain.exponentialRampToValueAtTime(0.12, now + idx * 0.22 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.22 + 0.65);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.22);
      osc.stop(now + idx * 0.22 + 0.7);
    });
  } catch {
    // Gracefully ignore audio errors when autoplay is blocked
  }
}

export function canSpeak(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function stopSpeaking(): void {
  if (!canSpeak()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore synthesis cancel errors
  }
}

export interface SpeakCallbacks {
  onStart?: () => void;
  onBoundary?: () => void;
  onEnd?: () => void;
}

export function speakText(text: string, callbacks?: SpeakCallbacks): void {
  if (!canSpeak()) {
    callbacks?.onEnd?.();
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const spokenText = text.replace(/\bletic(?:ia|a)\b/gi, 'Letisha');
    const utterance = new SpeechSynthesisUtterance(spokenText);
    utterance.rate = 0.88; // Calm, clear pace for elderly listeners
    utterance.pitch = 1;
    utterance.volume = 1;
    utterance.onstart = () => callbacks?.onStart?.();
    utterance.onboundary = () => callbacks?.onBoundary?.();
    utterance.onend = () => callbacks?.onEnd?.();
    utterance.onerror = () => callbacks?.onEnd?.();
    window.speechSynthesis.speak(utterance);
  } catch {
    callbacks?.onEnd?.();
  }
}

export function normalizeTelHref(rawPhone: string | undefined): string {
  if (!rawPhone) return '';
  const cleaned = rawPhone.replace(/[^\d+]/g, '');
  if (!cleaned) return '';
  return `tel:${cleaned}`;
}
