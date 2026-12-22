import {
  FIELD_LIMITS,
  PATTERNS,
  type CareCodeRecord,
  type DosageFrequency,
  type DoseLog,
  type DoseStatus,
  type FoodInstruction,
  type IssuePrescriptionInput,
  type MedicationForm,
  type Prescription,
  type PrescriptionStatus,
  type RefillRequest,
  type RefillStatus,
  type RxMessage,
  type UserProfile,
  type WorkspaceMode,
} from '../types/medication';
import { supabase, toAppTimestamp } from './supabase';
import {
  addDaysToDateStr,
  calculateEndDate,
  calculateTotalDoses,
  formatDateISO,
  generateCareCode,
  generateRxNumber,
  makeDisplayLabel,
  makeDoseId,
  makeSafeId,
} from './schedule';

export interface AuthUserSummary {
  uid: string;
  email: string | null;
  displayName: string | null;
}

type DbRow = Record<string, unknown>;

const localBus = new EventTarget();
function notifyLocalChange(topic: string): void {
  localBus.dispatchEvent(new Event(topic));
}

function clampStr(value: string, max: number): string {
  return value.trim().slice(0, max);
}

function mapProfile(row: DbRow): UserProfile {
  return {
    uid: String(row.uid),
    displayName: String(row.display_name || 'Pharmamate Member'),
    email: String(row.email || ''),
    pharmacyName: String(row.pharmacy_name || ''),
    licenseNumber: String(row.license_number || ''),
    phoneNumber: String(row.phone_number || ''),
    careCode: String(row.care_code || ''),
    preferredWorkspace: (row.preferred_workspace === 'pharmacist' ? 'pharmacist' : 'patient') as WorkspaceMode,
    roleLocked: Boolean(row.role_locked),
    notificationsEnabled: Boolean(row.notifications_enabled),
    createdAt: toAppTimestamp(row.created_at as string | null),
    updatedAt: toAppTimestamp(row.updated_at as string | null),
  };
}

function mapCareCode(row: DbRow): CareCodeRecord {
  return {
    code: String(row.code),
    patientId: String(row.patient_id),
    displayLabel: String(row.display_label || ''),
    createdAt: toAppTimestamp(row.created_at as string | null),
    updatedAt: toAppTimestamp(row.updated_at as string | null),
  };
}

function mapPrescription(row: DbRow): Prescription {
  return {
    rxId: String(row.rx_id),
    rxNumber: String(row.rx_number),
    pharmacistId: String(row.pharmacist_id),
    pharmacistName: String(row.pharmacist_name || 'Pharmacist'),
    pharmacyName: String(row.pharmacy_name || 'Pharmamate Clinical Pharmacy'),
    pharmacistPhone: String(row.pharmacist_phone || ''),
    patientId: String(row.patient_id),
    patientName: String(row.patient_name || 'Patient'),
    patientCareCode: String(row.patient_care_code || ''),
    patientPhone: String(row.patient_phone || ''),
    medicationName: String(row.medication_name),
    genericName: String(row.generic_name || ''),
    dosage: String(row.dosage),
    form: (row.form || 'tablet') as MedicationForm,
    frequency: (row.frequency || 'once_daily') as DosageFrequency,
    timesOfDay: Array.isArray(row.times_of_day) ? row.times_of_day.map(String) : ['08:00'],
    durationDays: Number(row.duration_days) || 7,
    startDate: String(row.start_date),
    endDate: String(row.end_date),
    withFood: (row.with_food || 'anytime') as FoodInstruction,
    instructions: String(row.instructions || ''),
    warnings: String(row.warnings || ''),
    refillsTotal: Number(row.refills_total) || 0,
    refillsUsed: Number(row.refills_used) || 0,
    status: (row.status || 'active') as PrescriptionStatus,
    totalDoses: Number(row.total_doses) || 0,
    dosesTaken: Number(row.doses_taken) || 0,
    dosesMissed: Number(row.doses_missed) || 0,
    createdAt: toAppTimestamp(row.created_at as string | null),
    updatedAt: toAppTimestamp(row.updated_at as string | null),
  };
}

