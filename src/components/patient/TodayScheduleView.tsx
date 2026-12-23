import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  BellRing,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  PhoneCall,
  Plus,
  Share2,
  SlidersHorizontal,
  Square,
  UserPlus,
  Volume2,
  XCircle,
} from 'lucide-react';
import {
  type DoseLog,
  type DoseStatus,
  type DosageFrequency,
  type Prescription,
  type ScheduledDoseSlot,
} from '../../types/medication';
import {
  FOOD_META,
  addDaysToDateStr,
  buildScheduleForDate,
  formatDateISO,
  formatFullDate,
  formatTimeDisplay,
} from '../../lib/schedule';
import { logDoseAtomic } from '../../lib/dataService';
import {
  canSpeak,
  playGentleReminderChime,
  speakText,
  stopSpeaking,
} from '../../lib/accessibility';

interface TodayScheduleViewProps {
  careCode: string;
  prescriptions: Prescription[];
  logsByRx: Record<string, Record<string, DoseLog>>;
  loading: boolean;
  onOpenMessages: (rx: Prescription) => void;
  onCallPharmacist: (rx: Prescription | null) => void;
  onAddMedication: () => void;
  notificationsEnabled: boolean;
  notifPermission: NotificationPermission | 'unsupported';
  onEnableReminders: () => Promise<void>;
}

const PLAIN_FREQUENCY: Record<DosageFrequency, string> = {
  once_daily: 'Once a day',
  twice_daily: 'Twice a day',
  three_times_daily: 'Three times a day',
  four_times_daily: 'Four times a day',
  every_12_hours: 'Every 12 hours',
  every_8_hours: 'Every 8 hours',
  as_needed: 'When needed',
  weekly: 'Once a week',
};

function formatClockTime(ts: number): string {
  const d = new Date(ts);
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 || 12;
  return `${hour12}:${m} ${suffix}`;
}

function buildSpeechSentence(slot: ScheduledDoseSlot): string {
  const food = FOOD_META[slot.rx.withFood].label.toLowerCase();
  const note = slot.rx.instructions ? ` Instructions: ${slot.rx.instructions}` : '';
  return `${slot.rx.medicationName}, ${slot.rx.dosage}. Scheduled for ${formatTimeDisplay(slot.scheduledTime)}. Take ${food}.${note}`;
}

