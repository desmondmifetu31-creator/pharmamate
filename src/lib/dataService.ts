import { type User } from 'firebase/auth';
import {
  doc,
  getDoc,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  FIELD_LIMITS,
  PATTERNS,
  type CareCodeRecord,
  type DoseLog,
  type DoseStatus,
  type IssuePrescriptionInput,
  type Prescription,
  type PrescriptionStatus,
  type RefillRequest,
  type UserProfile,
  type WorkspaceMode,
} from '../types/medication';
import { db, handleFirestoreError, OperationType } from './firebase';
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

function clampStr(value: string, max: number): string {
  return value.trim().slice(0, max);
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const userPath = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }
}

export async function ensureUserProfile(
  user: User,
  role: WorkspaceMode = 'patient',
): Promise<UserProfile> {
  const userPath = `users/${user.uid}`;
  try {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }

    const displayName = clampStr(
      user.displayName || user.email?.split('@')[0] || 'Pharmamate Member',
      FIELD_LIMITS.displayNameMax,
    );
    const email = clampStr(user.email || '', FIELD_LIMITS.emailMax);

    let careCode = generateCareCode();
    for (let attempt = 0; attempt < 3; attempt++) {
      const codeSnap = await getDoc(doc(db, 'careCodes', careCode));
      if (!codeSnap.exists()) break;
      careCode = generateCareCode();
    }

    const batch = writeBatch(db);
    batch.set(userRef, {
      uid: user.uid,
      displayName,
      email,
      pharmacyName: '',
      licenseNumber: '',
      careCode,
      preferredWorkspace: role,
      roleLocked: true,
      notificationsEnabled: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'careCodes', careCode), {
      code: careCode,
      patientId: user.uid,
      displayLabel: makeDisplayLabel(displayName),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    const createdSnap = await getDoc(userRef);
    return createdSnap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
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
  const path = `users/${uid}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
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

    if (updates.displayName !== undefined && PATTERNS.careCode.test(careCode)) {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', uid), payload);
      batch.update(doc(db, 'careCodes', careCode), {
        displayLabel: makeDisplayLabel(String(payload.displayName)),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } else {
      await updateDoc(doc(db, 'users', uid), payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function lookupCareCode(rawCode: string): Promise<CareCodeRecord | null> {
  const normalized = rawCode.trim().toUpperCase();
  if (!PATTERNS.careCode.test(normalized)) {
    return null;
  }
  const path = `careCodes/${normalized}`;
  try {
    const snap = await getDoc(doc(db, 'careCodes', normalized));
    if (!snap.exists()) return null;
    return snap.data() as CareCodeRecord;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function issuePrescription(
  pharmacist: UserProfile,
  input: IssuePrescriptionInput,
): Promise<string> {
  const rxId = makeSafeId('rx');
  const path = `prescriptions/${rxId}`;
  try {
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

    await setDoc(doc(db, 'prescriptions', rxId), {
      rxId,
      rxNumber: generateRxNumber(),
      pharmacistId: pharmacist.uid,
      pharmacistName: clampStr(pharmacist.displayName, FIELD_LIMITS.displayNameMax) || 'Pharmacist',
      pharmacyName: clampStr(pharmacist.pharmacyName || 'Pharmamate Clinical Pharmacy', FIELD_LIMITS.pharmacyNameMax),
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
      status: 'active' as PrescriptionStatus,
      totalDoses,
      dosesTaken: 0,
      dosesMissed: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return rxId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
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
  const path = `prescriptions/${rxId}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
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
  const path = `prescriptions/${rx.rxId}/doses/${doseId}`;
  try {
    const batch = writeBatch(db);
    const doseRef = doc(db, 'prescriptions', rx.rxId, 'doses', doseId);
    const rxRef = doc(db, 'prescriptions', rx.rxId);
    const cleanNote = clampStr(note, FIELD_LIMITS.doseNoteMax);

    let takenDelta = 0;
    let missedDelta = 0;

    if (previousLog) {
      if (previousLog.status === 'taken') takenDelta -= 1;
      if (previousLog.status === 'missed') missedDelta -= 1;
    }
    if (nextStatus === 'taken') takenDelta += 1;
    if (nextStatus === 'missed') missedDelta += 1;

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

    const rxUpdate: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (takenDelta !== 0) {
      rxUpdate.dosesTaken = Math.max(0, rx.dosesTaken + takenDelta);
    }
    if (missedDelta !== 0) {
      rxUpdate.dosesMissed = Math.max(0, rx.dosesMissed + missedDelta);
    }
    batch.update(rxRef, rxUpdate);

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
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
  const path = `prescriptions/${rxId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'prescriptions', rxId, 'messages', messageId), {
      isRead: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createRefillRequest(
  rx: Prescription,
  patient: UserProfile,
  patientNote: string,
): Promise<void> {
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
}

export async function resolveRefillRequestAtomic(
  req: RefillRequest,
  decision: 'approved' | 'declined',
  pharmacistNote: string,
): Promise<void> {
  const path = `refillRequests/${req.reqId}`;
  try {
    const batch = writeBatch(db);
    const reqRef = doc(db, 'refillRequests', req.reqId);
    batch.update(reqRef, {
      status: decision,
      pharmacistNote: clampStr(pharmacistNote, FIELD_LIMITS.refillNoteMax),
      updatedAt: serverTimestamp(),
    });

    if (decision === 'approved') {
      batch.update(doc(db, 'prescriptions', req.rxId), {
        refillsUsed: increment(1),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Explicit user-initiated starter action (<= 10 docs total).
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
    },
  ];

  try {
    // Batch 1: Create the 3 prescriptions with strictly zeroed counters (rule invariant)
    const batch1 = writeBatch(db);
    for (const s of specs) {
      batch1.set(doc(db, 'prescriptions', s.rxId), {
        rxId: s.rxId,
        rxNumber: s.rxNumber,
        pharmacistId: profile.uid,
        pharmacistName,
        pharmacyName: pharmacy,
        pharmacistPhone: clampStr(profile.phoneNumber || '+233 30 255 0192', FIELD_LIMITS.phoneMax),
        patientId: profile.uid,
        patientName: clampStr(profile.displayName, FIELD_LIMITS.displayNameMax) || 'Patient',
        patientCareCode: profile.careCode,
        patientPhone: clampStr(profile.phoneNumber || '', FIELD_LIMITS.phoneMax),
        medicationName: s.medicationName,
        genericName: s.genericName,
        dosage: s.dosage,
        form: s.form,
        frequency: s.frequency,
        timesOfDay: s.timesOfDay,
        durationDays: s.durationDays,
        startDate: s.startDate,
        endDate: calculateEndDate(s.startDate, s.durationDays),
        withFood: s.withFood,
        instructions: s.instructions,
        warnings: s.warnings,
        refillsTotal: s.refillsTotal,
        refillsUsed: 0,
        status: 'active',
        totalDoses: calculateTotalDoses(s.frequency, s.timesOfDay.length, s.durationDays),
        dosesTaken: 0,
        dosesMissed: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch1.commit();

    // Batch 2: Seed 4 realistic historical dose logs + 1 pharmacist welcome message (total 8 writes across 2 batches)
    const batch2 = writeBatch(db);
    const seedLogs: { rxId: string; med: string; dosage: string; date: string; time: string; status: DoseStatus; note: string }[] = [
      { rxId: rx1Id, med: 'Amoxicillin', dosage: '500 mg', date: twoDaysAgo, time: '08:00', status: 'taken', note: 'Taken with breakfast.' },
      { rxId: rx1Id, med: 'Amoxicillin', dosage: '500 mg', date: yesterday, time: '08:00', status: 'taken', note: '' },
      { rxId: rx2Id, med: 'Lisinopril', dosage: '10 mg', date: twoDaysAgo, time: '08:30', status: 'taken', note: '' },
      { rxId: rx3Id, med: 'Atorvastatin', dosage: '20 mg', date: yesterday, time: '21:30', status: 'missed', note: 'Fell asleep early.' },
    ];

    for (const l of seedLogs) {
      const doseId = makeDoseId(l.date, l.time);
      batch2.set(doc(db, 'prescriptions', l.rxId, 'doses', doseId), {
        doseId,
        rxId: l.rxId,
        patientId: profile.uid,
        pharmacistId: profile.uid,
        medicationName: l.med,
        dosage: l.dosage,
        scheduledDate: l.date,
        scheduledTime: l.time,
        status: l.status,
        note: l.note,
        recordedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch2.update(doc(db, 'prescriptions', rx1Id), { dosesTaken: 2, updatedAt: serverTimestamp() });
    batch2.update(doc(db, 'prescriptions', rx2Id), { dosesTaken: 1, updatedAt: serverTimestamp() });
    batch2.update(doc(db, 'prescriptions', rx3Id), { dosesMissed: 1, updatedAt: serverTimestamp() });

    const welcomeMsgId = makeSafeId('msg');
    batch2.set(doc(db, 'prescriptions', rx1Id, 'messages', welcomeMsgId), {
      messageId: welcomeMsgId,
      rxId: rx1Id,
      senderId: profile.uid,
      senderName: pharmacistName,
      senderRole: 'pharmacist',
      patientId: profile.uid,
      pharmacistId: profile.uid,
      body: 'Welcome to Pharmamate. Please take Amoxicillin with food to minimize stomach upset, and reach out here if you have any questions about your schedule.',
      isRead: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch2.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'prescriptions');
  }
}
