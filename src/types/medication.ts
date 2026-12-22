import type { AppTimestamp } from '../lib/supabase';

export type WorkspaceMode = 'patient' | 'pharmacist';

export type MedicationForm =
  | 'tablet'
  | 'capsule'
  | 'liquid'
  | 'inhaler'
  | 'injection'
  | 'drops'
  | 'patch'
  | 'cream';

export type DosageFrequency =
  | 'once_daily'
  | 'twice_daily'
  | 'three_times_daily'
  | 'four_times_daily'
  | 'every_12_hours'
  | 'every_8_hours'
  | 'as_needed'
  | 'weekly';

export type FoodInstruction = 'with_food' | 'empty_stomach' | 'before_bed' | 'anytime';

export type PrescriptionStatus = 'active' | 'paused' | 'completed' | 'discontinued';

export type DoseStatus = 'taken' | 'missed' | 'skipped';

export type ComputedSlotStatus =
  | 'taken'
  | 'missed'
  | 'skipped'
  | 'overdue'
  | 'due_soon'
  | 'upcoming';

export type RefillStatus = 'pending' | 'approved' | 'declined';

// Validation constants synced verbatim with firebase-blueprint.json & firestore.rules
export const FIELD_LIMITS = {
  idMax: 128,
  displayNameMax: 100,
  emailMax: 150,
  pharmacyNameMax: 120,
  licenseNumberMax: 60,
  phoneMax: 32,
  displayLabelMax: 80,
  rxNumberMax: 32,
  medicationNameMax: 120,
  genericNameMax: 120,
  dosageMax: 60,
  instructionsMax: 600,
  warningsMax: 400,
  doseNoteMax: 300,
  messageBodyMax: 1000,
  refillNoteMax: 400,
  timesMax: 4,
  durationMin: 1,
  durationMax: 365,
  refillsMax: 12,
  totalDosesMax: 1500,
} as const;

export const PATTERNS = {
  id: /^[a-zA-Z0-9_-]+$/,
  careCode: /^CRX-[A-Z0-9]{6}$/,
  rxNumber: /^RX-[A-Z0-9-]+$/,
  date: /^\d{4}-\d{2}-\d{2}$/,
  time: /^([01][0-9]|2[0-3]):[0-5][0-9]$/,
} as const;

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  pharmacyName: string;
  licenseNumber: string;
  phoneNumber?: string;
  careCode: string;
  preferredWorkspace: WorkspaceMode;
  roleLocked?: boolean;
  notificationsEnabled: boolean;
  createdAt: AppTimestamp;
  updatedAt: AppTimestamp;
}

export interface CareCodeRecord {
  code: string;
  patientId: string;
  displayLabel: string;
  createdAt: AppTimestamp;
  updatedAt: AppTimestamp;
}

export interface Prescription {
  rxId: string;
  rxNumber: string;
  pharmacistId: string;
  pharmacistName: string;
  pharmacyName: string;
  pharmacistPhone?: string;
  patientId: string;
  patientName: string;
  patientCareCode: string;
  patientPhone?: string;
  medicationName: string;
  genericName: string;
  dosage: string;
  form: MedicationForm;
  frequency: DosageFrequency;
  timesOfDay: string[];
  durationDays: number;
  startDate: string;
  endDate: string;
  withFood: FoodInstruction;
  instructions: string;
  warnings: string;
  refillsTotal: number;
  refillsUsed: number;
  status: PrescriptionStatus;
  totalDoses: number;
  dosesTaken: number;
  dosesMissed: number;
  createdAt: AppTimestamp;
  updatedAt: AppTimestamp;
}

export interface DoseLog {
  doseId: string;
  rxId: string;
  patientId: string;
  pharmacistId: string;
  medicationName: string;
  dosage: string;
  scheduledDate: string;
  scheduledTime: string;
  status: DoseStatus;
  note: string;
  recordedAt: AppTimestamp;
  updatedAt: AppTimestamp;
}

export interface RxMessage {
  messageId: string;
  rxId: string;
  senderId: string;
  senderName: string;
  senderRole: WorkspaceMode;
  patientId: string;
  pharmacistId: string;
  body: string;
  isRead: boolean;
  createdAt: AppTimestamp;
  updatedAt: AppTimestamp;
}

export interface RefillRequest {
  reqId: string;
  rxId: string;
  rxNumber: string;
  medicationName: string;
  patientId: string;
  patientName: string;
  pharmacistId: string;
  status: RefillStatus;
  patientNote: string;
  pharmacistNote: string;
  createdAt: AppTimestamp;
  updatedAt: AppTimestamp;
}

export interface ScheduledDoseSlot {
  slotKey: string;
  doseId: string;
  rx: Prescription;
  scheduledDate: string;
  scheduledTime: string;
  period: 'morning' | 'afternoon' | 'evening' | 'bedtime';
  status: ComputedSlotStatus;
  logged?: DoseLog;
  minutesFromNow: number;
}

export interface AppNotification {
  id: string;
  kind: 'missed' | 'due_soon' | 'refill' | 'message' | 'prescription';
  title: string;
  detail: string;
  timestampLabel: string;
  rxId?: string;
}

export interface IssuePrescriptionInput {
  patientId: string;
  patientName: string;
  patientCareCode: string;
  patientPhone?: string;
  pharmacistPhone?: string;
  medicationName: string;
  genericName: string;
  dosage: string;
  form: MedicationForm;
  frequency: DosageFrequency;
  timesOfDay: string[];
  durationDays: number;
  startDate: string;
  withFood: FoodInstruction;
  instructions: string;
  warnings: string;
  refillsTotal: number;
}
