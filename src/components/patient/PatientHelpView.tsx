import { useMemo, useState } from 'react';
import {
  Bell,
  BellRing,
  Check,
  Copy,
  LogOut,
  MessageSquare,
  PhoneCall,
  Send,
  UserRound,
  Volume2,
} from 'lucide-react';
import { type Prescription, type UserProfile } from '../../types/medication';
import { canSpeak, playGentleReminderChime, speakText } from '../../lib/accessibility';
import { PWAInstallButton } from '../PWAInstallButton';

interface PatientHelpViewProps {
  profile: UserProfile;
  prescriptions: Prescription[];
  notificationsEnabled: boolean;
  browserNotifPermission: NotificationPermission | 'unsupported';
  pushActive: boolean;
  onEnableNotifications: () => Promise<void>;
  onSendTestPush: () => Promise<void>;
  onCallPharmacist: (rx: Prescription | null) => void;
  onOpenMessages: (rx: Prescription) => void;
  onOpenProfile: () => void;
  onSignOut: () => void;
}

export function PatientHelpView({
  profile,
  prescriptions,
  notificationsEnabled,
  browserNotifPermission,
  pushActive,
  onEnableNotifications,
  onSendTestPush,
  onCallPharmacist,
  onOpenMessages,
  onOpenProfile,
  onSignOut,
}: PatientHelpViewProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [chimePlayed, setChimePlayed] = useState(false);
  const [sendingTestPush, setSendingTestPush] = useState(false);

  // Deduplicate pharmacies/pharmacists so elderly patients see simple contact cards
  const contacts = useMemo(() => {
    const seen = new Map<string, Prescription>();
    for (const rx of prescriptions) {
      if (rx.pharmacyName === 'Self-added medicine') continue;
      const key = `${rx.pharmacistId}_${rx.pharmacyName}`;
      const existing = seen.get(key);
      if (!existing || (!existing.pharmacistPhone && rx.pharmacistPhone)) {
        seen.set(key, rx);
      }
    }
    return Array.from(seen.values());
  }, [prescriptions]);

  const pharmacistPrescriptions = useMemo(
    () => prescriptions.filter((rx) => rx.pharmacyName !== 'Self-added medicine'),
    [prescriptions],
  );

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(profile.careCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      setCopiedCode(false);
    }
  };

  const handleTestChime = () => {
    playGentleReminderChime();
    setChimePlayed(true);
    setTimeout(() => setChimePlayed(false), 2000);
  };

  const handleTestVoice = () => {
    speakText(
      `Hello ${profile.displayName.split(' ')[0]}. This is your Pharmamate reminder voice. Take your medicine with a full glass of water.`,
    );
  };

  const handleTestPush = async () => {
    if (sendingTestPush) return;
    setSendingTestPush(true);
    try {
      await onSendTestPush();
    } finally {
      setSendingTestPush(false);
    }
  };

  const alertsAreOn = notificationsEnabled && browserNotifPermission === 'granted';

  return (
    <div className="space-y-4 sm:space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
          Call &amp; Help
        </h1>
        <p className="text-sm sm:text-base text-[#475569] mt-0.5 sm:mt-1">
          Reach your pharmacist directly or adjust your reminder sound.
        </p>
      </div>

      {/* Direct Call Section */}
      <section className="space-y-4">
        <h2 className="font-display text-xl font-bold text-[#0F172A]">
          Call Your Pharmacist
        </h2>

        {contacts.length === 0 ? (
          <div className="bg-white border-2 border-[#E2E8F0] rounded-2xl sm:rounded-3xl p-4 sm:p-6 space-y-3.5 sm:space-y-4">
            <p className="text-lg font-semibold text-[#0F172A]">
              No pharmacist connected yet
            </p>
            <p className="text-base text-[#475569] leading-relaxed">
              Share your Care Code below with your pharmacy, or add a phone number in your Profile
              so you can call anytime.
            </p>
            <button
              type="button"
              onClick={() => onCallPharmacist(null)}
              className="w-full h-14 inline-flex items-center justify-center gap-3 rounded-2xl bg-[#15803D] hover:bg-[#166534] text-white text-base font-semibold transition-colors cursor-pointer"
            >
              <PhoneCall className="w-5 h-5" />
              <span>View Call Options</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {contacts.map((rx) => (
              <div
                key={`${rx.pharmacistId}_${rx.pharmacyName}`}
                className="bg-white border-2 border-[#BBF7D0] rounded-2xl sm:rounded-3xl p-4 sm:p-6 space-y-3.5 sm:space-y-4"
              >
                <div>
                  <p className="text-sm font-semibold text-[#15803D]">
                    {rx.pharmacyName || 'Your Pharmacy'}
                  </p>
                  <p className="font-display text-xl sm:text-2xl font-bold text-[#0F172A] mt-0.5 break-words">
                    {rx.pharmacistName}
                  </p>
                  {rx.pharmacistPhone ? (
                    <p className="font-mono text-xl font-semibold text-[#0F172A] tabular-nums mt-1">
                      {rx.pharmacistPhone}
                    </p>
                  ) : (
                    <p className="text-sm text-[#64748B] mt-1">
                      No phone number listed yet — send a message below.
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => onCallPharmacist(rx)}
                    className="h-14 inline-flex items-center justify-center gap-2.5 rounded-2xl bg-[#15803D] hover:bg-[#166534] text-white text-base font-semibold transition-colors cursor-pointer"
                  >
                    <PhoneCall className="w-5 h-5" />
                    <span>Call Pharmacist</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenMessages(rx)}
                    className="h-14 inline-flex items-center justify-center gap-2.5 rounded-2xl bg-[#F0FDFA] hover:bg-[#CCFBF1] text-[#0F766E] border-2 border-[#99F6E4] text-base font-semibold transition-colors cursor-pointer"
                  >
                    <MessageSquare className="w-5 h-5" />
                    <span>Send Message</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Care Code Card */}
      <section className="bg-white border-2 border-[#E2E8F0] rounded-2xl sm:rounded-3xl p-4 sm:p-6 space-y-3.5 sm:space-y-4">
        <div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#0F172A]">Your Care Code</h2>
          <p className="text-sm sm:text-base text-[#475569] mt-1">
            Give this code to your pharmacist so they can send your medicines right here.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 p-3.5 sm:p-4 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]">
          <span className="font-mono text-xl sm:text-3xl font-bold text-[#0F172A] tracking-wider tabular-nums break-all">
            {profile.careCode}
          </span>
          <button
            type="button"
            onClick={handleCopyCode}
            className="h-12 px-5 inline-flex items-center justify-center gap-2 rounded-xl bg-white border-2 border-[#CBD5E1] hover:bg-[#F1F5F9] text-[#0F172A] text-base font-semibold transition-colors cursor-pointer shrink-0"
          >
            {copiedCode ? (
              <Check className="w-5 h-5 text-[#15803D]" />
            ) : (
              <Copy className="w-5 h-5" />
            )}
            <span>{copiedCode ? 'Copied' : 'Copy Code'}</span>
          </button>
        </div>
      </section>

      {/* Install Pharmamate App Card */}
      <PWAInstallButton variant="card" />

      {/* Reminder Sound & Voice Help */}
      <section className="bg-white border-2 border-[#E2E8F0] rounded-2xl sm:rounded-3xl p-4 sm:p-6 space-y-3.5 sm:space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#0F172A]">
              Reminders &amp; Sound
            </h2>
            <p className="text-sm sm:text-base text-[#475569] mt-1">
              Get real background alerts and a gentle chime when it is time to take your medicine.
            </p>
          </div>
          {pushActive && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803D] bg-[#DCFCE7] border border-[#86EFAC] rounded-lg px-2.5 py-1">
              <BellRing className="w-3.5 h-3.5" />
              <span>Background alerts active</span>
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onEnableNotifications}
            disabled={(alertsAreOn && pushActive) || browserNotifPermission === 'unsupported'}
            className={`h-14 inline-flex items-center justify-center gap-2.5 rounded-2xl text-base font-semibold transition-colors cursor-pointer disabled:cursor-default ${
              alertsAreOn && pushActive
                ? 'bg-[#DCFCE7] text-[#15803D] border-2 border-[#86EFAC]'
                : 'bg-[#0F766E] hover:bg-[#115E59] text-white'
            }`}
          >
            {alertsAreOn && pushActive ? (
              <BellRing className="w-5 h-5" />
            ) : (
              <Bell className="w-5 h-5" />
            )}
            <span>
              {alertsAreOn && pushActive
                ? 'Alerts Are On'
                : browserNotifPermission === 'unsupported'
                  ? 'Alerts Not Supported'
                  : alertsAreOn
                    ? 'Activate Background Alerts'
                    : 'Turn On Reminders'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleTestChime}
            className="h-14 inline-flex items-center justify-center gap-2.5 rounded-2xl bg-white border-2 border-[#CBD5E1] hover:bg-[#F8FAFC] text-[#0F172A] text-base font-semibold transition-colors cursor-pointer"
          >
            <Volume2 className="w-5 h-5 text-[#0F766E]" />
            <span>{chimePlayed ? 'Playing Chime...' : 'Test Chime Sound'}</span>
          </button>
        </div>

        {alertsAreOn && (
          <button
            type="button"
            onClick={handleTestPush}
            disabled={sendingTestPush}
            className="w-full h-12 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#F0FDFA] border-2 border-[#99F6E4] hover:bg-[#CCFBF1] text-[#0F766E] text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>{sendingTestPush ? 'Sending Test Alert...' : 'Send Test Alert to This Device'}</span>
          </button>
        )}

        {canSpeak() && (
          <button
            type="button"
            onClick={handleTestVoice}
            className="w-full h-12 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#F8FAFC] border border-[#CBD5E1] hover:bg-[#F1F5F9] text-[#0F172A] text-sm font-semibold transition-colors cursor-pointer"
          >
            <Volume2 className="w-4 h-4" />
            <span>Test Read-Aloud Voice</span>
          </button>
        )}

        <p className="text-xs text-[#64748B] leading-relaxed">
          Background reminders work best on Android and desktop when installed, and on iPhone after
          adding Pharmamate to your Home Screen. An internet connection is required to receive push
          alerts.
        </p>
      </section>

      {/* Profile & Phone Shortcut */}
      <section className="bg-white border-2 border-[#E2E8F0] rounded-2xl sm:rounded-3xl p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-4">
        <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
          <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-[#F1F5F9] text-[#334155] flex items-center justify-center shrink-0">
            <UserRound className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <div className="min-w-0">
            <p className="text-base sm:text-lg font-bold text-[#0F172A] truncate">{profile.displayName}</p>
            <p className="text-xs sm:text-sm text-[#475569]">
              {profile.phoneNumber ? `Phone: ${profile.phoneNumber}` : 'Add your phone number so your pharmacist can call you'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenProfile}
          className="w-full sm:w-auto h-12 px-5 rounded-2xl bg-white border-2 border-[#CBD5E1] hover:bg-[#F8FAFC] text-[#0F172A] text-base font-semibold transition-colors whitespace-nowrap cursor-pointer"
        >
          Edit Profile
        </button>
      </section>

      {/* Recent Medicine Message Threads */}
      {pharmacistPrescriptions.length > 0 && (
        <section className="bg-white border-2 border-[#E2E8F0] rounded-2xl sm:rounded-3xl overflow-hidden">
          <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#E2E8F0]">
            <h2 className="font-display text-lg font-bold text-[#0F172A]">
              Ask About a Medicine
            </h2>
          </div>
          <div className="divide-y divide-[#E2E8F0]">
            {pharmacistPrescriptions.slice(0, 6).map((rx) => (
              <div
                key={rx.rxId}
                className="px-4 sm:px-6 py-3.5 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-base font-bold text-[#0F172A] break-words">
                    {rx.medicationName}{' '}
                    <span className="font-normal text-[#475569]">{rx.dosage}</span>
                  </p>
                  <p className="text-sm text-[#64748B]">
                    {rx.pharmacistName} · {rx.pharmacyName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenMessages(rx)}
                  className="w-full sm:w-auto h-11 px-4 inline-flex items-center justify-center gap-2 rounded-xl bg-[#F0FDFA] hover:bg-[#CCFBF1] text-[#0F766E] text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>Message</span>
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Account Sign Out (easy to reach on mobile phones) */}
      <button
        type="button"
        onClick={onSignOut}
        className="w-full h-14 inline-flex items-center justify-center gap-2.5 rounded-2xl bg-white border-2 border-[#E2E8F0] hover:bg-red-50 hover:border-red-200 text-[#B91C1C] text-base font-semibold transition-colors cursor-pointer"
      >
        <LogOut className="w-5 h-5" />
        <span>Sign Out</span>
      </button>
    </div>
  );
}