function mapDoseLog(row: DbRow): DoseLog {
  return {
    doseId: String(row.dose_id),
    rxId: String(row.rx_id),
    patientId: String(row.patient_id),
    pharmacistId: String(row.pharmacist_id),
    medicationName: String(row.medication_name),
    dosage: String(row.dosage),
    scheduledDate: String(row.scheduled_date),
    scheduledTime: String(row.scheduled_time),
    status: (row.status || 'taken') as DoseStatus,
    note: String(row.note || ''),
    recordedAt: toAppTimestamp(row.recorded_at as string | null),
    updatedAt: toAppTimestamp(row.updated_at as string | null),
  };
}

function mapMessage(row: DbRow): RxMessage {
  return {
    messageId: String(row.message_id),
    rxId: String(row.rx_id),
    senderId: String(row.sender_id),
    senderName: String(row.sender_name || 'Member'),
    senderRole: (row.sender_role === 'pharmacist' ? 'pharmacist' : 'patient') as WorkspaceMode,
    patientId: String(row.patient_id),
    pharmacistId: String(row.pharmacist_id),
    body: String(row.body || ''),
    isRead: Boolean(row.is_read),
    createdAt: toAppTimestamp(row.created_at as string | null),
    updatedAt: toAppTimestamp(row.updated_at as string | null),
  };
}

function mapRefillRequest(row: DbRow): RefillRequest {
  return {
    reqId: String(row.req_id),
    rxId: String(row.rx_id),
    rxNumber: String(row.rx_number),
    medicationName: String(row.medication_name),
    patientId: String(row.patient_id),
    patientName: String(row.patient_name || 'Patient'),
    pharmacistId: String(row.pharmacist_id),
    status: (row.status || 'pending') as RefillStatus,
    patientNote: String(row.patient_note || ''),
    pharmacistNote: String(row.pharmacist_note || ''),
    createdAt: toAppTimestamp(row.created_at as string | null),
    updatedAt: toAppTimestamp(row.updated_at as string | null),
  };
}

function scopeColumn(scopeField: 'patientId' | 'pharmacistId'): 'patient_id' | 'pharmacist_id' {
  return scopeField === 'patientId' ? 'patient_id' : 'pharmacist_id';
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('uid', uid)
    .maybeSingle();
  if (error) {
    console.error('Supabase fetchUserProfile error:', error);
    throw error;
  }
  return data ? mapProfile(data as DbRow) : null;
}

export async function ensureUserProfile(
  user: AuthUserSummary,
  role: WorkspaceMode = 'patient',
): Promise<UserProfile> {
  const existing = await fetchUserProfile(user.uid);
  if (existing) {
    return existing;
  }

  const displayName = clampStr(
    user.displayName || user.email?.split('@')[0] || 'Pharmamate Member',
    FIELD_LIMITS.displayNameMax,
  );
  const email = clampStr(user.email || '', FIELD_LIMITS.emailMax);

  let careCode = generateCareCode();
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data: existingCode } = await supabase
      .from('care_codes')
      .select('code')
      .eq('code', careCode)
      .maybeSingle();
    if (!existingCode) break;
    careCode = generateCareCode();
  }

  const nowIso = new Date().toISOString();
  const { data: createdProfile, error: profileErr } = await supabase
    .from('profiles')
    .insert({
      uid: user.uid,
      display_name: displayName,
      email,
      pharmacy_name: '',
      license_number: '',
      phone_number: '',
      care_code: careCode,
      preferred_workspace: role,
      role_locked: true,
      notifications_enabled: false,
      created_at: nowIso,
      updated_at: nowIso,
    })
    .select('*')
    .single();

  if (profileErr) {
    console.error('Supabase ensureUserProfile error:', profileErr);
    throw profileErr;
  }

  const { error: codeErr } = await supabase.from('care_codes').upsert({
    code: careCode,
    patient_id: user.uid,
    display_label: makeDisplayLabel(displayName),
    created_at: nowIso,
    updated_at: nowIso,
  });

  if (codeErr) {
    console.error('Supabase care_codes upsert error:', codeErr);
  }

  return mapProfile(createdProfile as DbRow);
}