export function TodayScheduleView({
  careCode,
  prescriptions,
  logsByRx,
  loading,
  onCallPharmacist,
  onAddMedication,
  notificationsEnabled,
  notifPermission,
  onEnableReminders,
}: TodayScheduleViewProps) {
  const todayStr = formatDateISO(new Date());
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [savingSlotKey, setSavingSlotKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [speakingSlotKey, setSpeakingSlotKey] = useState<string | null>(null);
  const [snoozedUntilBySlot, setSnoozedUntilBySlot] = useState<Record<string, number>>({});
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [connectOpen, setConnectOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [heroMoreOpen, setHeroMoreOpen] = useState(false);
  const [showDoneList, setShowDoneList] = useState(false);

  const handleCopyCareCode = async () => {
    try {
      await navigator.clipboard.writeText(careCode);
      setCopiedCode(true);
      setShareNote(null);
      window.setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      setShareNote('Long-press the code above to copy it.');
    }
  };

  const handleShareCareCode = async () => {
    const text = `Here is my Pharmamate Care Code: ${careCode}. Enter this in your Pharmacist Console to connect and send my prescriptions.`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'My Pharmamate Care Code', text });
        return;
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
      }
    }
    await handleCopyCareCode();
    setShareNote('Care Code copied — paste it into WhatsApp or SMS to send to your pharmacist.');
  };

  const careCodeDrawer = (
    <section className="glass-surface rounded-3xl p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-[#0F172A]">
            Connect to Your Pharmacist
          </h2>
          <p className="text-xs sm:text-sm text-[#64748B] mt-0.5 leading-relaxed">
            Share this Care Code so your pharmacist can send your prescriptions and track refills
            right here.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setConnectOpen(false)}
          className="text-xs font-semibold text-[#64748B] hover:text-[#0F172A] px-2 py-1 rounded-lg cursor-pointer shrink-0"
        >
          Hide
        </button>
      </div>

      <div className="rounded-2xl bg-white/85 border border-[#E2E8F0] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium text-[#64748B] uppercase tracking-wider">
            Your Care Code
          </p>
          <p className="font-mono text-2xl sm:text-3xl font-bold text-[#0F172A] tracking-wider tabular-nums select-all">
            {careCode}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyCareCode}
            className="liquid-press flex-1 sm:flex-none h-10 px-4 inline-flex items-center justify-center gap-1.5 rounded-full bg-white border border-[#CBD5E1] text-[#0F172A] text-xs font-semibold cursor-pointer"
          >
            {copiedCode ? <Check className="w-4 h-4 text-[#15803D]" /> : null}
            <span>{copiedCode ? 'Copied' : 'Copy'}</span>
          </button>
          <button
            type="button"
            onClick={handleShareCareCode}
            className="liquid-press flex-1 sm:flex-none h-10 px-4 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>Share</span>
          </button>
        </div>
      </div>

      {shareNote && (
        <p className="text-xs font-medium text-[#0F766E]" role="status">
          {shareNote}
        </p>
      )}

      <div className="text-xs text-[#64748B] space-y-1">
        <p>1. Send this code to your pharmacist on WhatsApp, SMS, or in person.</p>
        <p>2. Once they enter it, your prescriptions appear here automatically.</p>
      </div>
    </section>
  );

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 30000);
    return () => {
      window.clearInterval(id);
      stopSpeaking();
    };
  }, []);

  const slots = useMemo(
    () => buildScheduleForDate(prescriptions, logsByRx, selectedDate, new Date(nowTick)),
    [prescriptions, logsByRx, selectedDate, nowTick],
  );

  const overdueSlots = useMemo(() => slots.filter((s) => s.status === 'overdue'), [slots]);

  const activeHeroSlot = useMemo(() => {
    if (selectedDate !== todayStr) return null;
    const candidates = slots.filter(
      (s) => s.status === 'due_soon' || s.status === 'upcoming',
    );
    const unsnoozed = candidates.find(
      (s) => !snoozedUntilBySlot[s.slotKey] || snoozedUntilBySlot[s.slotKey] <= nowTick,
    );
    return unsnoozed ?? null;
  }, [slots, selectedDate, todayStr, snoozedUntilBySlot, nowTick]);

  const rightNowSlots = useMemo(
    () =>
      slots.filter(
        (s) =>
          s.slotKey !== activeHeroSlot?.slotKey &&
          s.status !== 'taken' &&
          s.status !== 'skipped' &&
          s.status !== 'missed' &&
          (s.status === 'overdue' || s.status === 'due_soon'),
      ),
    [slots, activeHeroSlot],
  );

  const laterSlots = useMemo(
    () =>
      slots.filter(
        (s) => s.slotKey !== activeHeroSlot?.slotKey && s.status === 'upcoming',
      ),
    [slots, activeHeroSlot],
  );

  const doneSlots = useMemo(
    () =>
      slots.filter(
        (s) => s.status === 'taken' || s.status === 'skipped' || s.status === 'missed',
      ),
    [slots],
  );

  const takenCount = useMemo(
    () => slots.filter((s) => s.status === 'taken').length,
    [slots],
  );

  const handleLogDose = async (slot: ScheduledDoseSlot, status: DoseStatus) => {
    setSavingSlotKey(slot.slotKey);
    setActionError(null);
    stopSpeaking();
    setSpeakingSlotKey(null);
    try {
      await logDoseAtomic(
        slot.rx,
        slot.scheduledDate,
        slot.scheduledTime,
        status,
        slot.logged?.note ?? '',
        slot.logged,
      );
      if (snoozedUntilBySlot[slot.slotKey]) {
        setSnoozedUntilBySlot((prev) => {
          const next = { ...prev };
          delete next[slot.slotKey];
          return next;
        });
      }
    } catch {
      setActionError('Could not save that update. Please try again.');
    } finally {
      setSavingSlotKey(null);
    }
  };

  const handleSnooze = (slot: ScheduledDoseSlot) => {
    const until = Date.now() + 15 * 60 * 1000;
    setSnoozedUntilBySlot((prev) => ({ ...prev, [slot.slotKey]: until }));
    setHeroMoreOpen(false);
  };

  const handleToggleSpeak = (slot: ScheduledDoseSlot) => {
    if (speakingSlotKey === slot.slotKey) {
      stopSpeaking();
      setSpeakingSlotKey(null);
      return;
    }
    setSpeakingSlotKey(slot.slotKey);
    speakText(buildSpeechSentence(slot));
  };

  const activeSnoozedEntries = useMemo(
    () =>
      slots.filter(
        (s) =>
          (s.status === 'due_soon' || s.status === 'upcoming') &&
          snoozedUntilBySlot[s.slotKey] &&
          snoozedUntilBySlot[s.slotKey] > nowTick,
      ),
    [slots, snoozedUntilBySlot, nowTick],
  );

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-24 glass-surface rounded-3xl animate-pulse" />
        <div className="h-56 glass-surface rounded-3xl animate-pulse" />
      </div>
    );
  }

  if (prescriptions.length === 0) {
    return (
      <div className="space-y-4">
        <div className="glass-surface rounded-3xl p-7 sm:p-10 text-center space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-[#0F766E]/10 text-[#0F766E] flex items-center justify-center mx-auto">
            <Clock className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A]">
              No medicines yet
            </h1>
            <p className="text-sm sm:text-base text-[#475569] leading-relaxed max-w-md mx-auto">
              Add your medicine manually, or connect with your pharmacist using your Care Code.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onAddMedication}
              className="liquid-press h-12 px-6 inline-flex items-center justify-center gap-2 rounded-full bg-[#15803D] hover:bg-[#166534] text-white text-sm sm:text-base font-semibold shadow-[0_10px_24px_-10px_rgba(21,128,61,0.55)] cursor-pointer"
            >
              <Plus className="w-5 h-5" />
              <span>Add Medicine</span>
            </button>
            <button
              type="button"
              onClick={() => setConnectOpen((prev) => !prev)}
              aria-expanded={connectOpen}
              className={`liquid-press h-12 px-6 inline-flex items-center justify-center gap-2 rounded-full text-sm sm:text-base font-semibold cursor-pointer ${
                connectOpen
                  ? 'bg-[#0F172A] text-white'
                  : 'glass-pill text-[#0F766E] border-[#99F6E4]'
              }`}
            >
              <UserPlus className="w-4.5 h-4.5" />
              <span>Connect to Pharmacist</span>
            </button>
          </div>
        </div>

        <div className="liquid-collapse" data-open={connectOpen ? 'true' : 'false'}>
          <div>{careCodeDrawer}</div>
        </div>
      </div>
    );
  }

  const alertsAreOn = notificationsEnabled && notifPermission === 'granted';

  return (
    <div className="space-y-4">
      {/* Calm Header + Compact Action Pills */}
      <div className="flex items-end justify-between gap-3 pt-1">
        <div className="min-w-0">
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0F172A]">
            {selectedDate === todayStr ? 'Today' : 'Schedule'}
          </h1>
          <p className="text-xs sm:text-sm text-[#64748B] mt-0.5 truncate">
            {formatFullDate(selectedDate)}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setConnectOpen((prev) => !prev);
              setOptionsOpen(false);
            }}
            aria-expanded={connectOpen}
            aria-label="Connect to your pharmacist"
            className={`liquid-press h-10 px-3.5 inline-flex items-center gap-1.5 rounded-full text-xs sm:text-sm font-semibold cursor-pointer ${
              connectOpen ? 'bg-[#0F172A] text-white' : 'glass-pill text-[#0F766E]'
            }`}
          >
            <UserPlus className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Connect</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setOptionsOpen((prev) => !prev);
              setConnectOpen(false);
            }}
            aria-expanded={optionsOpen}
            aria-label="More options"
            className={`liquid-press h-10 px-3 inline-flex items-center gap-1.5 rounded-full text-xs sm:text-sm font-semibold cursor-pointer ${
              optionsOpen ? 'bg-[#0F172A] text-white' : 'glass-pill text-[#0F172A]'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Options</span>
          </button>

          <button
            type="button"
            onClick={onAddMedication}
            className="liquid-press h-10 px-4 inline-flex items-center gap-1.5 rounded-full bg-[#15803D] hover:bg-[#166534] text-white text-xs sm:text-sm font-semibold shadow-[0_8px_20px_-8px_rgba(21,128,61,0.55)] whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Add</span>
          </button>
        </div>
      </div>

      {/* Expandable Connect to Pharmacist Drawer */}
      <div className="liquid-collapse" data-open={connectOpen ? 'true' : 'false'}>
        <div>{careCodeDrawer}</div>
      </div>

      {/* Expandable Options Drawer (Day Switcher, Alerts, Sound) */}
      <div className="liquid-collapse" data-open={optionsOpen ? 'true' : 'false'}>
        <div>
          <div className="glass-surface rounded-3xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#64748B]">Change day</span>
              <div className="inline-flex items-center gap-1 p-1 bg-white/80 border border-[#E2E8F0] rounded-full">
                <button
                  type="button"
                  onClick={() => setSelectedDate(addDaysToDateStr(selectedDate, -1))}
                  aria-label="Previous day"
                  className="liquid-press h-8 w-8 flex items-center justify-center text-[#334155] hover:bg-[#F1F5F9] rounded-full cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedDate(todayStr)}
                  className={`liquid-press h-8 px-3 text-xs font-semibold rounded-full cursor-pointer ${
                    selectedDate === todayStr
                      ? 'bg-[#DCFCE7] text-[#15803D]'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedDate(addDaysToDateStr(selectedDate, 1))}
                  aria-label="Next day"
                  className="liquid-press h-8 w-8 flex items-center justify-center text-[#334155] hover:bg-[#F1F5F9] rounded-full cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[#0F172A]/6">
              <button
                type="button"
                onClick={onEnableReminders}
                disabled={alertsAreOn || notifPermission === 'unsupported'}
                className={`liquid-press h-11 px-3 inline-flex items-center justify-center gap-2 rounded-2xl text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer disabled:cursor-default ${
                  alertsAreOn
                    ? 'bg-[#DCFCE7] text-[#15803D]'
                    : 'bg-[#0F766E] hover:bg-[#115E59] text-white'
                }`}
              >
                {alertsAreOn ? <BellRing className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
                <span>{alertsAreOn ? 'Alerts On' : 'Turn On Alerts'}</span>
              </button>

              <button
                type="button"
                onClick={() => playGentleReminderChime()}
                className="liquid-press h-11 px-3 inline-flex items-center justify-center gap-2 rounded-2xl bg-white/90 border border-[#CBD5E1] text-[#0F172A] text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer"
              >
                <Volume2 className="w-4 h-4 text-[#0F766E]" />
                <span>Test Sound</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Minimal Progress Bar */}
      <div className="glass-surface rounded-3xl px-5 py-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#15803D]/10 text-[#15803D] flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <p className="text-base font-bold text-[#0F172A] tabular-nums leading-tight">
              {takenCount} of {slots.length} taken
            </p>
            <p className="text-xs text-[#64748B] mt-0.5">
              {overdueSlots.length > 0
                ? `${overdueSlots.length} overdue`
                : 'On track for today'}
            </p>
          </div>
        </div>
        {selectedDate !== todayStr && (
          <button
            type="button"
            onClick={() => setSelectedDate(todayStr)}
            className="liquid-press text-xs font-semibold text-[#0F766E] bg-[#0F766E]/10 px-3 py-1.5 rounded-full cursor-pointer"
          >
            Back to today
          </button>
        )}
      </div>

      {/* Gentle prompt to connect if patient has only self-added medicines */}
      {!prescriptions.some((rx) => rx.pharmacyName !== 'Self-added medicine') && !connectOpen && (
        <button
          type="button"
          onClick={() => {
            setConnectOpen(true);
            setOptionsOpen(false);
          }}
          className="liquid-press w-full glass-surface rounded-3xl px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-white/60 cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#0F766E]/10 text-[#0F766E] flex items-center justify-center shrink-0">
              <UserPlus className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#0F172A]">Connect to your pharmacist</p>
              <p className="text-xs text-[#64748B] truncate">
                Share your code <span className="font-mono font-semibold">{careCode}</span> to link
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold text-[#0F766E] bg-[#F0FDFA] border border-[#99F6E4] px-3 py-1.5 rounded-full shrink-0">
            Share
          </span>
        </button>
      )}

      {/* Overdue Alert */}
      {overdueSlots.length > 0 && (
        <section
          role="alert"
          className="rounded-3xl bg-[#FEF2F2]/90 backdrop-blur-xl border border-[#FCA5A5] p-5 space-y-4"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="w-6 h-6 text-[#DC2626] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#B91C1C] uppercase tracking-wider">Overdue</p>
              <h2 className="font-display text-2xl font-bold text-[#7F1D1D] mt-0.5">
                {overdueSlots[0].rx.medicationName}{' '}
                <span className="font-normal text-[#991B1B]">{overdueSlots[0].rx.dosage}</span>
              </h2>
              <p className="text-sm text-[#7F1D1D] mt-1">
                Due at{' '}
                <span className="font-mono font-semibold tabular-nums">
                  {formatTimeDisplay(overdueSlots[0].scheduledTime)}
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={() => handleLogDose(overdueSlots[0], 'taken')}
              disabled={savingSlotKey === overdueSlots[0].slotKey}
              className="liquid-press flex-1 h-13 inline-flex items-center justify-center gap-2 rounded-full bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 text-white text-base font-semibold cursor-pointer"
            >
              <Check className="w-5 h-5" />
              <span>I Took It Now</span>
            </button>
            <button
              type="button"
              onClick={() => onCallPharmacist(overdueSlots[0].rx)}
              className="liquid-press h-13 px-5 inline-flex items-center justify-center gap-2 rounded-full bg-white/90 border border-[#FCA5A5] text-[#B91C1C] text-sm font-semibold cursor-pointer"
            >
              <PhoneCall className="w-4 h-4" />
              <span>Call Pharmacist</span>
            </button>
          </div>
        </section>
      )}

      {/* Calm Next Medicine Hero Card */}
      {selectedDate === todayStr && activeHeroSlot && (
        <section
          aria-label="Next medicine"
          className={`rounded-3xl p-5 sm:p-6 space-y-4 ${
            activeHeroSlot.status === 'due_soon'
              ? 'bg-[#FFFBEB]/92 backdrop-blur-xl border border-[#FCD34D] shadow-[0_12px_30px_-14px_rgba(217,119,6,0.22)]'
              : 'glass-surface border-[#86EFAC]/70'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <p
              className={`text-xs font-bold uppercase tracking-wider ${
                activeHeroSlot.status === 'due_soon' ? 'text-[#B45309]' : 'text-[#15803D]'
              }`}
            >
              {activeHeroSlot.status === 'due_soon'
                ? activeHeroSlot.minutesFromNow <= 0
                  ? 'Take now'
                  : `In ${activeHeroSlot.minutesFromNow} min`
                : 'Up next'}
            </p>
            <span className="font-mono text-base sm:text-lg font-bold text-[#0F172A] tabular-nums">
              {formatTimeDisplay(activeHeroSlot.scheduledTime)}
            </span>
          </div>

          <div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#0F172A] leading-tight">
              {activeHeroSlot.rx.medicationName}
            </h2>
            <p className="text-base text-[#475569] mt-1 tabular-nums">
              {activeHeroSlot.rx.dosage} · {FOOD_META[activeHeroSlot.rx.withFood].label}
            </p>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => handleLogDose(activeHeroSlot, 'taken')}
              disabled={savingSlotKey === activeHeroSlot.slotKey}
              className="liquid-press w-full h-14 inline-flex items-center justify-center gap-2 rounded-full bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 text-white text-lg font-bold shadow-[0_10px_24px_-10px_rgba(21,128,61,0.6)] cursor-pointer"
            >
              <Check className="w-6 h-6" />
              <span>{savingSlotKey === activeHeroSlot.slotKey ? 'Saving...' : 'I Took It'}</span>
            </button>

            <button
              type="button"
              onClick={() => setHeroMoreOpen((prev) => !prev)}
              aria-expanded={heroMoreOpen}
              className="w-full h-10 inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm font-semibold text-[#475569] hover:text-[#0F172A] cursor-pointer"
            >
              <span>{heroMoreOpen ? 'Hide options' : 'More options'}</span>
              <ChevronDown
                className={`w-4 h-4 transition-transform duration-300 ${
                  heroMoreOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            <div className="liquid-collapse" data-open={heroMoreOpen ? 'true' : 'false'}>
              <div>
                <div className="pt-2 space-y-2.5 border-t border-[#0F172A]/6">
                  {activeHeroSlot.rx.instructions && (
                    <p className="text-sm text-[#475569] bg-white/80 rounded-2xl px-4 py-3 leading-relaxed">
                      {activeHeroSlot.rx.instructions}
                    </p>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => handleSnooze(activeHeroSlot)}
                      className="liquid-press h-11 px-3 inline-flex items-center justify-center gap-1.5 rounded-full bg-white/90 border border-[#CBD5E1] text-[#0F172A] text-xs font-semibold cursor-pointer"
                    >
                      <Clock className="w-4 h-4 text-[#B45309]" />
                      <span>Snooze 15 min</span>
                    </button>

                    {canSpeak() && (
                      <button
                        type="button"
                        onClick={() => handleToggleSpeak(activeHeroSlot)}
                        className="liquid-press h-11 px-3 inline-flex items-center justify-center gap-1.5 rounded-full bg-white/90 border border-[#CBD5E1] text-[#0F172A] text-xs font-semibold cursor-pointer"
                      >
                        {speakingSlotKey === activeHeroSlot.slotKey ? (
                          <Square className="w-3.5 h-3.5 text-[#0F766E]" />
                        ) : (
                          <Volume2 className="w-4 h-4 text-[#0F766E]" />
                        )}
                        <span>
                          {speakingSlotKey === activeHeroSlot.slotKey ? 'Stop' : 'Read Aloud'}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onCallPharmacist(activeHeroSlot.rx)}
                      className="liquid-press h-11 px-3 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#F0FDFA] border border-[#99F6E4] text-[#0F766E] text-xs font-semibold cursor-pointer"
                    >
                      <PhoneCall className="w-4 h-4" />
                      <span>Call Pharmacist</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Snoozed reminder note */}
      {activeSnoozedEntries.length > 0 && (
        <div className="rounded-2xl bg-[#FFFBEB]/90 border border-[#FCD34D] px-4 py-3 flex items-center justify-between gap-3">
          <p className="text-xs sm:text-sm font-medium text-[#92400E]">
            Snoozed {activeSnoozedEntries[0].rx.medicationName} until{' '}
            <span className="font-mono font-bold tabular-nums">
              {formatClockTime(snoozedUntilBySlot[activeSnoozedEntries[0].slotKey])}
            </span>
          </p>
          <button
            type="button"
            onClick={() =>
              setSnoozedUntilBySlot((prev) => {
                const next = { ...prev };
                delete next[activeSnoozedEntries[0].slotKey];
                return next;
              })
            }
            className="text-xs font-semibold text-[#B45309] hover:underline whitespace-nowrap cursor-pointer"
          >
            Show now
          </button>
        </div>
      )}

      {/* All Done Celebration */}
      {selectedDate === todayStr &&
        slots.length > 0 &&
        overdueSlots.length === 0 &&
        !activeHeroSlot &&
        activeSnoozedEntries.length === 0 && (
          <div className="rounded-3xl bg-[#DCFCE7]/90 border border-[#86EFAC] p-7 text-center space-y-2">
            <CheckCircle2 className="w-11 h-11 text-[#15803D] mx-auto" />
            <h2 className="font-display text-2xl font-bold text-[#14532D]">
              All done for today
            </h2>
            <p className="text-sm text-[#166534]">
              Every medicine for today is finished.
            </p>
          </div>
        )}

      {actionError && (
        <p className="text-sm font-medium text-[#B91C1C]" role="alert">
          {actionError}
        </p>
      )}

      {slots.length === 0 ? (
        <div className="glass-surface rounded-3xl p-8 text-center">
          <p className="text-base font-semibold text-[#0F172A]">Nothing scheduled for this day</p>
        </div>
      ) : (
        <div className="space-y-4">
          {rightNowSlots.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="font-display text-base font-bold text-[#0F172A] px-1">
                Also Due
              </h2>
              <div className="space-y-2.5">
                {rightNowSlots.map((slot) => (
                  <SimpleDoseCard
                    key={slot.slotKey}
                    slot={slot}
                    saving={savingSlotKey === slot.slotKey}
                    speaking={speakingSlotKey === slot.slotKey}
                    onTake={() => handleLogDose(slot, 'taken')}
                    onSkip={() => handleLogDose(slot, 'skipped')}
                    onMissed={() => handleLogDose(slot, 'missed')}
                    onSpeak={() => handleToggleSpeak(slot)}
                    onCall={() => onCallPharmacist(slot.rx)}
                  />
                ))}
              </div>
            </section>
          )}

          {laterSlots.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="font-display text-base font-bold text-[#0F172A] px-1">
                Later Today
              </h2>
              <div className="space-y-2.5">
                {laterSlots.map((slot) => (
                  <SimpleDoseCard
                    key={slot.slotKey}
                    slot={slot}
                    saving={savingSlotKey === slot.slotKey}
                    speaking={speakingSlotKey === slot.slotKey}
                    onTake={() => handleLogDose(slot, 'taken')}
                    onSkip={() => handleLogDose(slot, 'skipped')}
                    onMissed={() => handleLogDose(slot, 'missed')}
                    onSpeak={() => handleToggleSpeak(slot)}
                    onCall={() => onCallPharmacist(slot.rx)}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Smooth Expandable Done Today */}
          {doneSlots.length > 0 && (
            <section className="glass-surface rounded-3xl overflow-hidden">
              <button
                type="button"
                onClick={() => setShowDoneList((prev) => !prev)}
                aria-expanded={showDoneList}
                className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-white/40 transition-colors cursor-pointer"
              >
                <span className="font-display text-sm sm:text-base font-semibold text-[#0F172A]">
                  Completed ({doneSlots.length})
                </span>
                <ChevronDown
                  className={`w-4.5 h-4.5 text-[#64748B] transition-transform duration-300 ${
                    showDoneList ? 'rotate-180' : ''
                  }`}
                />
              </button>

              <div className="liquid-collapse" data-open={showDoneList ? 'true' : 'false'}>
                <div>
                  <div className="divide-y divide-[#0F172A]/6 border-t border-[#0F172A]/6">
                    {doneSlots.map((slot) => (
                      <div
                        key={slot.slotKey}
                        className="px-5 py-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#0F172A] truncate">
                            {slot.rx.medicationName}{' '}
                            <span className="font-normal text-[#64748B]">{slot.rx.dosage}</span>
                          </p>
                          <p className="text-xs text-[#64748B] font-mono tabular-nums">
                            {formatTimeDisplay(slot.scheduledTime)}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {slot.status === 'taken' && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D]">
                              <Check className="w-4 h-4" />
                              <span>Taken</span>
                            </span>
                          )}
                          {slot.status === 'missed' && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#B91C1C]">
                              <XCircle className="w-4 h-4" />
                              <span>Missed</span>
                            </span>
                          )}
                          {slot.status === 'skipped' && (
                            <span className="text-xs font-semibold text-[#64748B]">Skipped</span>
                          )}

                          {slot.status !== 'taken' && (
                            <button
                              type="button"
                              onClick={() => handleLogDose(slot, 'taken')}
                              disabled={savingSlotKey === slot.slotKey}
                              className="liquid-press h-8 px-3 rounded-full bg-[#15803D] text-white text-xs font-semibold cursor-pointer"
                            >
                              Taken
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

interface SimpleDoseCardProps {
  slot: ScheduledDoseSlot;
  saving: boolean;
  speaking: boolean;
  onTake: () => void;
  onSkip: () => void;
  onMissed: () => void;
  onSpeak: () => void;
  onCall: () => void;
}

function SimpleDoseCard({
  slot,
  saving,
  speaking,
  onTake,
  onSkip,
  onMissed,
  onSpeak,
  onCall,
}: SimpleDoseCardProps) {
  const [moreOpen, setMoreOpen] = useState(false);

  return (
    <div className="glass-surface rounded-3xl p-4 sm:p-5 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-xs font-bold text-[#0F766E] tabular-nums">
            {formatTimeDisplay(slot.scheduledTime)}
          </p>
          <h3 className="font-display text-lg sm:text-xl font-bold text-[#0F172A] mt-0.5 break-words">
            {slot.rx.medicationName}{' '}
            <span className="font-normal text-[#64748B] tabular-nums">{slot.rx.dosage}</span>
          </h3>
          <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
            {FOOD_META[slot.rx.withFood].shortLabel} · {PLAIN_FREQUENCY[slot.rx.frequency]}
          </p>
        </div>

        <button
          type="button"
          onClick={onTake}
          disabled={saving}
          className="liquid-press h-10 px-4 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Check className="w-4 h-4" />
          <span>{saving ? '...' : 'Take'}</span>
        </button>
      </div>

      <button
        type="button"
        onClick={() => setMoreOpen((prev) => !prev)}
        aria-expanded={moreOpen}
        className="inline-flex items-center gap-1 text-xs font-semibold text-[#64748B] hover:text-[#0F172A] cursor-pointer"
      >
        <span>{moreOpen ? 'Hide' : 'More'}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 transition-transform duration-300 ${moreOpen ? 'rotate-180' : ''}`}
        />
      </button>

      <div className="liquid-collapse" data-open={moreOpen ? 'true' : 'false'}>
        <div>
          <div className="pt-2 border-t border-[#0F172A]/6 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onSkip}
              disabled={saving}
              className="liquid-press flex-1 h-9 px-3 rounded-full bg-white/90 border border-[#CBD5E1] text-[#334155] text-xs font-semibold cursor-pointer"
            >
              Skip
            </button>
            <button
              type="button"
              onClick={onMissed}
              disabled={saving}
              className="liquid-press flex-1 h-9 px-3 rounded-full bg-white/90 border border-[#CBD5E1] hover:bg-red-50 hover:text-[#B91C1C] text-[#334155] text-xs font-semibold cursor-pointer"
            >
              Missed
            </button>
            {canSpeak() && (
              <button
                type="button"
                onClick={onSpeak}
                className="liquid-press flex-1 h-9 px-3 inline-flex items-center justify-center gap-1 rounded-full bg-white/90 border border-[#CBD5E1] text-[#0F766E] text-xs font-semibold cursor-pointer"
              >
                {speaking ? <Square className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                <span>{speaking ? 'Stop' : 'Read'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onCall}
              className="liquid-press flex-1 h-9 px-3 inline-flex items-center justify-center gap-1 rounded-full bg-[#F0FDFA] border border-[#99F6E4] text-[#0F766E] text-xs font-semibold cursor-pointer"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>Call</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
