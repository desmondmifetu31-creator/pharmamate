import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import { LocalNotifications } from '@capacitor/local-notifications';
import { PushNotifications, type Token } from '@capacitor/push-notifications';
import { GoogleAuthProvider, signInWithCredential } from 'firebase/auth';
import { auth } from './firebase';
import type { Prescription } from '../types/medication';

const DOSE_ALARM_CHANNEL_ID = 'pharmamate-dose-alarms';
const ALARM_STORAGE_KEY = 'pharmamate_native_alarm_ids_v1';

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

/**
 * Runs native Google Sign-In on Android/iOS and signs the resulting ID token
 * into the Firebase JS SDK so Firestore rules and onAuthStateChanged work identically.
 */
export async function nativeGoogleSignIn(): Promise<void> {
  const result = await FirebaseAuthentication.signInWithGoogle({
    useCredentialManager: false,
  });
  const idToken = result.credential?.idToken;
  if (!idToken) {
    throw new Error('Google Sign-In did not return an ID token. Please try again.');
  }
  const credential = GoogleAuthProvider.credential(idToken);
  await signInWithCredential(auth, credential);
}

export async function nativeSignOut(): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await FirebaseAuthentication.signOut();
  } catch (err) {
    console.warn('Native sign-out warning:', err);
  }
}

function stableNotificationId(key: string): number {
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) | 0;
  }
  // Positive 31-bit integer in safe Android notification ID range
  return 10000 + (Math.abs(hash) % 900000000);
}

function getSavedAlarmIds(): number[] {
  try {
    const raw = localStorage.getItem(ALARM_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((n): n is number => typeof n === 'number') : [];
  } catch {
    return [];
  }
}

function saveAlarmIds(ids: number[]): void {
  try {
    localStorage.setItem(ALARM_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage quota errors
  }
}

async function ensureDoseAlarmChannel(): Promise<void> {
  if (Capacitor.getPlatform() !== 'android') return;
  try {
    await LocalNotifications.createChannel({
      id: DOSE_ALARM_CHANNEL_ID,
      name: 'Medicine Reminders',
      description: 'Daily scheduled reminders to take your prescribed medicines.',
      importance: 5,
      visibility: 1,
      vibration: true,
    });
  } catch (err) {
    console.warn('Could not create Android alarm channel:', err);
  }
}

export async function requestNativeNotificationPermission(): Promise<boolean> {
  if (!isNativeApp()) return false;
  try {
    const status = await LocalNotifications.requestPermissions();
    if (status.display !== 'granted') return false;
    await ensureDoseAlarmChannel();
    return true;
  } catch (err) {
    console.warn('Local notification permission error:', err);
    return false;
  }
}

/**
 * Schedules exact repeating daily native alarms for all active prescriptions.
 * Works completely offline on Android and iOS even when the app is closed.
 */
export async function syncNativeDoseAlarms(prescriptions: Prescription[]): Promise<number> {
  if (!isNativeApp()) return 0;

  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return 0;

    await ensureDoseAlarmChannel();

    // Cancel previously scheduled Pharmamate alarms before rescheduling
    const previousIds = getSavedAlarmIds();
    if (previousIds.length > 0) {
      await LocalNotifications.cancel({
        notifications: previousIds.map((id) => ({ id })),
      });
    }

    const active = prescriptions.filter((rx) => rx.status === 'active');
    const notifications = [];
    const nextIds: number[] = [];

    for (const rx of active) {
      for (const timeStr of rx.timesOfDay || []) {
        const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(timeStr.trim());
        if (!match) continue;
        const hour = Number(match[1]);
        const minute = Number(match[2]);
        const id = stableNotificationId(`${rx.rxId}:${timeStr}`);
        nextIds.push(id);

        notifications.push({
          id,
          title: `Time for ${rx.medicationName}`,
          body: `${rx.dosage}${rx.withFood === 'with_food' ? ' · Take with food' : rx.withFood === 'empty_stomach' ? ' · Empty stomach' : ''}`,
          channelId: DOSE_ALARM_CHANNEL_ID,
          schedule: {
            on: { hour, minute },
            repeats: true,
            allowWhileIdle: true,
          },
          extra: { rxId: rx.rxId, type: 'dose_alarm' },
        });
      }
    }

    if (notifications.length > 0) {
      await LocalNotifications.schedule({ notifications });
    }
    saveAlarmIds(nextIds);
    return nextIds.length;
  } catch (err) {
    console.warn('Could not sync native dose alarms:', err);
    return 0;
  }
}

/**
 * Registers the native device with Firebase Cloud Messaging (Android) / APNs (iOS)
 * so pharmacist messages and refill alerts arrive when the app is closed.
 */
export async function initNativePushNotifications(options: {
  onToken?: (token: string) => void;
  onOpen?: (data: Record<string, unknown>) => void;
}): Promise<() => void> {
  if (!isNativeApp()) return () => {};

  const handles: { remove: () => Promise<void> }[] = [];
  try {
    const regHandle = await PushNotifications.addListener('registration', (token: Token) => {
      options.onToken?.(token.value);
    });
    handles.push(regHandle);

    const errHandle = await PushNotifications.addListener('registrationError', (err) => {
      console.warn('Native push registration error:', err);
    });
    handles.push(errHandle);

    const actionHandle = await PushNotifications.addListener(
      'pushNotificationActionPerformed',
      (event) => {
        const data = (event.notification?.data ?? {}) as Record<string, unknown>;
        options.onOpen?.(data);
      },
    );
    handles.push(actionHandle);

    const perm = await PushNotifications.requestPermissions();
    if (perm.receive === 'granted') {
      await PushNotifications.register();
    }
  } catch (err) {
    console.warn('Could not initialize native push notifications:', err);
  }

  return () => {
    for (const h of handles) {
      void h.remove();
    }
  };
}