export async function updateUserProfile(
  uid: string,
  careCode: string,
  updates: {
    displayName?: string;
    pharmacyName?: string;
    licenseNumber?: string;
    phoneNumber?: string;
    preferredWorkspace?: WorkspaceMode;
    roleLocked?: boolean;
    notificationsEnabled?: boolean;
  },
): Promise<void> {
  const nowIso = new Date().toISOString();
  const payload: DbRow = { updated_at: nowIso };
  if (updates.displayName !== undefined) {
    payload.display_name = clampStr(updates.displayName, FIELD_LIMITS.displayNameMax) || 'Member';
  }
  if (updates.pharmacyName !== undefined) {
    payload.pharmacy_name = clampStr(updates.pharmacyName, FIELD_LIMITS.pharmacyNameMax);
  }
  if (updates.licenseNumber !== undefined) {
    payload.license_number = clampStr(updates.licenseNumber, FIELD_LIMITS.licenseNumberMax);
  }
  if (updates.phoneNumber !== undefined) {
    payload.phone_number = clampStr(updates.phoneNumber, FIELD_LIMITS.phoneMax);
  }
  if (updates.preferredWorkspace !== undefined) {
    payload.preferred_workspace = updates.preferredWorkspace;
  }
  if (updates.roleLocked !== undefined) {
    payload.role_locked = updates.roleLocked;
  }
  if (updates.notificationsEnabled !== undefined) {
    payload.notifications_enabled = updates.notificationsEnabled;
  }

  const { error } = await supabase.from('profiles').update(payload).eq('uid', uid);
  if (error) {
    console.error('Supabase updateUserProfile error:', error);
    throw error;
  }

  if (updates.displayName !== undefined && PATTERNS.careCode.test(careCode)) {
    const { error: codeErr } = await supabase
      .from('care_codes')
      .update({
        display_label: makeDisplayLabel(String(payload.display_name)),
        updated_at: nowIso,
      })
      .eq('code', careCode)
      .eq('patient_id', uid);
    if (codeErr) {
      console.error('Supabase update care_code label error:', codeErr);
    }
  }
}

export async function lookupCareCode(rawCode: string): Promise<CareCodeRecord | null> {
  const normalized = rawCode.trim().toUpperCase();
  if (!PATTERNS.careCode.test(normalized)) {
    return null;
  }
  const { data, error } = await supabase
    .from('care_codes')
    .select('*')
    .eq('code', normalized)
    .maybeSingle();
  if (error) {
    console.error('Supabase lookupCareCode error:', error);
    throw error;
  }
  return data ? mapCareCode(data as DbRow) : null;
}

