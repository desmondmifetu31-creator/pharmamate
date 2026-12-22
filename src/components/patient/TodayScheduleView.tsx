import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  BellRing,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  PhoneCall,
  Plus,
  Square,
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
  as_needed: 'Only when needed',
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
  const [showDoneList, setShowDoneList] = useState(false);

  // Tick every 30s so snoozed reminders re-surface automatically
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
        (s) =>
          s.slotKey !== activeHeroSlot?.slotKey &&
          s.status === 'upcoming',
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
        <div className="h-24 bg-white border-2 border-[#E2E8F0] rounded-3xl animate-pulse" />
        <div className="h-64 bg-white border-2 border-[#E2E8F0] rounded-3xl animate-pulse" />
      </div>
    );
  }

  if (prescriptions.length === 0) {
    return (
      <div className="bg-white border-2 border-[#E2E8F0] rounded-2xl sm:rounded-3xl p-5 sm:p-10 text-center space-y-4 sm:space-y-5">
        <div className="w-16 h-16 rounded-2xl bg-[#DCFCE7] text-[#15803D] flex items-center justify-center mx-auto">
          <Clock className="w-8 h-8" />
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A]">
          Your medicines will appear here
        </h1>
        <p className="text-base text-[#475569] leading-relaxed max-w-md mx-auto">
          Add the name of your medicine and the time it was prescribed to start getting clear daily
          reminders. Prescriptions sent by your pharmacist will also show up here automatically.
        </p>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={onAddMedication}
            className="h-14 px-6 inline-flex items-center justify-center gap-2.5 rounded-2xl bg-[#15803D] hover:bg-[#166534] text-white text-base font-semibold transition-colors cursor-pointer"
          >
            <Plus className="w-5 h-5" />
            <span>Add Medicine</span>
          </button>
        </div>
      </div>
    );
  }

  const alertsAreOn = notificationsEnabled && notifPermission === 'granted';

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Large Readable Header + Simple Day Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-[#0F172A]">
            {selectedDate === todayStr ? 'Today’s Medicines' : 'Daily Medicines'}
          </h1>
          <p className="text-sm sm:text-base text-[#475569] mt-0.5 sm:mt-1">{formatFullDate(selectedDate)}</p>
        </div>

        <div className="inline-flex items-center gap-1 p-1.5 bg-white border-2 border-[#E2E8F0] rounded-2xl self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setSelectedDate(addDaysToDateStr(selectedDate, -1))}
            aria-label="Previous day"
            className="h-11 w-11 flex items-center justify-center text-[#334155] hover:bg-[#F1F5F9] rounded-xl cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate(todayStr)}
            className={`h-11 px-4 text-sm font-semibold rounded-xl transition-colors cursor-pointer ${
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
            className="h-11 w-11 flex items-center justify-center text-[#334155] hover:bg-[#F1F5F9] rounded-xl cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Simple Progress Summary + Reminder Sound Bar */}
      <div className="bg-white border-2 border-[#E2E8F0] rounded-2xl sm:rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-[#DCFCE7] text-[#15803D] flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <p className="text-lg font-bold text-[#0F172A] tabular-nums">
              {takenCount} of {slots.length} taken today
            </p>
            <p className="text-sm text-[#475569]">
              {overdueSlots.length > 0
                ? `${overdueSlots.length} medicine needs your attention`
                : 'You are doing great'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onAddMedication}
            className="col-span-2 sm:col-span-1 h-11 px-4 inline-flex items-center justify-center gap-2 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Add Medicine</span>
          </button>
          <button
            type="button"
            onClick={onEnableReminders}
            disabled={alertsAreOn || notifPermission === 'unsupported'}
            className={`h-11 px-3 sm:px-4 inline-flex items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:cursor-default ${
              alertsAreOn
                ? 'bg-[#DCFCE7] text-[#15803D]'
                : 'bg-[#0F766E] hover:bg-[#115E59] text-white'
            }`}
          >
            {alertsAreOn ? <BellRing className="w-4 h-4 shrink-0" /> : <Bell className="w-4 h-4 shrink-0" />}
            <span>{alertsAreOn ? 'Alerts On' : 'Alerts'}</span>
          </button>
          <button
            type="button"
            onClick={() => playGentleReminderChime()}
            className="h-11 px-3 sm:px-4 inline-flex items-center justify-center gap-2 rounded-xl bg-white border-2 border-[#CBD5E1] hover:bg-[#F8FAFC] text-[#0F172A] text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            <Volume2 className="w-4 h-4 text-[#0F766E] shrink-0" />
            <span>Test Sound</span>
          </button>
        </div>
      </div>

      {/* Prominent Missed / Overdue Medicine Alert */}
      {overdueSlots.length > 0 && (
        <section
          role="alert"
          className="bg-[#FEF2F2] border-2 border-[#FCA5A5] rounded-2xl sm:rounded-3xl p-4 sm:p-6 space-y-3.5 sm:space-y-4"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="w-7 h-7 text-[#DC2626] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#B91C1C] uppercase tracking-wide">
                Overdue Medicine
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#7F1D1D] mt-0.5">
                {overdueSlots[0].rx.medicationName}{' '}
                <span className="font-normal">{overdueSlots[0].rx.dosage}</span>
              </h2>
              <p className="text-base text-[#7F1D1D] mt-1">
                Scheduled for <span className="font-mono font-semibold tabular-nums">{formatTimeDisplay(overdueSlots[0].scheduledTime)}</span>.
                {' '}Did you already take it?
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handleLogDose(overdueSlots[0], 'taken')}
              disabled={savingSlotKey === overdueSlots[0].slotKey}
              className="h-14 inline-flex items-center justify-center gap-2.5 rounded-2xl bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 text-white text-lg font-bold transition-colors cursor-pointer"
            >
              <Check className="w-6 h-6" />
              <span>I Took It Now</span>
            </button>
            <button
              type="button"
              onClick={() => onCallPharmacist(overdueSlots[0].rx)}
              className="h-14 inline-flex items-center justify-center gap-2.5 rounded-2xl bg-white border-2 border-[#FCA5A5] hover:bg-red-50 text-[#B91C1C] text-base font-semibold transition-colors cursor-pointer"
            >
              <PhoneCall className="w-5 h-5" />
              <span>Call Pharmacist</span>
            </button>
          </div>
          {canSpeak() && (
            <button
              type="button"
              onClick={() => handleToggleSpeak(overdueSlots[0])}
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#991B1B] hover:underline cursor-pointer"
            >
              {speakingSlotKey === overdueSlots[0].slotKey ? (
                <Square className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
              <span>
                {speakingSlotKey === overdueSlots[0].slotKey ? 'Stop reading' : 'Read this aloud'}
              </span>
            </button>
          )}
        </section>
      )}

      {/* Hero Next Medicine Card */}
      {selectedDate === todayStr && activeHeroSlot && (
        <section
          aria-label="Next medicine"
          className={`rounded-2xl sm:rounded-3xl border-2 p-4 sm:p-7 space-y-4 sm:space-y-5 ${
            activeHeroSlot.status === 'due_soon'
              ? 'bg-[#FFFBEB] border-[#FCD34D]'
              : 'bg-white border-[#86EFAC]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p
              className={`text-xs sm:text-sm font-bold uppercase tracking-wide ${
                activeHeroSlot.status === 'due_soon' ? 'text-[#B45309]' : 'text-[#15803D]'
              }`}
            >
              {activeHeroSlot.status === 'due_soon'
                ? activeHeroSlot.minutesFromNow <= 0
                  ? 'Time to take now'
                  : `Coming up in ${activeHeroSlot.minutesFromNow} min`
                : 'Your next medicine'}
            </p>
            <span className="font-mono text-lg sm:text-xl font-bold text-[#0F172A] tabular-nums">
              {formatTimeDisplay(activeHeroSlot.scheduledTime)}
            </span>
          </div>

          <div>
            <h2 className="font-display text-2xl sm:text-4xl font-bold text-[#0F172A] leading-tight">
              {activeHeroSlot.rx.medicationName}
            </h2>
            <p className="text-base sm:text-xl font-medium text-[#334155] mt-1 tabular-nums">
              {activeHeroSlot.rx.dosage} · {FOOD_META[activeHeroSlot.rx.withFood].label}
            </p>
            {activeHeroSlot.rx.instructions && (
              <p className="text-sm sm:text-base text-[#475569] mt-3 leading-relaxed bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3">
                {activeHeroSlot.rx.instructions}
              </p>
            )}
          </div>

          <div className="space-y-2.5 sm:space-y-3">
            <button
              type="button"
              onClick={() => handleLogDose(activeHeroSlot, 'taken')}
              disabled={savingSlotKey === activeHeroSlot.slotKey}
              className="w-full h-14 sm:h-16 inline-flex items-center justify-center gap-2.5 rounded-2xl bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 text-white text-lg sm:text-xl font-bold transition-colors cursor-pointer"
            >
              <Check className="w-6 h-6 sm:w-7 sm:h-7" />
              <span>
                {savingSlotKey === activeHeroSlot.slotKey ? 'Saving...' : 'I Took It'}
              </span>
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => handleSnooze(activeHeroSlot)}
                className="h-12 px-3 inline-flex items-center justify-center gap-2 rounded-2xl bg-white border-2 border-[#CBD5E1] hover:bg-[#F8FAFC] text-[#0F172A] text-sm font-semibold transition-colors cursor-pointer"
              >
                <Clock className="w-4 h-4 text-[#B45309]" />
                <span>Remind in 15 min</span>
              </button>

              {canSpeak() && (
                <button
                  type="button"
                  onClick={() => handleToggleSpeak(activeHeroSlot)}
                  className="h-12 px-3 inline-flex items-center justify-center gap-2 rounded-2xl bg-white border-2 border-[#CBD5E1] hover:bg-[#F8FAFC] text-[#0F172A] text-sm font-semibold transition-colors cursor-pointer"
                >
                  {speakingSlotKey === activeHeroSlot.slotKey ? (
                    <Square className="w-4 h-4 text-[#0F766E]" />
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
                className="h-12 px-3 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#F0FDFA] border-2 border-[#99F6E4] hover:bg-[#CCFBF1] text-[#0F766E] text-sm font-semibold transition-colors cursor-pointer"
              >
                <PhoneCall className="w-4 h-4" />
                <span>Call Pharmacist</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Snoozed reminder note */}
      {activeSnoozedEntries.length > 0 && (
        <div className="bg-[#FFFBEB] border border-[#FCD34D] rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-medium text-[#92400E]">
            Reminder snoozed for {activeSnoozedEntries[0].rx.medicationName} until{' '}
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
            className="text-sm font-semibold text-[#B45309] hover:underline cursor-pointer"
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
          <div className="bg-[#DCFCE7] border-2 border-[#86EFAC] rounded-2xl sm:rounded-3xl p-6 sm:p-8 text-center space-y-2">
            <CheckCircle2 className="w-12 h-12 text-[#15803D] mx-auto" />
            <h2 className="font-display text-2xl font-bold text-[#14532D]">
              All done for today
            </h2>
            <p className="text-base text-[#166534]">
              You have finished every medicine on your list for today.
            </p>
          </div>
        )}

      {actionError && (
        <p className="text-base font-medium text-[#B91C1C]" role="alert">
          {actionError}
        </p>
      )}

      {slots.length === 0 ? (
        <div className="bg-white border-2 border-[#E2E8F0] rounded-2xl sm:rounded-3xl p-6 sm:p-8 text-center">
          <p className="text-lg font-bold text-[#0F172A]">No medicines scheduled for this day</p>
          <p className="text-base text-[#475569] mt-1">
            Tap Today above to see your regular schedule.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Right Now / Other Overdue */}
          {rightNowSlots.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-xl font-bold text-[#0F172A]">
                Also Needs Attention
              </h2>
              <div className="space-y-3">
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

          {/* Later Today */}
          {laterSlots.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-xl font-bold text-[#0F172A]">
                Later Today
              </h2>
              <div className="space-y-3">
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

          {/* Done Today */}
          {doneSlots.length > 0 && (
            <section className="bg-white border-2 border-[#E2E8F0] rounded-3xl overflow-hidden">
              <button
                type="button"
                onClick={() => setShowDoneList((prev) => !prev)}
                className="w-full px-4 sm:px-6 py-4 flex items-center justify-between text-left hover:bg-[#F8FAFC] transition-colors cursor-pointer"
              >
                <span className="font-display text-lg font-bold text-[#0F172A]">
                  Done Today ({doneSlots.length})
                </span>
                <span className="text-sm font-semibold text-[#0F766E]">
                  {showDoneList ? 'Hide' : 'Show'}
                </span>
              </button>

              {showDoneList && (
                <div className="divide-y divide-[#E2E8F0] border-t border-[#E2E8F0]">
                  {doneSlots.map((slot) => (
                    <div
                      key={slot.slotKey}
                      className="px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-lg font-bold text-[#0F172A]">
                          {slot.rx.medicationName}{' '}
                          <span className="font-normal text-[#475569]">{slot.rx.dosage}</span>
                        </p>
                        <p className="text-sm text-[#64748B] font-mono tabular-nums">
                          {formatTimeDisplay(slot.scheduledTime)}
                        </p>
                      </div>

                      <div className="flex items-center gap-3">
                        {slot.status === 'taken' && (
                          <span className="inline-flex items-center gap-1.5 text-base font-bold text-[#15803D]">
                            <Check className="w-5 h-5" />
                            <span>Taken</span>
                          </span>
                        )}
                        {slot.status === 'missed' && (
                          <span className="inline-flex items-center gap-1.5 text-base font-bold text-[#B91C1C]">
                            <XCircle className="w-5 h-5" />
                            <span>Missed</span>
                          </span>
                        )}
                        {slot.status === 'skipped' && (
                          <span className="text-base font-semibold text-[#475569]">Skipped</span>
                        )}

                        {slot.status !== 'taken' && (
                          <button
                            type="button"
                            onClick={() => handleLogDose(slot, 'taken')}
                            disabled={savingSlotKey === slot.slotKey}
                            className="h-11 px-4 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-sm font-semibold cursor-pointer"
                          >
                            Mark Taken
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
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
  return (
    <div className="bg-white border-2 border-[#E2E8F0] rounded-2xl sm:rounded-3xl p-4 sm:p-6 space-y-3.5 sm:space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-sm sm:text-base font-bold text-[#0F766E] tabular-nums">
            {formatTimeDisplay(slot.scheduledTime)}
          </p>
          <h3 className="font-display text-xl sm:text-2xl font-bold text-[#0F172A] mt-0.5 break-words">
            {slot.rx.medicationName}{' '}
            <span className="font-normal text-[#475569] tabular-nums">{slot.rx.dosage}</span>
          </h3>
          <p className="text-base text-[#475569] mt-1">
            {FOOD_META[slot.rx.withFood].label} · {PLAIN_FREQUENCY[slot.rx.frequency]}
          </p>
        </div>

        {canSpeak() && (
          <button
            type="button"
            onClick={onSpeak}
            aria-label={speaking ? 'Stop reading' : 'Read medicine aloud'}
            className="h-12 w-12 shrink-0 flex items-center justify-center rounded-2xl bg-[#F0FDFA] text-[#0F766E] hover:bg-[#CCFBF1] transition-colors cursor-pointer"
          >
            {speaking ? <Square className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={onTake}
          disabled={saving}
          className="h-13 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 text-white text-base font-semibold transition-colors cursor-pointer"
        >
          <Check className="w-5 h-5" />
          <span>{saving ? 'Saving...' : 'I Took It'}</span>
        </button>

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={onSkip}
            disabled={saving}
            className="h-13 rounded-2xl bg-white border-2 border-[#CBD5E1] hover:bg-[#F8FAFC] text-[#334155] text-sm font-semibold transition-colors cursor-pointer"
          >
            Skip
          </button>
          <button
            type="button"
            onClick={onMissed}
            disabled={saving}
            className="h-13 rounded-2xl bg-white border-2 border-[#CBD5E1] hover:bg-red-50 hover:text-[#B91C1C] text-[#334155] text-sm font-semibold transition-colors cursor-pointer"
          >
            Missed
          </button>
          <button
            type="button"
            onClick={onCall}
            aria-label="Call pharmacist"
            className="h-13 rounded-2xl bg-[#F0FDFA] border-2 border-[#99F6E4] hover:bg-[#CCFBF1] text-[#0F766E] flex items-center justify-center transition-colors cursor-pointer"
          >
            <PhoneCall className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
