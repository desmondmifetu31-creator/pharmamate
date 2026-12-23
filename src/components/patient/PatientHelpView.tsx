import { useMemo, useState } from 'react';
import {
  Bell,
  BellRing,
  Check,
  ChevronDown,
  Copy,
  LogOut,
  MessageSquare,
  PhoneCall,
  Send,
  Share2,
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
  const [soundOpen, setSoundOpen] = useState(false);
  const [messagesOpen, setMessagesOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);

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
    <div className="space-y-4">
      <div className="pt-1">
        <h1 className="font-display text-3xl font-bold tracking-tight text-[#0F172A]">Help</h1>
        <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
          Your Care Code, pharmacist contact, and settings.
        </p>
      </div>

      {/* Primary Care Code Card */}
      <section className="glass-surface rounded-3xl p-5 space-y-3">
        <div>
          <h2 className="font-display text-base font-semibold text-[#0F172A]">Your Care Code</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Share this code with your pharmacist so they can connect with you.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-white/80 border border-[#E2E8F0]">
          <span className="font-mono text-xl sm:text-2xl font-bold text-[#0F172A] tracking-wider tabular-nums break-all select-all">
            {profile.careCode}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyCode}
              className="liquid-press flex-1 sm:flex-none h-10 px-4 inline-flex items-center justify-center gap-1.5 rounded-full bg-white border border-[#CBD5E1] text-[#0F172A] text-xs font-semibold cursor-pointer"
            >
              {copiedCode ? <Check className="w-4 h-4 text-[#15803D]" /> : <Copy className="w-4 h-4" />}
              <span>{copiedCode ? 'Copied' : 'Copy'}</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                const text = `Here is my Pharmamate Care Code: ${profile.careCode}. Enter this in your Pharmacist Console to connect and send my prescriptions.`;
                if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
                  try {
                    await navigator.share({ title: 'My Pharmamate Care Code', text });
                    return;
                  } catch (err) {
                    if ((err as { name?: string })?.name === 'AbortError') return;
                  }
                }
                await handleCopyCode();
              }}
              className="liquid-press flex-1 sm:flex-none h-10 px-4 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share</span>
            </button>
          </div>
        </div>
      </section>

      {/* Connected Pharmacist Call Card(s) */}
      {contacts.length > 0 && (
        <section className="space-y-3">
          {contacts.map((rx) => (
            <div
              key={`${rx.pharmacistId}_${rx.pharmacyName}`}
              className="glass-surface rounded-3xl p-5 space-y-3.5"
            >
              <div>
                <p className="text-xs font-semibold text-[#15803D]">
                  {rx.pharmacyName || 'Your Pharmacy'}
                </p>
                <p className="font-display text-xl font-bold text-[#0F172A] mt-0.5 break-words">
                  {rx.pharmacistName}
                </p>
                {rx.pharmacistPhone && (
                  <p className="font-mono text-sm font-semibold text-[#475569] tabular-nums mt-0.5">
                    {rx.pharmacistPhone}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onCallPharmacist(rx)}
                  className="liquid-press flex-1 h-11 inline-flex items-center justify-center gap-2 rounded-full bg-[#15803D] hover:bg-[#166534] text-white text-sm font-semibold cursor-pointer"
                >
                  <PhoneCall className="w-4 h-4" />
                  <span>Call</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenMessages(rx)}
                  className="liquid-press flex-1 h-11 inline-flex items-center justify-center gap-2 rounded-full bg-[#F0FDFA] text-[#0F766E] border border-[#99F6E4] text-sm font-semibold cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>Message</span>
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Expandable Settings Sections */}
      <div className="space-y-3">
        {/* 1. Reminders & Sound */}
        <section className="glass-surface rounded-3xl overflow-hidden">
          <button
            type="button"
            onClick={() => setSoundOpen((prev) => !prev)}
            aria-expanded={soundOpen}
            className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-white/40 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-2xl bg-[#0F766E]/10 text-[#0F766E] flex items-center justify-center shrink-0">
                {alertsAreOn ? <BellRing className="w-4.5 h-4.5" /> : <Bell className="w-4.5 h-4.5" />}
              </div>
              <div className="min-w-0">
                <p className="font-display text-sm sm:text-base font-semibold text-[#0F172A]">
                  Reminders &amp; Sound
                </p>
                <p className="text-xs text-[#64748B]">
                  {alertsAreOn && pushActive
                    ? 'Background alerts active'
                    : alertsAreOn
                      ? 'Alerts on'
                      : 'Tap to turn on alerts'}
                </p>
              </div>
            </div>
            <ChevronDown
              className={`w-4.5 h-4.5 text-[#64748B] shrink-0 transition-transform duration-300 ${
                soundOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          <div className="liquid-collapse" data-open={soundOpen ? 'true' : 'false'}>
            <div>
              <div className="px-5 pb-5 pt-3 border-t border-[#0F172A]/6 space-y-2.5">
                <button
                  type="button"
                  onClick={onEnableNotifications}
                  disabled={(alertsAreOn && pushActive) || browserNotifPermission === 'unsupported'}
                  className={`liquid-press w-full h-11 px-4 inline-flex items-center justify-center gap-2 rounded-full text-sm font-semibold cursor-pointer disabled:cursor-default ${
                    alertsAreOn && pushActive
                      ? 'bg-[#DCFCE7] text-[#15803D]'
                      : 'bg-[#0F766E] hover:bg-[#115E59] text-white'
                  }`}
                >
                  {alertsAreOn && pushActive ? (
                    <BellRing className="w-4 h-4" />
                  ) : (
                    <Bell className="w-4 h-4" />
                  )}
                  <span>
                    {alertsAreOn && pushActive
                      ? 'Alerts Are On'
                      : browserNotifPermission === 'unsupported'
                        ? 'Not Supported on This Device'
                        : 'Turn On Reminders'}
                  </span>
                </button>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleTestChime}
                    className="liquid-press h-10 px-4 inline-flex items-center justify-center gap-1.5 rounded-full bg-white/90 border border-[#CBD5E1] text-[#0F172A] text-xs font-semibold cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4 text-[#0F766E]" />
                    <span>{chimePlayed ? 'Playing...' : 'Test Chime'}</span>
                  </button>
                  {canSpeak() && (
                    <button
                      type="button"
                      onClick={handleTestVoice}
                      className="liquid-press h-10 px-4 inline-flex items-center justify-center gap-1.5 rounded-full bg-white/90 border border-[#CBD5E1] text-[#0F172A] text-xs font-semibold cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4 text-[#0F766E]" />
                      <span>Test Voice</span>
                    </button>
                  )}
                </div>

                {alertsAreOn && (
                  <button
                    type="button"
                    onClick={handleTestPush}
                    disabled={sendingTestPush}
                    className="liquid-press w-full h-10 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#F0FDFA] border border-[#99F6E4] text-[#0F766E] text-xs font-semibold disabled:opacity-60 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{sendingTestPush ? 'Sending...' : 'Send Test Notification'}</span>
                  </button>
                )}

                <p className="text-xs text-[#64748B] leading-relaxed pt-1">
                  Install Pharmamate to your Home Screen for the most reliable background reminders.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Ask About a Medicine (only if connected to pharmacist) */}
        {pharmacistPrescriptions.length > 0 && (
          <section className="glass-surface rounded-3xl overflow-hidden">
            <button
              type="button"
              onClick={() => setMessagesOpen((prev) => !prev)}
              aria-expanded={messagesOpen}
              className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-white/40 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-2xl bg-[#0F766E]/10 text-[#0F766E] flex items-center justify-center shrink-0">
                  <MessageSquare className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <p className="font-display text-sm sm:text-base font-semibold text-[#0F172A]">
                    Ask About a Medicine
                  </p>
                  <p className="text-xs text-[#64748B]">
                    Message your pharmacist directly
                  </p>
                </div>
              </div>
              <ChevronDown
                className={`w-4.5 h-4.5 text-[#64748B] shrink-0 transition-transform duration-300 ${
                  messagesOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            <div className="liquid-collapse" data-open={messagesOpen ? 'true' : 'false'}>
              <div>
                <div className="divide-y divide-[#0F172A]/6 border-t border-[#0F172A]/6">
                  {pharmacistPrescriptions.slice(0, 6).map((rx) => (
                    <div
                      key={rx.rxId}
                      className="px-5 py-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#0F172A] truncate">
                          {rx.medicationName}{' '}
                          <span className="font-normal text-[#64748B]">{rx.dosage}</span>
                        </p>
                        <p className="text-xs text-[#64748B] truncate">{rx.pharmacistName}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenMessages(rx)}
                        className="liquid-press h-9 px-3.5 inline-flex items-center gap-1.5 rounded-full bg-[#F0FDFA] text-[#0F766E] text-xs font-semibold shrink-0 cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Chat</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* 3. Account & App */}
        <section className="glass-surface rounded-3xl overflow-hidden">
          <button
            type="button"
            onClick={() => setAccountOpen((prev) => !prev)}
            aria-expanded={accountOpen}
            className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-white/40 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-2xl bg-[#0F172A]/6 text-[#334155] flex items-center justify-center shrink-0">
                <UserRound className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <p className="font-display text-sm sm:text-base font-semibold text-[#0F172A] truncate">
                  {profile.displayName}
                </p>
                <p className="text-xs text-[#64748B] truncate">
                  {profile.phoneNumber || 'Profile, install app & sign out'}
                </p>
              </div>
            </div>
            <ChevronDown
              className={`w-4.5 h-4.5 text-[#64748B] shrink-0 transition-transform duration-300 ${
                accountOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          <div className="liquid-collapse" data-open={accountOpen ? 'true' : 'false'}>
            <div>
              <div className="px-5 pb-5 pt-3 border-t border-[#0F172A]/6 space-y-2.5">
                <PWAInstallButton variant="card" />
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onOpenProfile}
                    className="liquid-press flex-1 h-11 rounded-full bg-white/90 border border-[#CBD5E1] text-[#0F172A] text-sm font-semibold cursor-pointer"
                  >
                    Edit Profile
                  </button>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="liquid-press flex-1 h-11 inline-flex items-center justify-center gap-1.5 rounded-full bg-white/90 border border-red-200 text-[#B91C1C] text-sm font-semibold hover:bg-red-50 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