export async function issuePrescription(
  pharmacist: UserProfile,
  input: IssuePrescriptionInput,
): Promise<string> {
  const rxId = makeSafeId('rx');
  const validTimes = input.timesOfDay
    .map((t) => t.trim())
    .filter((t) => PATTERNS.time.test(t))
    .slice(0, FIELD_LIMITS.timesMax);
  if (validTimes.length === 0) {
    throw new Error('At least one valid dosing time (HH:MM) is required.');
  }

  const durationDays = Math.max(
    FIELD_LIMITS.durationMin,
    Math.min(FIELD_LIMITS.durationMax, Math.round(input.durationDays)),
  );
  const refillsTotal = Math.max(0, Math.min(FIELD_LIMITS.refillsMax, Math.round(input.refillsTotal)));
  const endDate = calculateEndDate(input.startDate, durationDays);
  const totalDoses = calculateTotalDoses(input.frequency, validTimes.length, durationDays);
  const nowIso = new Date().toISOString();

  const { error } = await supabase.from('prescriptions').insert({
    rx_id: rxId,
    rx_number: generateRxNumber(),
    pharmacist_id: pharmacist.uid,
    pharmacist_name: clampStr(pharmacist.displayName, FIELD_LIMITS.displayNameMax) || 'Pharmacist',
    pharmacy_name: clampStr(
      pharmacist.pharmacyName || 'Pharmamate Clinical Pharmacy',
      FIELD_LIMITS.pharmacyNameMax,
    ),
    pharmacist_phone: clampStr(
      input.pharmacistPhone || pharmacist.phoneNumber || '',
      FIELD_LIMITS.phoneMax,
    ),
    patient_id: input.patientId,
    patient_name: clampStr(input.patientName, FIELD_LIMITS.displayNameMax) || 'Patient',
    patient_care_code: input.patientCareCode,
    patient_phone: clampStr(input.patientPhone || '', FIELD_LIMITS.phoneMax),
    medication_name: clampStr(input.medicationName, FIELD_LIMITS.medicationNameMax),
    generic_name: clampStr(input.genericName, FIELD_LIMITS.genericNameMax),
    dosage: clampStr(input.dosage, FIELD_LIMITS.dosageMax),
    form: input.form,
    frequency: input.frequency,
    times_of_day: validTimes,
    duration_days: durationDays,
    start_date: input.startDate,
    end_date: endDate,
    with_food: input.withFood,
    instructions: clampStr(input.instructions, FIELD_LIMITS.instructionsMax),
    warnings: clampStr(input.warnings, FIELD_LIMITS.warningsMax),
    refills_total: refillsTotal,
    refills_used: 0,
    status: 'active',
    total_doses: totalDoses,
    doses_taken: 0,
    doses_missed: 0,
    created_at: nowIso,
    updated_at: nowIso,
  });

  if (error) {
    console.error('Supabase issuePrescription error:', error);
    throw error;
  }

  notifyLocalChange('prescriptions');
  return rxId;
}

export async function updatePrescription(
  rxId: string,
  updates: {
    instructions?: string;
    warnings?: string;
    status?: PrescriptionStatus;
    refillsTotal?: number;
    pharmacistPhone?: string;
    patientPhone?: string;
  },
): Promise<void> {
  const payload: DbRow = { updated_at: new Date().toISOString() };
  if (updates.instructions !== undefined) {
    payload.instructions = clampStr(updates.instructions, FIELD_LIMITS.instructionsMax);
  }
  if (updates.warnings !== undefined) {
    payload.warnings = clampStr(updates.warnings, FIELD_LIMITS.warningsMax);
  }
  if (updates.status !== undefined) {
    payload.status = updates.status;
  }
  if (updates.refillsTotal !== undefined) {
    payload.refills_total = Math.max(
      0,
      Math.min(FIELD_LIMITS.refillsMax, Math.round(updates.refillsTotal)),
    );
  }
  if (updates.pharmacistPhone !== undefined) {
    payload.pharmacist_phone = clampStr(updates.pharmacistPhone, FIELD_LIMITS.phoneMax);
  }
  if (updates.patientPhone !== undefined) {
    payload.patient_phone = clampStr(updates.patientPhone, FIELD_LIMITS.phoneMax);
  }

  const { error } = await supabase.from('prescriptions').update(payload).eq('rx_id', rxId);
  if (error) {
    console.error('Supabase updatePrescription error:', error);
    throw error;
  }
  notifyLocalChange('prescriptions');
}

