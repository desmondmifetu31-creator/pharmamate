import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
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
import { db, handleFirestoreError, OperationType, toAppTimestamp } from './firebase';
import {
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

function clampStr(value: string, max: number): string {
  return value.trim().slice(0, max);
}

function mapProfile(data: DocumentData): UserProfile {
  return {
    uid: String(data.uid),
    displayName: String(data.displayName || 'Pharmamate Member'),
    email: String(data.email || ''),
    pharmacyName: String(data.pharmacyName || ''),
    licenseNumber: String(data.licenseNumber || ''),
    phoneNumber: String(data.phoneNumber || ''),
    careCode: String(data.careCode || ''),
    preferredWorkspace: (data.preferredWorkspace === 'pharmacist'
      ? 'pharmacist'
      : 'patient') as WorkspaceMode,
    roleLocked: Boolean(data.roleLocked),
    notificationsEnabled: Boolean(data.notificationsEnabled),
    createdAt: toAppTimestamp(data.createdAt),
    updatedAt: toAppTimestamp(data.updatedAt),
  };
}

function mapCareCode(data: DocumentData): CareCodeRecord {
  return {
    code: String(data.code),
    patientId: String(data.patientId),
    displayLabel: String(data.displayLabel || ''),
    createdAt: toAppTimestamp(data.createdAt),
    updatedAt: toAppTimestamp(data.updatedAt),
  };
}

function mapPrescription(data: DocumentData): Prescription {
  return {
    rxId: String(data.rxId),
    rxNumber: String(data.rxNumber),
    pharmacistId: String(data.pharmacistId),
    pharmacistName: String(data.pharmacistName || 'Pharmacist'),
    pharmacyName: String(data.pharmacyName || 'Pharmamate Clinical Pharmacy'),
    pharmacistPhone: String(data.pharmacistPhone || ''),
    patientId: String(data.patientId),
    patientName: String(data.patientName || 'Patient'),
    patientCareCode: String(data.patientCareCode || ''),
    patientPhone: String(data.patientPhone || ''),
    medicationName: String(data.medicationName),
    genericName: String(data.genericName || ''),
    dosage: String(data.dosage),
    form: (data.form || 'tablet') as MedicationForm,
    frequency: (data.frequency || 'once_daily') as DosageFrequency,
    timesOfDay: Array.isArray(data.timesOfDay) ? data.timesOfDay.map(String) : ['08:00'],
    durationDays: Number(data.durationDays) || 7,
    startDate: String(data.startDate),
    endDate: String(data.endDate),
    withFood: (data.withFood || 'anytime') as FoodInstruction,
    instructions: String(data.instructions || ''),
    warnings: String(data.warnings || ''),
    refillsTotal: Number(data.refillsTotal) || 0,
    refillsUsed: Number(data.refillsUsed) || 0,
    status: (data.status || 'active') as PrescriptionStatus,
    totalDoses: Number(data.totalDoses) || 0,
    dosesTaken: Number(data.dosesTaken) || 0,
    dosesMissed: Number(data.dosesMissed) || 0,
    createdAt: toAppTimestamp(data.createdAt),
    updatedAt: toAppTimestamp(data.updatedAt),
  };
}

function mapDoseLog(data: DocumentData): DoseLog {
  return {
    doseId: String(data.doseId),
    rxId: String(data.rxId),
    patientId: String(data.patientId),
    pharmacistId: String(data.pharmacistId),
    medicationName: String(data.medicationName),
    dosage: String(data.dosage),
    scheduledDate: String(data.scheduledDate),
    scheduledTime: String(data.scheduledTime),
    status: (data.status || 'taken') as DoseStatus,
    note: String(data.note || ''),
    recordedAt: toAppTimestamp(data.recordedAt),
    updatedAt: toAppTimestamp(data.updatedAt),
  };
}

function mapMessage(data: DocumentData): RxMessage {
  return {
    messageId: String(data.messageId),
    rxId: String(data.rxId),
    senderId: String(data.senderId),
    senderName: String(data.senderName || 'Member'),
    senderRole: (data.senderRole === 'pharmacist' ? 'pharmacist' : 'patient') as WorkspaceMode,
    patientId: String(data.patientId),
    pharmacistId: String(data.pharmacistId),
    body: String(data.body || ''),
    isRead: Boolean(data.isRead),
    createdAt: toAppTimestamp(data.createdAt),
    updatedAt: toAppTimestamp(data.updatedAt),
  };
}

function mapRefillRequest(data: DocumentData): RefillRequest {
  return {
    reqId: String(data.reqId),
    rxId: String(data.rxId),
    rxNumber: String(data.rxNumber),
    medicationName: String(data.medicationName),
    patientId: String(data.patientId),
    patientName: String(data.patientName || 'Patient'),
    pharmacistId: String(data.pharmacistId),
    status: (data.status || 'pending') as RefillStatus,
    patientNote: String(data.patientNote || ''),
    pharmacistNote: String(data.pharmacistNote || ''),
    createdAt: toAppTimestamp(data.createdAt),
    updatedAt: toAppTimestamp(data.updatedAt),
  };
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? mapProfile(snap.data()) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function ensureUserProfile(
  user: AuthUserSummary,
  role: WorkspaceMode = 'patient',
): Promise<UserProfile> {
  const existing = await fetchUserProfile(user.uid);
  if (existing) {
    return existing;
  }

  const displayName =
    clampStr(
      user.displayName || user.email?.split('@')[0] || 'Pharmamate Member',
      FIELD_LIMITS.displayNameMax,
    ) || 'Pharmamate Member';
  const email = clampStr(user.email || '', FIELD_LIMITS.emailMax);

  let careCode = generateCareCode();
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const codeSnap = await getDoc(doc(db, 'careCodes', careCode));
      if (!codeSnap.exists()) break;
      careCode = generateCareCode();
    } catch {
      // If lookup fails transiently, continue with a fresh code check fallback
      break;
    }
  }

  const batch = writeBatch(db);
  const userRef = doc(db, 'users', user.uid);
  const codeRef = doc(db, 'careCodes', careCode);

  batch.set(userRef, {
    uid: user.uid,
    displayName,
    email,
    pharmacyName: '',
    licenseNumber: '',
    phoneNumber: '',
    careCode,
    preferredWorkspace: role,
    roleLocked: true,
    notificationsEnabled: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(codeRef, {
    code: careCode,
    patientId: user.uid,
    displayLabel: makeDisplayLabel(displayName),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }

  const created = await fetchUserProfile(user.uid);
  if (created) {
    return created;
  }

  const now = toAppTimestamp();
  return {
    uid: user.uid,
    displayName,
    email,
    pharmacyName: '',
    licenseNumber: '',
    phoneNumber: '',
    careCode,
    preferredWorkspace: role,
    roleLocked: true,
    notificationsEnabled: false,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Ensures an existing user's Care Code doc is present in /careCodes
 * so pharmacists can always look up and connect with the patient.
 */
export async function ensureCareCodeRegistered(profile: UserProfile): Promise<void> {
  const code = normalizeCareCode(profile.careCode);
  if (!code || !PATTERNS.careCode.test(code)) return;

  const codeRef = doc(db, 'careCodes', code);
  try {
    const snap = await getDoc(codeRef);
    if (snap.exists()) return;
    await setDoc(codeRef, {
      code,
      patientId: profile.uid,
      displayLabel: makeDisplayLabel(profile.displayName || 'Patient'),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Could not verify care code registration:', error);
  }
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
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.displayName !== undefined) {
    payload.displayName = clampStr(updates.displayName, FIELD_LIMITS.displayNameMax) || 'Member';
  }
  if (updates.pharmacyName !== undefined) {
    payload.pharmacyName = clampStr(updates.pharmacyName, FIELD_LIMITS.pharmacyNameMax);
  }
  if (updates.licenseNumber !== undefined) {
    payload.licenseNumber = clampStr(updates.licenseNumber, FIELD_LIMITS.licenseNumberMax);
  }
  if (updates.phoneNumber !== undefined) {
    payload.phoneNumber = clampStr(updates.phoneNumber, FIELD_LIMITS.phoneMax);
  }
  if (updates.preferredWorkspace !== undefined) {
    payload.preferredWorkspace = updates.preferredWorkspace;
  }
  if (updates.roleLocked !== undefined) {
    payload.roleLocked = updates.roleLocked;
  }
  if (updates.notificationsEnabled !== undefined) {
    payload.notificationsEnabled = updates.notificationsEnabled;
  }

  const userPath = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }

  const normalized = normalizeCareCode(careCode);
  if (updates.displayName !== undefined && PATTERNS.careCode.test(normalized)) {
    try {
      await updateDoc(doc(db, 'careCodes', normalized), {
        displayLabel: makeDisplayLabel(String(payload.displayName)),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      console.warn('Could not update care code display label:', error);
    }
  }
}

/**
 * Normalizes messy pasted/typed Care Codes (spaces, lowercase, missing CRX- prefix).
 * Returns "" if input cannot form a valid CRX-XXXXXX code.
 */
export function normalizeCareCode(rawCode: string): string {
  const cleaned = rawCode.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (/^CRX[A-Z0-9]{6}$/.test(cleaned)) {
    return `CRX-${cleaned.slice(3)}`;
  }
  if (/^[A-Z0-9]{6}$/.test(cleaned)) {
    return `CRX-${cleaned}`;
  }
  return '';
}

export async function lookupCareCode(rawCode: string): Promise<CareCodeRecord | null> {
  const normalized = normalizeCareCode(rawCode);
  if (!normalized || !PATTERNS.careCode.test(normalized)) {
    return null;
  }
  const path = `careCodes/${normalized}`;
  try {
    const snap = await getDoc(doc(db, 'careCodes', normalized));
    return snap.exists() ? mapCareCode(snap.data()) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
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
  const path = `prescriptions/${rxId}`;

  try {
    await setDoc(doc(db, 'prescriptions', rxId), {
      rxId,
      rxNumber: generateRxNumber(),
      pharmacistId: pharmacist.uid,
      pharmacistName: clampStr(pharmacist.displayName, FIELD_LIMITS.displayNameMax) || 'Pharmacist',
      pharmacyName: clampStr(
        pharmacist.pharmacyName || 'Pharmamate Clinical Pharmacy',
        FIELD_LIMITS.pharmacyNameMax,
      ),
      pharmacistPhone: clampStr(
        input.pharmacistPhone || pharmacist.phoneNumber || '',
        FIELD_LIMITS.phoneMax,
      ),
      patientId: input.patientId,
      patientName: clampStr(input.patientName, FIELD_LIMITS.displayNameMax) || 'Patient',
      patientCareCode: input.patientCareCode,
      patientPhone: clampStr(input.patientPhone || '', FIELD_LIMITS.phoneMax),
      medicationName: clampStr(input.medicationName, FIELD_LIMITS.medicationNameMax),
      genericName: clampStr(input.genericName, FIELD_LIMITS.genericNameMax),
      dosage: clampStr(input.dosage, FIELD_LIMITS.dosageMax),
      form: input.form,
      frequency: input.frequency,
      timesOfDay: validTimes,
      durationDays,
      startDate: input.startDate,
      endDate,
      withFood: input.withFood,
      instructions: clampStr(input.instructions, FIELD_LIMITS.instructionsMax),
      warnings: clampStr(input.warnings, FIELD_LIMITS.warningsMax),
      refillsTotal,
      refillsUsed: 0,
      status: 'active',
      totalDoses,
      dosesTaken: 0,
      dosesMissed: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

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
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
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
    payload.refillsTotal = Math.max(
      0,
      Math.min(FIELD_LIMITS.refillsMax, Math.round(updates.refillsTotal)),
    );
  }
  if (updates.pharmacistPhone !== undefined) {
    payload.pharmacistPhone = clampStr(updates.pharmacistPhone, FIELD_LIMITS.phoneMax);
  }
  if (updates.patientPhone !== undefined) {
    payload.patientPhone = clampStr(updates.patientPhone, FIELD_LIMITS.phoneMax);
  }

  const path = `prescriptions/${rxId}`;
  try {
    await updateDoc(doc(db, 'prescriptions', rxId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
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

  let takenDelta = 0;
  let missedDelta = 0;
  if (previousLog) {
    if (previousLog.status === 'taken') takenDelta -= 1;
    if (previousLog.status === 'missed') missedDelta -= 1;
  }
  if (nextStatus === 'taken') takenDelta += 1;
  if (nextStatus === 'missed') missedDelta += 1;

  const doseRef = doc(db, 'prescriptions', rx.rxId, 'doses', doseId);
  const rxRef = doc(db, 'prescriptions', rx.rxId);
  const batch = writeBatch(db);

  if (previousLog) {
    batch.update(doseRef, {
      status: nextStatus,
      note: cleanNote,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(doseRef, {
      doseId,
      rxId: rx.rxId,
      patientId: rx.patientId,
      pharmacistId: rx.pharmacistId,
      medicationName: rx.medicationName,
      dosage: rx.dosage,
      scheduledDate,
      scheduledTime,
      status: nextStatus,
      note: cleanNote,
      recordedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const rxUpdate: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (takenDelta !== 0) {
    rxUpdate.dosesTaken = Math.max(0, Math.min(FIELD_LIMITS.totalDosesMax, rx.dosesTaken + takenDelta));
  }
  if (missedDelta !== 0) {
    rxUpdate.dosesMissed = Math.max(0, Math.min(FIELD_LIMITS.totalDosesMax, rx.dosesMissed + missedDelta));
  }
  batch.update(rxRef, rxUpdate);

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `prescriptions/${rx.rxId}/doses/${doseId}`);
  }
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
  const path = `prescriptions/${rx.rxId}/messages/${messageId}`;

  try {
    await setDoc(doc(db, 'prescriptions', rx.rxId, 'messages', messageId), {
      messageId,
      rxId: rx.rxId,
      senderId: sender.uid,
      senderName: clampStr(sender.displayName, FIELD_LIMITS.displayNameMax) || 'Member',
      senderRole,
      patientId: rx.patientId,
      pharmacistId: rx.pharmacistId,
      body: cleanBody,
      isRead: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markMessageRead(rxId: string, messageId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'prescriptions', rxId, 'messages', messageId), {
      isRead: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Could not mark message as read:', error);
  }
}

export async function createRefillRequest(
  rx: Prescription,
  patient: UserProfile,
  patientNote: string,
): Promise<string> {
  const reqId = makeSafeId('ref');
  const path = `refillRequests/${reqId}`;

  try {
    await setDoc(doc(db, 'refillRequests', reqId), {
      reqId,
      rxId: rx.rxId,
      rxNumber: rx.rxNumber,
      medicationName: rx.medicationName,
      patientId: patient.uid,
      patientName: clampStr(patient.displayName, FIELD_LIMITS.displayNameMax) || 'Patient',
      pharmacistId: rx.pharmacistId,
      status: 'pending',
      patientNote: clampStr(patientNote, FIELD_LIMITS.refillNoteMax),
      pharmacistNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  return reqId;
}

export async function resolveRefillRequestAtomic(
  req: RefillRequest,
  decision: 'approved' | 'declined',
  pharmacistNote: string,
): Promise<void> {
  const note = clampStr(pharmacistNote, FIELD_LIMITS.refillNoteMax);
  const reqRef = doc(db, 'refillRequests', req.reqId);
  const rxRef = doc(db, 'prescriptions', req.rxId);
  const batch = writeBatch(db);

  batch.update(reqRef, {
    status: decision,
    pharmacistNote: note,
    updatedAt: serverTimestamp(),
  });

  if (decision === 'approved') {
    let rxSnap;
    try {
      rxSnap = await getDoc(rxRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `prescriptions/${req.rxId}`);
    }
    if (rxSnap.exists()) {
      const data = rxSnap.data();
      const currentTotal = Number(data.refillsTotal) || 0;
      const currentUsed = Number(data.refillsUsed) || 0;
      const rxUpdate: Record<string, unknown> = { updatedAt: serverTimestamp() };

      if (currentUsed < currentTotal) {
        rxUpdate.refillsUsed = currentUsed + 1;
      } else if (currentTotal < FIELD_LIMITS.refillsMax) {
        // Renewal request when all original refills were already used
        rxUpdate.refillsTotal = currentTotal + 1;
        rxUpdate.refillsUsed = currentUsed + 1;
      }

      if (data.status === 'completed' || data.status === 'paused') {
        rxUpdate.status = 'active';
      }

      batch.update(rxRef, rxUpdate);
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `refillRequests/${req.reqId}`);
  }
}

export interface AddSelfMedicationInput {
  medicationName: string;
  dosage?: string;
  timesOfDay: string[];
  withFood?: FoodInstruction;
  durationDays?: number;
  instructions?: string;
}

/**
 * Allows a patient to manually enter their prescribed medicine name and times.
 * Sets pharmacistId = patientId = profile.uid so it passes Firestore security rules immediately.
 */
export async function addSelfManagedMedication(
  profile: UserProfile,
  input: AddSelfMedicationInput,
): Promise<string> {
  const medicationName = clampStr(input.medicationName, FIELD_LIMITS.medicationNameMax);
  if (!medicationName) {
    throw new Error('Medicine name is required.');
  }

  const cleanTimes = Array.from(
    new Set(input.timesOfDay.map((t) => t.trim()).filter((t) => PATTERNS.time.test(t))),
  )
    .sort()
    .slice(0, FIELD_LIMITS.timesMax);

  if (cleanTimes.length === 0) {
    throw new Error('At least one valid prescribed time is required.');
  }

  const frequency: DosageFrequency =
    cleanTimes.length === 1
      ? 'once_daily'
      : cleanTimes.length === 2
        ? 'twice_daily'
        : cleanTimes.length === 3
          ? 'three_times_daily'
          : 'four_times_daily';

  const durationDays = Math.min(
    FIELD_LIMITS.durationMax,
    Math.max(FIELD_LIMITS.durationMin, Math.round(input.durationDays ?? 30)),
  );
  const startDate = formatDateISO(new Date());
  const endDate = calculateEndDate(startDate, durationDays);
  const rxId = makeSafeId('rx');
  const path = `prescriptions/${rxId}`;

  try {
    await setDoc(doc(db, 'prescriptions', rxId), {
      rxId,
      rxNumber: generateRxNumber(),
      pharmacistId: profile.uid,
      pharmacistName: 'Added by you',
      pharmacyName: 'Self-added medicine',
      pharmacistPhone: clampStr(profile.phoneNumber || '', FIELD_LIMITS.phoneMax),
      patientId: profile.uid,
      patientName: clampStr(profile.displayName, FIELD_LIMITS.displayNameMax) || 'Patient',
      patientCareCode: profile.careCode,
      patientPhone: clampStr(profile.phoneNumber || '', FIELD_LIMITS.phoneMax),
      medicationName,
      genericName: '',
      dosage: clampStr(input.dosage || 'As prescribed', FIELD_LIMITS.dosageMax) || 'As prescribed',
      form: 'tablet',
      frequency,
      timesOfDay: cleanTimes,
      durationDays,
      startDate,
      endDate,
      withFood: input.withFood ?? 'anytime',
      instructions: clampStr(input.instructions || '', FIELD_LIMITS.instructionsMax),
      warnings: '',
      refillsTotal: 0,
      refillsUsed: 0,
      status: 'active',
      totalDoses: calculateTotalDoses(frequency, cleanTimes.length, durationDays),
      dosesTaken: 0,
      dosesMissed: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  return rxId;
}

export function subscribePrescriptions(
  uid: string,
  scopeField: 'patientId' | 'pharmacistId',
  onData: (rows: Prescription[]) => void,
  onError?: (err: unknown) => void,
): () => void {
  const path = 'prescriptions';
  const q = query(collection(db, path), where(scopeField, '==', uid), limit(50));

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => mapPrescription(d.data()))
        .sort((a, b) => b.createdAt.toMillis() - a.createdAt.toMillis());
      onData(list);
    },
    (error) => {
      onError?.(error);
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeRefillRequests(
  uid: string,
  scopeField: 'patientId' | 'pharmacistId',
  onData: (rows: RefillRequest[]) => void,
  onError?: (err: unknown) => void,
): () => void {
  const path = 'refillRequests';
  const q = query(collection(db, path), where(scopeField, '==', uid), limit(50));

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => mapRefillRequest(d.data()))
        .sort((a, b) => b.createdAt.toMillis() - a.createdAt.toMillis());
      onData(list);
    },
    (error) => {
      onError?.(error);
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeDoseLogs(
  rxId: string,
  uid: string,
  scopeField: 'patientId' | 'pharmacistId',
  onData: (map: Record<string, DoseLog>) => void,
  onError?: (err: unknown) => void,
): () => void {
  const path = `prescriptions/${rxId}/doses`;
  const q = query(collection(db, 'prescriptions', rxId, 'doses'), where(scopeField, '==', uid), limit(120));

  return onSnapshot(
    q,
    (snapshot) => {
      const map: Record<string, DoseLog> = {};
      for (const d of snapshot.docs) {
        const log = mapDoseLog(d.data());
        map[log.doseId] = log;
      }
      onData(map);
    },
    (error) => {
      onError?.(error);
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeMessages(
  rxId: string,
  uid: string,
  scopeField: 'patientId' | 'pharmacistId',
  onData: (rows: RxMessage[]) => void,
  onError?: (err: unknown) => void,
): () => void {
  const path = `prescriptions/${rxId}/messages`;
  const q = query(collection(db, 'prescriptions', rxId, 'messages'), where(scopeField, '==', uid), limit(100));

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => mapMessage(d.data()))
        .sort((a, b) => a.createdAt.toMillis() - b.createdAt.toMillis());
      onData(list);
    },
    (error) => {
      onError?.(error);
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}
