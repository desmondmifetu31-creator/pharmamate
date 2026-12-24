import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  ClipboardList,
  FilePlus2,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  RefreshCw,
  Settings,
  X,
} from 'lucide-react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleProvider } from './lib/firebase';
import {
  initNativePushNotifications,
  isNativeApp,
  nativeGoogleSignIn,
  nativeSignOut,
  requestNativeNotificationPermission,
  syncNativeDoseAlarms,
} from './lib/nativeBridge';
import {
  type AddSelfMedicationInput,
  type AuthUserSummary,
  addSelfManagedMedication,
  ensureCareCodeRegistered,
  ensureUserProfile,
  fetchUserProfile,
  subscribeDoseLogs,
  subscribePrescriptions,
  subscribeRefillRequests,
  updateUserProfile,
} from './lib/dataService';
import {
  type AppNotification,
  type DoseLog,
  type Prescription,
  type RefillRequest,
  type UserProfile,
  type WorkspaceMode,
} from './types/medication';
import {
  buildScheduleForDate,
  formatDateISO,
  formatTimeDisplay,
} from './lib/schedule';
import { playGentleReminderChime } from './lib/accessibility';
import {
  getCurrentPushEndpoint,
  sendTestWebPush,
  subscribeToWebPush,
  syncPushSchedules,
} from './lib/pushNotifications';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingPage } from './components/LandingPage';
import { WorkspaceSelector } from './components/WorkspaceSelector';
import { PatientWorkspace, type PatientTab } from './components/patient/PatientWorkspace';
import { PatientHelpView } from './components/patient/PatientHelpView';
import { HealthAssistantView } from './components/patient/HealthAssistantView';
import { AddMedicationModal } from './components/patient/AddMedicationModal';
import { TodayScheduleView } from './components/patient/TodayScheduleView';
import { MyPrescriptionsView } from './components/patient/MyPrescriptionsView';
import { HistoryAdherenceView } from './components/patient/HistoryAdherenceView';
import {
  type ConnectedPatient,
  PharmacistOverviewView,
} from './components/pharmacist/PharmacistOverviewView';
import { IssuePrescriptionView } from './components/pharmacist/IssuePrescriptionView';
import { PrescriptionsTableView } from './components/pharmacist/PrescriptionsTableView';
import { RefillRequestsView } from './components/pharmacist/RefillRequestsView';
import { MessagesInboxView } from './components/MessagesInboxView';
import { MessageDrawer } from './components/MessageDrawer';
import { NotificationDrawer } from './components/NotificationDrawer';
import { ProfileSettingsModal } from './components/ProfileSettingsModal';
import { CallModal, type CallTarget } from './components/CallModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';

type PharmacistTab = 'overview' | 'issue' | 'prescriptions' | 'refills' | 'messages';