export async function logDoseAtomic(
  rx: Prescription,
  scheduledDate: string,
  scheduledTime: string,
  nextStatus: DoseStatus,
  note: string,
  previousLog?: DoseLog,
): Promise<void> {
  const doseId = makeDoseId(scheduledDate, scheduledTime);
  const cleanNote = clampStr(note, FIELD_LIMITS.doseNoteMax);
  const nowIso = new Date().toISOString();

  let takenDelta = 0;
  let missedDelta = 0;
  if (previousLog) {
    if (previousLog.status === 'taken') takenDelta -= 1;
    if (previousLog.status === 'missed') missedDelta -= 1;
  }
  if (nextStatus === 'taken') takenDelta += 1;
  if (nextStatus === 'missed') missedDelta += 1;

  const { error: logErr } = await supabase.from('dose_logs').upsert(
    {
      rx_id: rx.rxId,
      dose_id: doseId,
      patient_id: rx.patientId,
      pharmacist_id: rx.pharmacistId,
      medication_name: rx.medicationName,
      dosage: rx.dosage,
      scheduled_date: scheduledDate,
      scheduled_time: scheduledTime,
      status: nextStatus,
      note: cleanNote,
      recorded_at: previousLog ? previousLog.recordedAt.toISOString() : nowIso,
      updated_at: nowIso,
    },
    { onConflict: 'rx_id,dose_id' },
  );

  if (logErr) {
    console.error('Supabase logDoseAtomic upsert error:', logErr);
    throw logErr;
  }

  const rxUpdate: DbRow = { updated_at: nowIso };
  if (takenDelta !== 0) {
    rxUpdate.doses_taken = Math.max(0, rx.dosesTaken + takenDelta);
  }
  if (missedDelta !== 0) {
    rxUpdate.doses_missed = Math.max(0, rx.dosesMissed + missedDelta);
  }

  const { error: rxErr } = await supabase
    .from('prescriptions')
    .update(rxUpdate)
    .eq('rx_id', rx.rxId);
  if (rxErr) {
    console.error('Supabase logDoseAtomic prescription update error:', rxErr);
    throw rxErr;
  }

  notifyLocalChange(`doses:${rx.rxId}`);
  notifyLocalChange('prescriptions');
}

export async function sendRxMessage(
  rx: Prescription,
  sender: UserProfile,
  senderRole: WorkspaceMode,
  body: string,
): Promise<void> {
  const cleanBody = clampStr(body, FIELD_LIMITS.messageBodyMax);
  if (!cleanBody) return;
  const messageId = makeSafeId('msg');
  const nowIso = new Date().toISOString();

  const { error } = await supabase.from('rx_messages').insert({
    message_id: messageId,
    rx_id: rx.rxId,
    sender_id: sender.uid,
    sender_name: clampStr(sender.displayName, FIELD_LIMITS.displayNameMax) || 'Member',
    sender_role: senderRole,
    patient_id: rx.patientId,
    pharmacist_id: rx.pharmacistId,
    body: cleanBody,
    is_read: false,
    created_at: nowIso,
    updated_at: nowIso,
  });

  if (error) {
    console.error('Supabase sendRxMessage error:', error);
    throw error;
  }

  notifyLocalChange(`messages:${rx.rxId}`);
}

export async function markMessageRead(rxId: string, messageId: string): Promise<void> {
  const { error } = await supabase
    .from('rx_messages')
    .update({ is_read: true, updated_at: new Date().toISOString() })
    .eq('rx_id', rxId)
    .eq('message_id', messageId);
  if (error) {
    console.error('Supabase markMessageRead error:', error);
  }
}

export async function createRefillRequest(
  rx: Prescription,
  patient: UserProfile,
  patientNote: string,
): Promise<void> {
  const reqId = makeSafeId('ref');
  const nowIso = new Date().toISOString();

  const { error } = await supabase.from('refill_requests').insert({
    req_id: reqId,
    rx_id: rx.rxId,
    rx_number: rx.rxNumber,
    medication_name: rx.medicationName,
    patient_id: patient.uid,
    patient_name: clampStr(patient.displayName, FIELD_LIMITS.displayNameMax) || 'Patient',
    pharmacist_id: rx.pharmacistId,
    status: 'pending',
    patient_note: clampStr(patientNote, FIELD_LIMITS.refillNoteMax),
    pharmacist_note: '',
    created_at: nowIso,
    updated_at: nowIso,
  });

  if (error) {
    console.error('Supabase createRefillRequest error:', error);
    throw error;
  }

  notifyLocalChange('refills');
}

export async function resolveRefillRequestAtomic(
  req: RefillRequest,
  decision: 'approved' | 'declined',
  pharmacistNote: string,
): Promise<void> {
  const note = clampStr(pharmacistNote, FIELD_LIMITS.refillNoteMax);
  const { error } = await supabase.rpc('resolve_refill_request', {
    p_req_id: req.reqId,
    p_decision: decision,
    p_note: note,
  });

  if (error) {
    console.error('Supabase resolveRefillRequestAtomic RPC error:', error);
    throw error;
  }

  notifyLocalChange('refills');
  notifyLocalChange('prescriptions');
}

