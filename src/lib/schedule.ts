import {
  type ComputedSlotStatus,
  type DosageFrequency,
  type DoseLog,
  type FoodInstruction,
  type MedicationForm,
  type Prescription,
  type ScheduledDoseSlot,
} from '../types/medication';

export const FREQUENCY_META: Record<
  DosageFrequency,
  { label: string; shortLabel: string; defaultTimes: string[]; dosesPerDay: number }
> = {
  once_daily: {
    label: 'Once daily',
    shortLabel: '1× daily',
    defaultTimes: ['08:00'],
    dosesPerDay: 1,
  },
  twice_daily: {
    label: 'Twice daily',
    shortLabel: '2× daily',
    defaultTimes: ['08:00', '20:00'],
    dosesPerDay: 2,
  },
  three_times_daily: {
    label: 'Three times daily',
    shortLabel: '3× daily',
    defaultTimes: ['08:00', '14:00', '20:00'],
    dosesPerDay: 3,
  },
  four_times_daily: {
    label: 'Four times daily',
    shortLabel: '4× daily',
    defaultTimes: ['08:00', '12:00', '16:00', '20:00'],
    dosesPerDay: 4,
  },
  every_12_hours: {
    label: 'Every 12 hours',
    shortLabel: 'q12h',
    defaultTimes: ['07:00', '19:00'],
    dosesPerDay: 2,
  },
  every_8_hours: {
    label: 'Every 8 hours',
    shortLabel: 'q8h',
    defaultTimes: ['06:00', '14:00', '22:00'],
    dosesPerDay: 3,
  },
  weekly: {
    label: 'Once weekly',
    shortLabel: 'Weekly',
    defaultTimes: ['09:00'],
    dosesPerDay: 1 / 7,
  },
  as_needed: {
    label: 'As needed (PRN)',
    shortLabel: 'PRN',
    defaultTimes: ['09:00'],
    dosesPerDay: 1,
  },
};

export const FOOD_META: Record<FoodInstruction, { label: string; shortLabel: string }> = {
  with_food: { label: 'Take with food', shortLabel: 'With food' },
  empty_stomach: { label: 'Take on an empty stomach', shortLabel: 'Empty stomach' },
  before_bed: { label: 'Take before bedtime', shortLabel: 'Before bed' },
  anytime: { label: 'With or without food', shortLabel: 'Anytime' },
};

export const FORM_LABELS: Record<MedicationForm, string> = {
  tablet: 'Tablet',
  capsule: 'Capsule',
  liquid: 'Liquid suspension',
  inhaler: 'Inhaler',
  injection: 'Injection',
  drops: 'Drops',
  patch: 'Transdermal patch',
  cream: 'Topical cream',
};

export interface CatalogMedication {
  medicationName: string;
  genericName: string;
  dosage: string;
  form: MedicationForm;
  frequency: DosageFrequency;
  timesOfDay: string[];
  durationDays: number;
  withFood: FoodInstruction;
  instructions: string;
  warnings: string;
  refillsTotal: number;
}

