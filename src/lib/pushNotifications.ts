import type { Prescription, UserProfile } from '../types/medication';

interface ScheduledMedicationPayload {
  rxId: string;
  medicationName: string;
  dosage: string;
  times: string[];
  startDate: string;
  endDate: string;
  withFood?: string;
}

export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function buildSchedulePayload(prescriptions: Prescription[]): ScheduledMedicationPayload[] {
  return prescriptions
    .filter((rx) => rx.status === 'active' && Array.isArray(rx.timesOfDay) && rx.timesOfDay.length > 0)
    .slice(0, 25)
    .map((rx) => ({
      rxId: rx.rxId,
      medicationName: rx.medicationName,
      dosage: rx.dosage,
      times: rx.timesOfDay,
      startDate: rx.startDate || '',
      endDate: rx.endDate || '',
      withFood: rx.withFood || 'anytime',
    }));
}

async function getReadyRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  try {
    return await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000)),
    ]);
  } catch {
    return null;
  }
}

export async function getCurrentPushEndpoint(): Promise<string | null> {
  if (!isPushSupported()) return null;
  try {
    const reg = await getReadyRegistration();
    if (!reg) return null;
    const sub = await reg.pushManager.getSubscription();
    return sub?.endpoint ?? null;
  } catch {
    return null;
  }
}

export async function subscribeToWebPush(
  profile: UserProfile,
  prescriptions: Prescription[],
): Promise<{ ok: boolean; endpoint: string | null; error?: string }> {
  if (!isPushSupported()) {
    return {
      ok: false,
      endpoint: null,
      error: 'Background push alerts are not supported on this browser.',
    };
  }

  try {
    const reg = await getReadyRegistration();
    if (!reg) {
      return {
        ok: false,
        endpoint: null,
        error: 'The reminder service is still getting ready. Please try again in a moment.',
      };
    }

    const keyRes = await fetch('/api/push/public-key');
    if (!keyRes.ok) {
      return { ok: false, endpoint: null, error: 'Could not reach the reminder server.' };
    }
    const { publicKey } = (await keyRes.json()) as { publicKey: string };
    if (!publicKey) {
      return { ok: false, endpoint: null, error: 'Reminder server key is unavailable.' };
    }

    let subscription = await reg.pushManager.getSubscription();
    if (!subscription) {
      subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }

    const subJson = subscription.toJSON();
    const res = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription: subJson,
        uid: profile.uid,
        patientName: profile.displayName,
        timezoneOffsetMinutes: new Date().getTimezoneOffset(),
        schedules: buildSchedulePayload(prescriptions),
      }),
    });

    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string };
      return {
        ok: false,
        endpoint: null,
        error: errBody.error || 'Could not save your reminder subscription.',
      };
    }

    return { ok: true, endpoint: subscription.endpoint };
  } catch (err) {
    console.warn('subscribeToWebPush error:', err);
    return {
      ok: false,
      endpoint: null,
      error: 'Could not register background alerts. Make sure notifications are allowed.',
    };
  }
}

export async function syncPushSchedules(
  uid: string,
  prescriptions: Prescription[],
  endpoint?: string | null,
): Promise<boolean> {
  if (!isPushSupported()) return false;
  try {
    const resolvedEndpoint = endpoint ?? (await getCurrentPushEndpoint());
    if (!resolvedEndpoint) return false;

    const res = await fetch('/api/push/sync-schedules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        uid,
        endpoint: resolvedEndpoint,
        timezoneOffsetMinutes: new Date().getTimezoneOffset(),
        schedules: buildSchedulePayload(prescriptions),
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function unsubscribeFromWebPush(): Promise<void> {
  if (!isPushSupported()) return;
  try {
    const reg = await getReadyRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return;
    await fetch('/api/push/unsubscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint: sub.endpoint }),
    }).catch(() => undefined);
    await sub.unsubscribe();
  } catch {
    // Ignore teardown errors
  }
}

export async function sendTestWebPush(
  uid: string,
  endpoint?: string | null,
): Promise<{ ok: boolean; error?: string }> {
  try {
    const resolvedEndpoint = endpoint ?? (await getCurrentPushEndpoint());
    const res = await fetch('/api/push/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uid, endpoint: resolvedEndpoint }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      return { ok: false, error: body.error || 'Could not send test alert.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Could not reach the reminder server.' };
  }
}