function PharmamateWorkspace() {
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<AuthUserSummary | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [savingRole, setSavingRole] = useState(false);
  const [roleError, setRoleError] = useState<string | null>(null);
  const [patientTab, setPatientTab] = useState<PatientTab>('schedule');
  const [pharmacistTab, setPharmacistTab] = useState<PharmacistTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [confirmedRxIds, setConfirmedRxIds] = useState<string[]>([]);
  const [prescriptionsLoading, setPrescriptionsLoading] = useState(true);
  const [refillRequests, setRefillRequests] = useState<RefillRequest[]>([]);
  const [logsByRx, setLogsByRx] = useState<Record<string, Record<string, DoseLog>>>({});

  const [messageRx, setMessageRx] = useState<Prescription | null>(null);
  const [callTarget, setCallTarget] = useState<CallTarget | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [addMedOpen, setAddMedOpen] = useState(false);
  const [prefilledPatient, setPrefilledPatient] = useState<ConnectedPatient | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(
    () => (typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'),
  );
  const [pushActive, setPushActive] = useState(false);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const pushEndpointRef = useRef<string | null>(null);
  const notifiedSlotsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const handleQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 4000);
  };

  // Auth listener & profile hydration
  useEffect(() => {
    let active = true;

    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      if (!active) return;
      if (!fbUser) {
        setAuthUser(null);
        setProfile(null);
        setRoleError(null);
        setPrescriptions([]);
        setConfirmedRxIds([]);
        setRefillRequests([]);
        setLogsByRx({});
        setPrescriptionsLoading(false);
        setAuthReady(true);
        return;
      }

      const summary: AuthUserSummary = {
        uid: fbUser.uid,
        email: fbUser.email ?? null,
        displayName: fbUser.displayName ?? null,
      };
      setAuthUser(summary);

      void (async () => {
        try {
          const userProfile = await fetchUserProfile(summary.uid);
          if (active) {
            setProfile(userProfile);
            setAuthError(null);
          }
          if (userProfile) {
            void ensureCareCodeRegistered(userProfile);
          }
        } catch (err) {
          console.error('Failed to hydrate profile:', err);
          if (active) {
            const msg = err instanceof Error ? err.message : '';
            if (msg.includes('Missing or insufficient permissions')) {
              setAuthError(
                'Database rules are not published yet. Publish firestore.rules in Firebase Console, then refresh.',
              );
            } else {
              setAuthError('Unable to load your profile right now. Please try signing in again.');
            }
          }
        } finally {
          if (active) setAuthReady(true);
        }
      })();
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const uid = authUser?.uid ?? null;
  const workspaceMode: WorkspaceMode = profile?.preferredWorkspace ?? 'patient';
  const scopeField = workspaceMode === 'patient' ? 'patientId' : 'pharmacistId';

  // Live prescriptions listener scoped to current workspace role
  useEffect(() => {
    if (!authReady || !uid || !profile?.roleLocked) return;
    setPrescriptionsLoading(true);
    setConfirmedRxIds([]);
    const unsubscribe = subscribePrescriptions(
      uid,
      scopeField,
      (list) => {
        setPrescriptions(list);
        setConfirmedRxIds(list.slice(0, 12).map((rx) => rx.rxId).sort());
        setPrescriptionsLoading(false);
      },
      () => {
        setPrescriptionsLoading(false);
      },
    );
    return unsubscribe;
  }, [authReady, uid, profile?.roleLocked, scopeField]);

  // Live refill requests listener scoped to current workspace role
  useEffect(() => {
    if (!authReady || !uid || !profile?.roleLocked) return;
    return subscribeRefillRequests(uid, scopeField, setRefillRequests);
  }, [authReady, uid, profile?.roleLocked, scopeField]);

  // Live dose logs listener for active prescriptions (bounded up to 12)
  const confirmedRxIdsKey = confirmedRxIds.join(',');

  useEffect(() => {
    if (!authReady || !uid || !confirmedRxIdsKey) {
      if (!confirmedRxIdsKey) setLogsByRx({});
      return;
    }

    const ids = confirmedRxIdsKey.split(',').filter(Boolean);
    const unsubscribes = ids.map((rxId) =>
      subscribeDoseLogs(rxId, uid, scopeField, (map) => {
        setLogsByRx((prev) => ({ ...prev, [rxId]: map }));
      }),
    );

    return () => {
      for (const unsub of unsubscribes) unsub();
    };
  }, [authReady, uid, confirmedRxIdsKey, scopeField]);

  // Compute live notifications (overdue doses, due-soon reminders, pending refills, flagged scripts)
  const todayStr = formatDateISO(new Date());
  const todaySlots = useMemo(
    () => buildScheduleForDate(prescriptions, logsByRx, todayStr, new Date()),
    [prescriptions, logsByRx, todayStr],
  );

  const notifications = useMemo<AppNotification[]>(() => {
    const items: AppNotification[] = [];

    if (workspaceMode === 'patient') {
      for (const slot of todaySlots) {
        if (slot.status === 'overdue') {
          items.push({
            id: `overdue_${slot.slotKey}`,
            kind: 'missed',
            title: `Overdue: ${slot.rx.medicationName}`,
            detail: `${slot.rx.dosage} scheduled at ${formatTimeDisplay(slot.scheduledTime)} has not been logged.`,
            timestampLabel: `Today · ${formatTimeDisplay(slot.scheduledTime)}`,
            rxId: slot.rx.rxId,
          });
        } else if (slot.status === 'due_soon') {
          items.push({
            id: `due_${slot.slotKey}`,
            kind: 'due_soon',
            title: `Upcoming dose: ${slot.rx.medicationName}`,
            detail: `Take ${slot.rx.dosage} (${slot.minutesFromNow <= 0 ? 'due now' : `in ${slot.minutesFromNow} min`}).`,
            timestampLabel: `Today · ${formatTimeDisplay(slot.scheduledTime)}`,
            rxId: slot.rx.rxId,
          });
        }
      }
      for (const req of refillRequests) {
        if (req.status !== 'pending') {
          items.push({
            id: `refill_${req.reqId}`,
            kind: 'refill',
            title: `Refill ${req.status}: ${req.medicationName}`,
            detail: req.pharmacistNote || `Refill request for ${req.rxNumber} was ${req.status}.`,
            timestampLabel: req.rxNumber,
            rxId: req.rxId,
          });
        }
      }
    } else {
      for (const req of refillRequests) {
        if (req.status === 'pending') {
          items.push({
            id: `prefill_${req.reqId}`,
            kind: 'refill',
            title: `Pending refill: ${req.medicationName}`,
            detail: `${req.patientName} requested a refill on ${req.rxNumber}.`,
            timestampLabel: 'Action needed',
            rxId: req.rxId,
          });
        }
      }
      for (const rx of prescriptions) {
        if (rx.status === 'active' && rx.dosesMissed > 0) {
          items.push({
            id: `pmiss_${rx.rxId}`,
            kind: 'missed',
            title: `Missed doses: ${rx.patientName}`,
            detail: `${rx.dosesMissed} missed dose(s) logged on ${rx.medicationName} (${rx.rxNumber}).`,
            timestampLabel: 'Adherence alert',
            rxId: rx.rxId,
          });
        }
      }
    }

    return items;
  }, [workspaceMode, todaySlots, refillRequests, prescriptions]);

  // Optional browser notification + gentle chime dispatch for newly due/overdue doses
  useEffect(() => {
    if (!profile?.notificationsEnabled || workspaceMode !== 'patient') {
      return;
    }
    for (const slot of todaySlots) {
      if (
        (slot.status === 'due_soon' || slot.status === 'overdue') &&
        !notifiedSlotsRef.current.has(slot.slotKey)
      ) {
        notifiedSlotsRef.current.add(slot.slotKey);
        playGentleReminderChime();
        if (notifPermission === 'granted') {
          try {
            new Notification(`Pharmamate: ${slot.rx.medicationName}`, {
              body: `${slot.rx.dosage} scheduled for ${formatTimeDisplay(slot.scheduledTime)}.`,
            });
          } catch {
            // Ignore browser notification exceptions in restricted iframes
          }
        }
      }
    }
  }, [todaySlots, profile?.notificationsEnabled, notifPermission, workspaceMode]);

  // Detect existing Web Push subscription & listen for notification click messages from SW
  useEffect(() => {
    let active = true;
    void getCurrentPushEndpoint().then((endpoint) => {
      if (!active) return;
      pushEndpointRef.current = endpoint;
      setPushActive(Boolean(endpoint));
    });

    const handleSwMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string } | undefined;
      if (data?.type === 'PHARMAMATE_NOTIFICATION_CLICK') {
        setPatientTab('schedule');
      }
    };

    navigator.serviceWorker?.addEventListener('message', handleSwMessage);
    return () => {
      active = false;
      navigator.serviceWorker?.removeEventListener('message', handleSwMessage);
    };
  }, [uid]);

  // Keep server-side dose reminder scheduler synced with active prescriptions
  const activeScheduleSignature = useMemo(
    () =>
      prescriptions
        .filter((r) => r.status === 'active')
        .map((r) => `${r.rxId}:${(r.timesOfDay || []).join(',')}:${r.startDate}:${r.endDate}`)
        .sort()
        .join('|'),
    [prescriptions],
  );

  useEffect(() => {
    if (!isNativeApp() || workspaceMode !== 'patient' || !profile?.uid) {
      return;
    }
    const timer = window.setTimeout(() => {
      void syncNativeDoseAlarms(prescriptions);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [workspaceMode, profile?.uid, activeScheduleSignature, prescriptions]);

  useEffect(() => {
    if (!isNativeApp() || !profile?.uid) {
      return;
    }
    let cleanup = () => {};
    void initNativePushNotifications({
      onOpen: (data) => {
        if (workspaceMode === 'patient') {
          setPatientTab(data.type === 'dose_alarm' ? 'schedule' : 'prescriptions');
        } else {
          setPharmacistTab(data.type === 'refill' ? 'refills' : 'messages');
        }
      },
    }).then((fn) => {
      cleanup = fn;
    });
    return () => cleanup();
  }, [profile?.uid, workspaceMode]);

  useEffect(() => {
    if (
      isNativeApp() ||
      workspaceMode !== 'patient' ||
      !profile?.uid ||
      !profile.notificationsEnabled ||
      notifPermission !== 'granted' ||
      !pushActive
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      void syncPushSchedules(profile.uid, prescriptions, pushEndpointRef.current);
    }, 600);
    return () => window.clearTimeout(timer);
  }, [workspaceMode, profile?.uid, profile?.notificationsEnabled, notifPermission, pushActive, activeScheduleSignature, prescriptions]);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      if (isNativeApp()) {
        await nativeGoogleSignIn();
      } else {
        await signInWithPopup(auth, googleProvider);
      }
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      console.error('Google sign-in error:', code, err);
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthNotice('Sign-in cancelled. Tap Continue with Google whenever you are ready.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Please allow pop-ups in your browser to sign in with Google.');
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError(
          `This domain (${window.location.hostname}) is not authorized yet. Add it under Firebase Console → Authentication → Settings → Authorized domains.`,
        );
      } else if (code === 'auth/configuration-not-found') {
        setAuthError(
          'Authentication is not set up yet in Firebase. Open Firebase Console → Security → Authentication → Get started, then enable Google.',
        );
      } else if (code === 'auth/operation-not-allowed') {
        setAuthError(
          'Google Sign-In is turned off. Open Firebase Console → Security → Authentication → Sign-in method → Google → Enable → Save.',
        );
      } else if (code === 'auth/invalid-api-key') {
        setAuthError('The Firebase API key appears invalid. Please double-check your web app config.');
      } else if (code === 'auth/network-request-failed') {
        setAuthError('Unable to reach Google right now. Please check your internet connection.');
      } else if (code === 'auth/web-storage-unsupported') {
        setAuthError('Your browser blocked sign-in storage. Enable cookies/site data and try again.');
      } else if (code === 'auth/internal-error') {
        const msg = err instanceof Error ? err.message : '';
        setAuthError(
          `Google Sign-In hit a setup error (${code}). Check that Google is enabled with a support email in Firebase Authentication.${msg ? ` Details: ${msg}` : ''}`,
        );
      } else {
        const msg = err instanceof Error ? err.message : '';
        setAuthError(
          `Google Sign-In failed${code ? ` (${code})` : ''}.${msg ? ` ${msg}` : ' Please try again.'}`,
        );
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await nativeSignOut();
    await signOut(auth);
    setRoleError(null);
    setMessageRx(null);
    setCallTarget(null);
    setNotificationsOpen(false);
    setSettingsOpen(false);
    setPrefilledPatient(null);
  };

  const handleAssignPermanentRole = async (mode: WorkspaceMode) => {
    if (!authUser || savingRole) return;
    setSavingRole(true);
    setRoleError(null);
    try {
      if (!profile) {
        const created = await ensureUserProfile(authUser, mode);
        setProfile(created);
      } else {
        await updateUserProfile(profile.uid, profile.careCode, {
          preferredWorkspace: mode,
          roleLocked: true,
        });
        setProfile({ ...profile, preferredWorkspace: mode, roleLocked: true });
      }
    } catch {
      setRoleError('Could not save your account type. Please try again.');
    } finally {
      setSavingRole(false);
    }
  };

  const handleOpenCallPharmacist = (rx: Prescription | null) => {
    const fallbackRx = rx ?? prescriptions.find((r) => Boolean(r.pharmacistPhone)) ?? prescriptions[0] ?? null;
    if (!fallbackRx) {
      setCallTarget({
        name: 'Your Pharmacy',
        roleLabel: 'Direct Phone Call',
        subtitle: 'Add a pharmacy number or link a prescription to call your pharmacist in one tap.',
        phone: profile?.phoneNumber ?? '',
      });
      return;
    }
    setCallTarget({
      name: fallbackRx.pharmacistName,
      roleLabel: fallbackRx.pharmacyName || 'Pharmacist',
      subtitle: `Calling about ${fallbackRx.medicationName} (${fallbackRx.dosage})`,
      phone: fallbackRx.pharmacistPhone ?? '',
      onMessageInstead: () => setMessageRx(fallbackRx),
    });
  };

  const handleOpenCallPatient = (rx: Prescription) => {
    setCallTarget({
      name: rx.patientName,
      roleLabel: `Patient · ${rx.patientCareCode}`,
      subtitle: `Calling about ${rx.medicationName} (${rx.dosage}, ${rx.rxNumber})`,
      phone: rx.patientPhone ?? '',
      onMessageInstead: () => setMessageRx(rx),
    });
  };

  const handleEnableBrowserNotifications = async () => {
    if (!profile) return;
    if (isNativeApp()) {
      const granted = await requestNativeNotificationPermission();
      if (granted) {
        setNotifPermission('granted');
        await updateUserProfile(profile.uid, profile.careCode, { notificationsEnabled: true });
        setProfile({ ...profile, notificationsEnabled: true });
        const count = await syncNativeDoseAlarms(prescriptions);
        setPushActive(true);
        showToast(
          count > 0
            ? `Daily phone alarms enabled for ${count} scheduled dose(s).`
            : 'Phone reminders are turned on!',
        );
      } else {
        showToast('Please allow notifications in your phone Settings to get medicine alarms.');
      }
      return;
    }
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const permission = await Notification.requestPermission();
      setNotifPermission(permission);
      if (permission === 'granted') {
        await updateUserProfile(profile.uid, profile.careCode, { notificationsEnabled: true });
        setProfile({ ...profile, notificationsEnabled: true });
        const subResult = await subscribeToWebPush(profile, prescriptions);
        if (subResult.ok) {
          pushEndpointRef.current = subResult.endpoint;
          setPushActive(true);
          showToast('Background medication reminders are now active on this device.');
        } else {
          showToast(subResult.error || 'In-app reminders enabled.');
        }
      } else {
        showToast('Please allow notifications in your browser settings to receive alerts.');
      }
    } catch {
      showToast('Unable to enable browser notifications in this window.');
    }
  };

  const handleSendTestPush = async () => {
    if (!profile) return;
    if (!pushActive) {
      const subResult = await subscribeToWebPush(profile, prescriptions);
      if (!subResult.ok) {
        showToast(subResult.error || 'Turn on reminders first to send a test alert.');
        return;
      }
      pushEndpointRef.current = subResult.endpoint;
      setPushActive(true);
    }
    const result = await sendTestWebPush(profile.uid, pushEndpointRef.current);
    if (result.ok) {
      showToast('Test alert sent! Check your device notification tray.');
    } else {
      showToast(result.error || 'Could not send test alert.');
    }
  };

  const handleAddSelfMedication = async (input: AddSelfMedicationInput) => {
    if (!profile) return;
    await addSelfManagedMedication(profile, input);
    showToast(`${input.medicationName} added to your schedule.`);
  };

  const handleSelectNotification = (notif: AppNotification) => {
    if (workspaceMode === 'patient') {
      if (notif.kind === 'missed' || notif.kind === 'due_soon') {
        setPatientTab('schedule');
      } else {
        setPatientTab('prescriptions');
      }
    } else {
      if (notif.kind === 'refill') {
        setPharmacistTab('refills');
      } else {
        setPharmacistTab('prescriptions');
      }
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F7F9FA] flex items-center justify-center">
        <div className="text-center space-y-2">
          <p className="font-display text-lg font-bold text-[#0F172A]">Pharmamate</p>
          <p className="text-xs text-[#64748B]">Loading workspace...</p>
        </div>
      </div>
    );
  }

  if (!authUser) {
    return (
      <LandingPage
        onGoogleSignIn={handleGoogleSignIn}
        signingIn={signingIn}
        authError={authError}
        authNotice={authNotice}
      />
    );
  }

  // One-time role setup for new accounts (or legacy accounts not yet locked to one role)
  if (!profile || !profile.roleLocked) {
    const displayName =
      profile?.displayName ||
      authUser.displayName ||
      authUser.email?.split('@')[0] ||
      'Member';
    return (
      <WorkspaceSelector
        displayName={displayName}
        onSelect={handleAssignPermanentRole}
        onSignOut={handleSignOut}
        saving={savingRole}
        error={roleError || authError}
      />
    );
  }

  const primaryPharmacistRx =
    prescriptions.find((r) => r.status === 'active' && Boolean(r.pharmacistPhone)) ??
    prescriptions.find((r) => r.status === 'active') ??
    prescriptions[0] ??
    null;

  const sharedOverlays = (
    <>
      <CallModal
        target={callTarget}
        onClose={() => setCallTarget(null)}
        onOpenProfile={() => setSettingsOpen(true)}
      />

      <MessageDrawer
        rx={messageRx}
        profile={profile}
        workspaceMode={workspaceMode}
        onClose={() => setMessageRx(null)}
      />

      <NotificationDrawer
        open={notificationsOpen}
        notifications={notifications}
        browserNotifPermission={notifPermission}
        notificationsEnabled={profile.notificationsEnabled}
        pushActive={pushActive}
        onEnableNotifications={handleEnableBrowserNotifications}
        onSendTestPush={handleSendTestPush}
        onSelectNotification={handleSelectNotification}
        onClose={() => setNotificationsOpen(false)}
      />

      <ProfileSettingsModal
        open={settingsOpen}
        profile={profile}
        onUpdated={(updates) => setProfile((prev) => (prev ? { ...prev, ...updates } : prev))}
        onClose={() => setSettingsOpen(false)}
      />

      {workspaceMode === 'patient' && (
        <AddMedicationModal
          open={addMedOpen}
          onClose={() => setAddMedOpen(false)}
          onSubmit={handleAddSelfMedication}
        />
      )}

      {toast && (
        <div
          role="status"
          className="fixed bottom-24 lg:bottom-5 right-5 z-50 bg-[#0F172A] text-white px-4 py-3 rounded-xl shadow-lg text-sm flex items-center gap-2 max-w-sm no-print"
        >
          <CheckCircle2 className="w-4 h-4 text-[#2DD4BF] shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </>
  );

  const mapsQuotaBanner = mapsQuotaExceeded ? (
    <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
      <span>
        Google Maps Platform quota reached. If you are the app owner, visit{' '}
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold text-amber-950 hover:text-amber-800"
        >
          maps developer site
        </a>{' '}
        for instructions to update your account.
      </span>
    </div>
  ) : null;

  // Dedicated, simplified elder-friendly Patient Home (No sidebar!)
  if (workspaceMode === 'patient') {
    return (
      <>
        {mapsQuotaBanner}
        <OfflineIndicator />
        <PatientWorkspace
          profile={profile}
          activeTab={patientTab}
          onSelectTab={setPatientTab}
          notificationCount={notifications.length}
          primaryPharmacistRx={primaryPharmacistRx}
          onOpenNotifications={() => setNotificationsOpen(true)}
          onOpenProfile={() => setSettingsOpen(true)}
          onSignOut={handleSignOut}
          onCallPharmacist={handleOpenCallPharmacist}
        >
          {patientTab === 'schedule' && (
            <TodayScheduleView
              careCode={profile.careCode}
              prescriptions={prescriptions}
              logsByRx={logsByRx}
              loading={prescriptionsLoading}
              onOpenMessages={(rx) => setMessageRx(rx)}
              onCallPharmacist={handleOpenCallPharmacist}
              onAddMedication={() => setAddMedOpen(true)}
              notificationsEnabled={profile.notificationsEnabled}
              notifPermission={notifPermission}
              onEnableReminders={handleEnableBrowserNotifications}
            />
          )}

          {patientTab === 'prescriptions' && (
            <MyPrescriptionsView
              profile={profile}
              prescriptions={prescriptions}
              refillRequests={refillRequests}
              onOpenMessages={(rx) => setMessageRx(rx)}
              onCallPharmacist={handleOpenCallPharmacist}
              onAddMedication={() => setAddMedOpen(true)}
            />
          )}

          {patientTab === 'assistant' && (
            <HealthAssistantView
              profile={profile}
              prescriptions={prescriptions}
            />
          )}

          {patientTab === 'history' && (
            <HistoryAdherenceView prescriptions={prescriptions} logsByRx={logsByRx} />
          )}

          {patientTab === 'help' && (
            <PatientHelpView
              profile={profile}
              prescriptions={prescriptions}
              notificationsEnabled={profile.notificationsEnabled}
              browserNotifPermission={notifPermission}
              pushActive={pushActive}
              onEnableNotifications={handleEnableBrowserNotifications}
              onSendTestPush={handleSendTestPush}
              onCallPharmacist={handleOpenCallPharmacist}
              onOpenMessages={(rx) => setMessageRx(rx)}
              onOpenProfile={() => setSettingsOpen(true)}
              onSignOut={handleSignOut}
            />
          )}
        </PatientWorkspace>
        {sharedOverlays}
      </>
    );
  }

  // Dedicated clinical Pharmacist Console (Structured 260px sidebar)
  const pharmacistNavItems: {
    id: PharmacistTab;
    label: string;
    shortLabel: string;
    icon: typeof LayoutDashboard;
    count?: number;
  }[] = [
    { id: 'overview', label: 'Overview', shortLabel: 'Home', icon: LayoutDashboard },
    { id: 'issue', label: 'Issue Prescription', shortLabel: 'Prescribe', icon: FilePlus2 },
    { id: 'prescriptions', label: 'Prescriptions', shortLabel: 'Meds', icon: ClipboardList },
    {
      id: 'refills',
      label: 'Refill Requests',
      shortLabel: 'Refills',
      icon: RefreshCw,
      count: refillRequests.filter((r) => r.status === 'pending').length || undefined,
    },
    { id: 'messages', label: 'Messages', shortLabel: 'Chat', icon: MessageSquare },
  ];

  const activeBreadcrumb = `Pharmacist Console / ${
    pharmacistNavItems.find((n) => n.id === pharmacistTab)?.label ?? ''
  }`;

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="h-16 px-5 border-b border-[#E2E8F0] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5">
          <img
            src={`${import.meta.env.BASE_URL}icon.svg`}
            alt="Pharmamate"
            className="w-8 h-8 rounded-lg shrink-0"
          />
          <div>
            <span className="font-display text-base font-bold tracking-tight text-[#0F172A] block leading-none">
              Pharmamate
            </span>
            <span className="text-[11px] font-medium text-[#0F766E]">Pharmacist Console</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close navigation"
          className="lg:hidden p-1.5 text-[#475569] hover:text-[#0F172A] rounded-lg cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Clinical Sidebar Navigation */}
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {pharmacistNavItems.map((item) => {
          const Icon = item.icon;
          const active = pharmacistTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setPharmacistTab(item.id);
                setMobileNavOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm font-medium rounded-2xl transition-all whitespace-nowrap cursor-pointer liquid-press ${
                active
                  ? 'bg-[#0F766E]/10 text-[#0F766E] shadow-[inset_0_0_0_1px_rgba(15,118,110,0.14)]'
                  : 'text-[#475569] hover:bg-white/70 hover:text-[#0F172A]'
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </span>
              {item.count ? (
                <span className="font-mono text-xs text-[#B45309] tabular-nums">
                  {item.count}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      {/* Account Footer */}
      <div className="p-4 border-t border-[#E2E8F0] space-y-3 shrink-0">
        <div className="px-1">
          <p className="text-sm font-medium text-[#0F172A] truncate">{profile.displayName}</p>
          <p className="text-[11px] text-[#64748B] truncate mt-0.5">
            {profile.pharmacyName || 'Licensed Pharmacist'}
          </p>
        </div>

        <PWAInstallButton variant="compact" className="w-full" />

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSettingsOpen(true);
              setMobileNavOpen(false);
            }}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#334155] bg-[#F8FAFC] border border-[#E2E8F0] hover:bg-[#F1F5F9] rounded-lg transition-colors cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Profile</span>
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            aria-label="Sign out"
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#475569] hover:text-[#B91C1C] hover:bg-red-50 border border-[#E2E8F0] rounded-lg transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#ECF6F3] via-[#F4F8F7] to-[#E5F1EE] text-[#0F172A] flex flex-col">
      <OfflineIndicator />
      <div className="flex-1 flex min-w-0">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 bg-white/72 backdrop-blur-2xl border-r border-white/75 flex-col shrink-0 sticky top-0 h-screen no-print">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="absolute inset-0 bg-[#0F172A]/30 backdrop-blur-[2px]"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] bg-white/88 backdrop-blur-2xl h-dvh pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] border-r border-white/75 shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-white/70 backdrop-blur-2xl border-b border-white/70 pt-[env(safe-area-inset-top)] no-print">
          <div className="h-14 sm:h-16 px-3 sm:px-4 lg:px-8 flex items-center justify-between gap-2 sm:gap-4">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                aria-label="Open navigation"
                className="lg:hidden h-10 w-10 inline-flex items-center justify-center text-[#475569] hover:text-[#0F172A] hover:bg-white/70 rounded-2xl cursor-pointer shrink-0 liquid-press"
              >
                <Menu className="w-5 h-5" />
              </button>
              <img
                src={`${import.meta.env.BASE_URL}icon.svg`}
                alt="Pharmamate"
                className="lg:hidden w-7 h-7 rounded-lg shrink-0"
              />
              <p className="text-sm font-semibold sm:font-medium text-[#0F172A] sm:text-[#475569] truncate">
                <span className="lg:hidden">
                  {pharmacistNavItems.find((n) => n.id === pharmacistTab)?.label ?? 'Overview'}
                </span>
                <span className="hidden lg:inline">{activeBreadcrumb}</span>
              </p>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setNotificationsOpen(true)}
                aria-label="Open alerts and reminders"
                className="glass-pill h-10 min-w-10 inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 text-xs font-medium text-[#0F172A] rounded-full transition-all whitespace-nowrap cursor-pointer liquid-press"
              >
                <Bell className="w-4 h-4 text-[#475569]" />
                <span className="hidden sm:inline">Alerts</span>
                {notifications.length > 0 && (
                  <span className="font-mono text-[#B91C1C] font-semibold tabular-nums">
                    {notifications.length}
                  </span>
                )}
              </button>

              {pharmacistTab !== 'issue' && (
                <button
                  type="button"
                  onClick={() => {
                    setPrefilledPatient(null);
                    setPharmacistTab('issue');
                  }}
                  className="h-10 px-3.5 sm:px-4 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-full shadow-[0_6px_18px_-6px_rgba(15,118,110,0.65)] transition-all whitespace-nowrap cursor-pointer liquid-press"
                >
                  <span className="sm:hidden">Prescribe</span>
                  <span className="hidden sm:inline">New Prescription</span>
                </button>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-3.5 sm:p-6 lg:p-8 pb-[calc(5.75rem+env(safe-area-inset-bottom))] lg:pb-8 max-w-[1200px] w-full mx-auto">
          {pharmacistTab === 'overview' && (
            <PharmacistOverviewView
              profile={profile}
              prescriptions={prescriptions}
              refillRequests={refillRequests}
              onGoToIssue={(patient) => {
                setPrefilledPatient(patient ?? null);
                setPharmacistTab('issue');
              }}
              onGoToRefills={() => setPharmacistTab('refills')}
              onGoToPrescriptions={() => setPharmacistTab('prescriptions')}
              onGoToMessages={() => setPharmacistTab('messages')}
              onOpenMessages={(rx) => setMessageRx(rx)}
              onCallPatient={handleOpenCallPatient}
            />
          )}

          {pharmacistTab === 'issue' && (
            <IssuePrescriptionView
              profile={profile}
              initialPatient={prefilledPatient}
              onIssued={(_rxId, medName) => {
                setPrefilledPatient(null);
                showToast(`${medName} prescription issued successfully.`);
                setPharmacistTab('prescriptions');
              }}
            />
          )}

          {pharmacistTab === 'prescriptions' && (
            <PrescriptionsTableView
              prescriptions={prescriptions}
              onOpenMessages={(rx) => setMessageRx(rx)}
              onCallPatient={handleOpenCallPatient}
              onGoToIssue={() => {
                setPrefilledPatient(null);
                setPharmacistTab('issue');
              }}
            />
          )}

          {pharmacistTab === 'refills' && (
            <RefillRequestsView
              requests={refillRequests}
              onResolved={(message) => showToast(message)}
            />
          )}

          {pharmacistTab === 'messages' && (
            <MessagesInboxView
              profile={profile}
              workspaceMode="pharmacist"
              prescriptions={prescriptions}
              onOpenThread={(rx) => setMessageRx(rx)}
              onCall={handleOpenCallPatient}
            />
          )}
        </main>
      </div>

      {/* Floating Apple Liquid Glass Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Pharmacist navigation"
        className="lg:hidden fixed bottom-2 inset-x-2.5 z-30 glass-surface rounded-3xl pb-[env(safe-area-inset-bottom)] no-print"
      >
        <div className="px-1.5 h-16 grid grid-cols-5 gap-0.5 items-center">
          {pharmacistNavItems.map((item) => {
            const Icon = item.icon;
            const active = pharmacistTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setPharmacistTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative h-12 rounded-2xl flex flex-col items-center justify-center gap-0.5 transition-all liquid-press cursor-pointer min-w-0 ${
                  active
                    ? 'bg-[#0F766E]/12 text-[#0F766E]'
                    : 'text-[#475569] hover:bg-white/60 hover:text-[#0F172A]'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                {item.count ? (
                  <span className="absolute top-1 right-2 min-w-4 h-4 px-1 rounded-full bg-[#F59E0B] text-white font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {item.count}
                  </span>
                ) : null}
                <span className="text-[11px] font-semibold leading-none whitespace-nowrap truncate max-w-full px-0.5">
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      </div>
      {sharedOverlays}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PharmamateWorkspace />
    </ErrorBoundary>
  );
}