/**
 * Explicit user-initiated starter action.
 * Creates 3 realistic prescriptions linked to the current user's account
 * so they can immediately test both Patient and Pharmacist workflows.
 */
export async function loadSamplePrescriptions(profile: UserProfile): Promise<void> {
  const today = formatDateISO(new Date());
  const threeDaysAgo = addDaysToDateStr(today, -3);
  const yesterday = addDaysToDateStr(today, -1);
  const twoDaysAgo = addDaysToDateStr(today, -2);
  const pharmacy = clampStr(
    profile.pharmacyName || 'Harborview Clinical Pharmacy',
    FIELD_LIMITS.pharmacyNameMax,
  );
  const pharmacistName =
    clampStr(profile.displayName, FIELD_LIMITS.displayNameMax) || 'Dr. Maya Patel';
  const nowIso = new Date().toISOString();

  const rx1Id = makeSafeId('rx');
  const rx2Id = makeSafeId('rx');
  const rx3Id = makeSafeId('rx');

  const specs = [
    {
      rxId: rx1Id,
      rxNumber: generateRxNumber(),
      medicationName: 'Amoxicillin',
      genericName: 'Amoxicillin trihydrate',
      dosage: '500 mg',
      form: 'capsule' as const,
      frequency: 'twice_daily' as const,
      timesOfDay: ['08:00', '20:00'],
      durationDays: 10,
      startDate: threeDaysAgo,
      withFood: 'with_food' as const,
      instructions:
        'Swallow whole with water and a light meal. Complete the full 10-day course even if symptoms clear up.',
      warnings: 'Contact your pharmacist if a rash, hives, or persistent stomach upset develops.',
      refillsTotal: 1,
      dosesTaken: 2,
      dosesMissed: 0,
    },
    {
      rxId: rx2Id,
      rxNumber: generateRxNumber(),
      medicationName: 'Lisinopril',
      genericName: 'Lisinopril',
      dosage: '10 mg',
      form: 'tablet' as const,
      frequency: 'once_daily' as const,
      timesOfDay: ['08:30'],
      durationDays: 90,
      startDate: threeDaysAgo,
      withFood: 'anytime' as const,
      instructions:
        'Take once every morning at the same time to maintain steady blood pressure control.',
      warnings: 'Avoid potassium salt substitutes. Report lightheadedness or a persistent dry cough.',
      refillsTotal: 3,
      dosesTaken: 1,
      dosesMissed: 0,
    },
    {
      rxId: rx3Id,
      rxNumber: generateRxNumber(),
      medicationName: 'Atorvastatin',
      genericName: 'Atorvastatin calcium',
      dosage: '20 mg',
      form: 'tablet' as const,
      frequency: 'once_daily' as const,
      timesOfDay: ['21:30'],
      durationDays: 90,
      startDate: threeDaysAgo,
      withFood: 'before_bed' as const,
      instructions: 'Take once nightly before bed for consistent cholesterol management.',
      warnings: 'Avoid large amounts of grapefruit juice. Report unexplained muscle aches promptly.',
      refillsTotal: 3,
      dosesTaken: 0,
      dosesMissed: 1,
    },
  ];

  const { error: rxErr } = await supabase.from('prescriptions').insert(
    specs.map((s) => ({
      rx_id: s.rxId,
      rx_number: s.rxNumber,
      pharmacist_id: profile.uid,
      pharmacist_name: pharmacistName,
      pharmacy_name: pharmacy,
      pharmacist_phone: clampStr(profile.phoneNumber || '+233 30 255 0192', FIELD_LIMITS.phoneMax),
      patient_id: profile.uid,
      patient_name: clampStr(profile.displayName, FIELD_LIMITS.displayNameMax) || 'Patient',
      patient_care_code: profile.careCode,
      patient_phone: clampStr(profile.phoneNumber || '', FIELD_LIMITS.phoneMax),
      medication_name: s.medicationName,
      generic_name: s.genericName,
      dosage: s.dosage,
      form: s.form,
      frequency: s.frequency,
      times_of_day: s.timesOfDay,
      duration_days: s.durationDays,
      start_date: s.startDate,
      end_date: calculateEndDate(s.startDate, s.durationDays),
      with_food: s.withFood,
      instructions: s.instructions,
      warnings: s.warnings,
      refills_total: s.refillsTotal,
      refills_used: 0,
      status: 'active',
      total_doses: calculateTotalDoses(s.frequency, s.timesOfDay.length, s.durationDays),
      doses_taken: s.dosesTaken,
      doses_missed: s.dosesMissed,
      created_at: nowIso,
      updated_at: nowIso,
    })),
  );

  if (rxErr) {
    console.error('Supabase loadSamplePrescriptions prescriptions error:', rxErr);
    throw rxErr;
  }

  const seedLogs: {
    rxId: string;
    med: string;
    dosage: string;
    date: string;
    time: string;
    status: DoseStatus;
    note: string;
  }[] = [
    { rxId: rx1Id, med: 'Amoxicillin', dosage: '500 mg', date: twoDaysAgo, time: '08:00', status: 'taken', note: 'Taken with breakfast.' },
    { rxId: rx1Id, med: 'Amoxicillin', dosage: '500 mg', date: yesterday, time: '08:00', status: 'taken', note: '' },
    { rxId: rx2Id, med: 'Lisinopril', dosage: '10 mg', date: twoDaysAgo, time: '08:30', status: 'taken', note: '' },
    { rxId: rx3Id, med: 'Atorvastatin', dosage: '20 mg', date: yesterday, time: '21:30', status: 'missed', note: 'Fell asleep early.' },
  ];

  const { error: logErr } = await supabase.from('dose_logs').insert(
    seedLogs.map((l) => ({
      rx_id: l.rxId,
      dose_id: makeDoseId(l.date, l.time),
      patient_id: profile.uid,
      pharmacist_id: profile.uid,
      medication_name: l.med,
      dosage: l.dosage,
      scheduled_date: l.date,
      scheduled_time: l.time,
      status: l.status,
      note: l.note,
      recorded_at: nowIso,
      updated_at: nowIso,
    })),
  );

  if (logErr) {
    console.error('Supabase loadSamplePrescriptions dose_logs error:', logErr);
    throw logErr;
  }

  const welcomeMsgId = makeSafeId('msg');
  const { error: msgErr } = await supabase.from('rx_messages').insert({
    message_id: welcomeMsgId,
    rx_id: rx1Id,
    sender_id: profile.uid,
    sender_name: pharmacistName,
    sender_role: 'pharmacist',
    patient_id: profile.uid,
    pharmacist_id: profile.uid,
    body: 'Welcome to Pharmamate. Please take Amoxicillin with food to minimize stomach upset, and reach out here if you have any questions about your schedule.',
    is_read: false,
    created_at: nowIso,
    updated_at: nowIso,
  });

  if (msgErr) {
    console.error('Supabase loadSamplePrescriptions message error:', msgErr);
  }

  notifyLocalChange('prescriptions');
  notifyLocalChange(`doses:${rx1Id}`);
  notifyLocalChange(`doses:${rx2Id}`);
  notifyLocalChange(`doses:${rx3Id}`);
}