// Clinical quick-fill reference library for pharmacists when authoring digital prescriptions
export const MEDICATION_CATALOG: CatalogMedication[] = [
  {
    medicationName: 'Amoxicillin',
    genericName: 'Amoxicillin trihydrate',
    dosage: '500 mg',
    form: 'capsule',
    frequency: 'three_times_daily',
    timesOfDay: ['08:00', '14:00', '20:00'],
    durationDays: 10,
    withFood: 'with_food',
    instructions: 'Swallow whole with a full glass of water. Complete the entire course even if symptoms improve early.',
    warnings: 'Contact your pharmacist if you develop a rash, hives, or persistent stomach upset.',
    refillsTotal: 0,
  },
  {
    medicationName: 'Lisinopril',
    genericName: 'Lisinopril',
    dosage: '10 mg',
    form: 'tablet',
    frequency: 'once_daily',
    timesOfDay: ['08:00'],
    durationDays: 90,
    withFood: 'anytime',
    instructions: 'Take at the same time each morning to maintain steady blood pressure control. Stay well hydrated.',
    warnings: 'Avoid potassium supplements without checking first. Report dizziness or a persistent dry cough.',
    refillsTotal: 3,
  },
  {
    medicationName: 'Metformin ER',
    genericName: 'Metformin hydrochloride',
    dosage: '500 mg',
    form: 'tablet',
    frequency: 'twice_daily',
    timesOfDay: ['08:00', '19:00'],
    durationDays: 90,
    withFood: 'with_food',
    instructions: 'Take with morning and evening meals to reduce stomach discomfort. Do not crush or chew extended-release tablets.',
    warnings: 'Limit alcohol intake. Seek prompt care for unusual muscle pain, fatigue, or shortness of breath.',
    refillsTotal: 3,
  },
  {
    medicationName: 'Atorvastatin',
    genericName: 'Atorvastatin calcium',
    dosage: '20 mg',
    form: 'tablet',
    frequency: 'once_daily',
    timesOfDay: ['21:30'],
    durationDays: 90,
    withFood: 'before_bed',
    instructions: 'Take once nightly. Consistent evening dosing supports optimal cholesterol reduction.',
    warnings: 'Avoid large quantities of grapefruit juice. Notify your pharmacist about unexplained muscle soreness.',
    refillsTotal: 3,
  },
  {
    medicationName: 'Omeprazole',
    genericName: 'Omeprazole delayed-release',
    dosage: '20 mg',
    form: 'capsule',
    frequency: 'once_daily',
    timesOfDay: ['07:30'],
    durationDays: 30,
    withFood: 'empty_stomach',
    instructions: 'Take 30 minutes before breakfast. Swallow the capsule whole without opening or chewing.',
    warnings: 'Do not take concurrently with clopidogrel without pharmacist review.',
    refillsTotal: 2,
  },
  {
    medicationName: 'Albuterol Sulfate',
    genericName: 'Albuterol HFA',
    dosage: '90 mcg / actuation',
    form: 'inhaler',
    frequency: 'as_needed',
    timesOfDay: ['09:00'],
    durationDays: 30,
    withFood: 'anytime',
    instructions: 'Shake well before use. Inhale 1 to 2 puffs as needed for shortness of breath or wheezing.',
    warnings: 'Seek medical advice if you need rescue puffs more than twice weekly outside exercise.',
    refillsTotal: 2,
  },
];

export function formatDateISO(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysToDateStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return formatDateISO(dt);
}

export function daysBetween(startDateStr: string, endDateStr: string): number {
  const [sy, sm, sd] = startDateStr.split('-').map(Number);
  const [ey, em, ed] = endDateStr.split('-').map(Number);
  const start = new Date(sy, sm - 1, sd).getTime();
  const end = new Date(ey, em - 1, ed).getTime();
  return Math.round((end - start) / 86400000);
}

export function calculateEndDate(startDate: string, durationDays: number): string {
  return addDaysToDateStr(startDate, Math.max(0, durationDays - 1));
}

export function calculateTotalDoses(
  frequency: DosageFrequency,
  timesCount: number,
  durationDays: number,
): number {
  const clampedDays = Math.max(1, Math.min(365, Math.round(durationDays)));
  if (frequency === 'weekly') {
    return Math.max(1, Math.min(1500, Math.ceil(clampedDays / 7) * Math.max(1, timesCount)));
  }
  if (frequency === 'as_needed') {
    return Math.max(1, Math.min(1500, clampedDays));
  }
  return Math.max(1, Math.min(1500, clampedDays * Math.max(1, timesCount)));
}

export function makeDoseId(scheduledDate: string, scheduledTime: string): string {
  return `${scheduledDate}_${scheduledTime.replace(':', '')}`;
}

export function formatTimeDisplay(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const period = h >= 12 ? 'PM' : 'AM';
  const displayHour = h % 12 === 0 ? 12 : h % 12;
  return `${displayHour}:${mStr} ${period}`;
}

export function formatShortDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatFullDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export function getPeriodForTime(hhmm: string): 'morning' | 'afternoon' | 'evening' | 'bedtime' {
  const hour = Number(hhmm.split(':')[0]);
  if (hour < 12) return 'morning';
  if (hour < 17) return 'afternoon';
  if (hour < 21) return 'evening';
  return 'bedtime';
}

export function isPrescriptionScheduledOnDate(rx: Prescription, dateStr: string): boolean {
  if (rx.status !== 'active') return false;
  if (dateStr < rx.startDate || dateStr > rx.endDate) return false;
  if (rx.frequency === 'weekly') {
    const diff = daysBetween(rx.startDate, dateStr);
    return diff >= 0 && diff % 7 === 0;
  }
  return true;
}

export function computeSlotStatus(
  scheduledDate: string,
  scheduledTime: string,
  logged: DoseLog | undefined,
  now: Date = new Date(),
): { status: ComputedSlotStatus; minutesFromNow: number } {
  const [y, m, d] = scheduledDate.split('-').map(Number);
  const [hh, mm] = scheduledTime.split(':').map(Number);
  const scheduled = new Date(y, m - 1, d, hh, mm, 0, 0);
  const minutesFromNow = Math.round((scheduled.getTime() - now.getTime()) / 60000);

  if (logged) {
    return { status: logged.status, minutesFromNow };
  }

  if (minutesFromNow < -30) {
    return { status: 'overdue', minutesFromNow };
  }
  if (minutesFromNow <= 60) {
    return { status: 'due_soon', minutesFromNow };
  }
  return { status: 'upcoming', minutesFromNow };
}

export function buildScheduleForDate(
  prescriptions: Prescription[],
  logsByRx: Record<string, Record<string, DoseLog>>,
  dateStr: string,
  now: Date = new Date(),
): ScheduledDoseSlot[] {
  const slots: ScheduledDoseSlot[] = [];

  for (const rx of prescriptions) {
    if (!isPrescriptionScheduledOnDate(rx, dateStr)) continue;
    const rxLogs = logsByRx[rx.rxId] || {};
    for (const time of rx.timesOfDay) {
      const doseId = makeDoseId(dateStr, time);
      const logged = rxLogs[doseId];
      const { status, minutesFromNow } = computeSlotStatus(dateStr, time, logged, now);
      slots.push({
        slotKey: `${rx.rxId}_${doseId}`,
        doseId,
        rx,
        scheduledDate: dateStr,
        scheduledTime: time,
        period: getPeriodForTime(time),
        status,
        logged,
        minutesFromNow,
      });
    }
  }

  return slots.sort((a, b) => a.scheduledTime.localeCompare(b.scheduledTime));
}

export function getAdherencePercent(taken: number, missed: number): number | null {
  const denom = taken + missed;
  if (denom <= 0) return null;
  return Math.round((taken / denom) * 100);
}

export function buildDailyAdherenceSeries(
  prescriptions: Prescription[],
  logsByRx: Record<string, Record<string, DoseLog>>,
  days: number,
  now: Date = new Date(),
): { date: string; label: string; scheduled: number; taken: number; missed: number; rate: number | null }[] {
  const result = [];
  const todayStr = formatDateISO(now);

  for (let i = days - 1; i >= 0; i--) {
    const dateStr = addDaysToDateStr(todayStr, -i);
    const activeForDay = prescriptions.filter(
      (rx) =>
        (rx.status === 'active' || rx.status === 'completed') &&
        dateStr >= rx.startDate &&
        dateStr <= rx.endDate &&
        (rx.frequency !== 'weekly' || daysBetween(rx.startDate, dateStr) % 7 === 0),
    );

    let scheduled = 0;
    let taken = 0;
    let missed = 0;

    for (const rx of activeForDay) {
      const rxLogs = logsByRx[rx.rxId] || {};
      for (const time of rx.timesOfDay) {
        const doseId = makeDoseId(dateStr, time);
        const log = rxLogs[doseId];
        scheduled += 1;
        if (log?.status === 'taken') taken += 1;
        else if (log?.status === 'missed') missed += 1;
        else if (dateStr < todayStr) missed += 1;
      }
    }

    const rate = scheduled > 0 ? Math.round((taken / scheduled) * 100) : null;
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const label =
      days <= 7
        ? dt.toLocaleDateString('en-US', { weekday: 'short' })
        : dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

    result.push({ date: dateStr, label, scheduled, taken, missed, rate });
  }

  return result;
}

export function generateCareCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `CRX-${suffix}`;
}

export function generateRxNumber(): string {
  const year = new Date().getFullYear();
  const num = Math.floor(1000 + Math.random() * 9000);
  return `RX-${year}-${num}`;
}

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function makeDisplayLabel(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Patient';
  if (parts.length === 1) return parts[0].slice(0, 80);
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`.slice(0, 80);
}

export function exportMedicationHistoryCsv(
  prescriptions: Prescription[],
  logs: DoseLog[],
): void {
  const escapeCsv = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rxById = new Map(prescriptions.map((r) => [r.rxId, r]));
  const header = ['Date', 'Time', 'Medication', 'Dosage', 'Prescription Number', 'Status', 'Note'];
  const rows = [...logs]
    .sort((a, b) =>
      `${b.scheduledDate} ${b.scheduledTime}`.localeCompare(`${a.scheduledDate} ${a.scheduledTime}`),
    )
    .map((log) => {
      const rx = rxById.get(log.rxId);
      return [
        log.scheduledDate,
        log.scheduledTime,
        log.medicationName,
        log.dosage,
        rx?.rxNumber ?? log.rxId,
        log.status,
        log.note,
      ]
        .map(escapeCsv)
        .join(',');
    });

  const csv = [header.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `pharmamate-medication-history-${formatDateISO(new Date())}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