export function subscribePrescriptions(
  uid: string,
  scopeField: 'patientId' | 'pharmacistId',
  onData: (rows: Prescription[]) => void,
  onError?: (err: unknown) => void,
): () => void {
  const col = scopeColumn(scopeField);
  let active = true;

  const load = async () => {
    const { data, error } = await supabase
      .from('prescriptions')
      .select('*')
      .eq(col, uid)
      .order('created_at', { ascending: false })
      .limit(50);
    if (!active) return;
    if (error) {
      console.error('Supabase prescriptions fetch error:', error);
      onError?.(error);
      return;
    }
    onData(((data ?? []) as DbRow[]).map(mapPrescription));
  };

  void load();

  const handleLocal = () => void load();
  localBus.addEventListener('prescriptions', handleLocal);

  const channel = supabase
    .channel(`rx-${col}-${uid}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'prescriptions', filter: `${col}=eq.${uid}` },
      () => void load(),
    )
    .subscribe();

  return () => {
    active = false;
    localBus.removeEventListener('prescriptions', handleLocal);
    void supabase.removeChannel(channel);
  };
}

export function subscribeRefillRequests(
  uid: string,
  scopeField: 'patientId' | 'pharmacistId',
  onData: (rows: RefillRequest[]) => void,
  onError?: (err: unknown) => void,
): () => void {
  const col = scopeColumn(scopeField);
  let active = true;

  const load = async () => {
    const { data, error } = await supabase
      .from('refill_requests')
      .select('*')
      .eq(col, uid)
      .order('created_at', { ascending: false })
      .limit(50);
    if (!active) return;
    if (error) {
      console.error('Supabase refill_requests fetch error:', error);
      onError?.(error);
      return;
    }
    onData(((data ?? []) as DbRow[]).map(mapRefillRequest));
  };

  void load();

  const handleLocal = () => void load();
  localBus.addEventListener('refills', handleLocal);

  const channel = supabase
    .channel(`refills-${col}-${uid}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'refill_requests', filter: `${col}=eq.${uid}` },
      () => void load(),
    )
    .subscribe();

  return () => {
    active = false;
    localBus.removeEventListener('refills', handleLocal);
    void supabase.removeChannel(channel);
  };
}

export function subscribeDoseLogs(
  rxId: string,
  uid: string,
  scopeField: 'patientId' | 'pharmacistId',
  onData: (map: Record<string, DoseLog>) => void,
  onError?: (err: unknown) => void,
): () => void {
  const col = scopeColumn(scopeField);
  let active = true;

  const load = async () => {
    const { data, error } = await supabase
      .from('dose_logs')
      .select('*')
      .eq('rx_id', rxId)
      .eq(col, uid)
      .limit(120);
    if (!active) return;
    if (error) {
      console.error('Supabase dose_logs fetch error:', error);
      onError?.(error);
      return;
    }
    const map: Record<string, DoseLog> = {};
    for (const row of (data ?? []) as DbRow[]) {
      const log = mapDoseLog(row);
      map[log.doseId] = log;
    }
    onData(map);
  };

  void load();

  const handleLocal = () => void load();
  localBus.addEventListener(`doses:${rxId}`, handleLocal);

  const channel = supabase
    .channel(`doses-${rxId}-${uid}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'dose_logs', filter: `rx_id=eq.${rxId}` },
      () => void load(),
    )
    .subscribe();

  return () => {
    active = false;
    localBus.removeEventListener(`doses:${rxId}`, handleLocal);
    void supabase.removeChannel(channel);
  };
}

export function subscribeMessages(
  rxId: string,
  uid: string,
  scopeField: 'patientId' | 'pharmacistId',
  onData: (rows: RxMessage[]) => void,
  onError?: (err: unknown) => void,
): () => void {
  const col = scopeColumn(scopeField);
  let active = true;

  const load = async () => {
    const { data, error } = await supabase
      .from('rx_messages')
      .select('*')
      .eq('rx_id', rxId)
      .eq(col, uid)
      .order('created_at', { ascending: true })
      .limit(100);
    if (!active) return;
    if (error) {
      console.error('Supabase rx_messages fetch error:', error);
      onError?.(error);
      return;
    }
    onData(((data ?? []) as DbRow[]).map(mapMessage));
  };

  void load();

  const handleLocal = () => void load();
  localBus.addEventListener(`messages:${rxId}`, handleLocal);

  const channel = supabase
    .channel(`msgs-${rxId}-${uid}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'rx_messages', filter: `rx_id=eq.${rxId}` },
      () => void load(),
    )
    .subscribe();

  return () => {
    active = false;
    localBus.removeEventListener(`messages:${rxId}`, handleLocal);
    void supabase.removeChannel(channel);
  };
}
