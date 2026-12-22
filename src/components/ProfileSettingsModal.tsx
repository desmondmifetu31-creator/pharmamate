import { type FormEvent, useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { updateUserProfile } from '../lib/dataService';
import { FIELD_LIMITS, type UserProfile } from '../types/medication';

interface ProfileSettingsModalProps {
  open: boolean;
  profile: UserProfile;
  onUpdated: (updates: Partial<UserProfile>) => void;
  onClose: () => void;
}

export function ProfileSettingsModal({
  open,
  profile,
  onUpdated,
  onClose,
}: ProfileSettingsModalProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [phoneNumber, setPhoneNumber] = useState(profile.phoneNumber ?? '');
  const [pharmacyName, setPharmacyName] = useState(profile.pharmacyName);
  const [licenseNumber, setLicenseNumber] = useState(profile.licenseNumber);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(profile.careCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      setError('Display name is required.');
      return;
    }
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      await updateUserProfile(profile.uid, profile.careCode, {
        displayName: displayName.trim(),
        phoneNumber: phoneNumber.trim(),
        pharmacyName: pharmacyName.trim(),
        licenseNumber: licenseNumber.trim(),
      });
      onUpdated({
        displayName: displayName.trim(),
        phoneNumber: phoneNumber.trim(),
        pharmacyName: pharmacyName.trim(),
        licenseNumber: licenseNumber.trim(),
      });
      setSavedMsg('Profile saved.');
    } catch {
      setError('Could not update profile. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        className="absolute inset-0 bg-[#0F172A]/40"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative w-full max-w-lg max-h-[92dvh] overflow-y-auto bg-white border border-[#E2E8F0] rounded-t-3xl sm:rounded-2xl">
        <div className="sticky top-0 z-10 bg-white px-5 sm:px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-[#0F172A]">
            Profile &amp; Phone Number
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile settings"
            className="w-10 h-10 flex items-center justify-center text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-6 space-y-5">
          <div className="flex items-center justify-between text-xs px-4 py-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
            <span className="text-[#64748B]">Account role</span>
            <span
              className={`font-semibold ${
                profile.preferredWorkspace === 'pharmacist'
                  ? 'text-[#0F766E]'
                  : 'text-[#15803D]'
              }`}
            >
              {profile.preferredWorkspace === 'pharmacist' ? 'Pharmacist' : 'Patient'}
            </span>
          </div>

          {profile.preferredWorkspace === 'patient' && (
            <div className="p-4 rounded-xl bg-[#F7F9FA] border border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#475569]">Your Patient Care Code</p>
                <p className="font-mono text-xl font-medium text-[#0F172A] mt-0.5 tabular-nums">
                  {profile.careCode}
                </p>
                <p className="text-xs text-[#64748B] mt-1">
                  Share this code with your pharmacist to receive digital prescriptions privately.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-[#0F172A] bg-white border border-[#CBD5E1] hover:bg-[#F1F5F9] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4 text-[#16A34A]" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="profile-name" className="block text-sm font-medium text-[#334155] mb-1.5">
                Full name
              </label>
              <input
                id="profile-name"
                type="text"
                required
                maxLength={FIELD_LIMITS.displayNameMax}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-base text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="profile-phone" className="block text-sm font-medium text-[#334155] mb-1.5">
                Phone number (for calls)
              </label>
              <input
                id="profile-phone"
                type="tel"
                maxLength={FIELD_LIMITS.phoneMax}
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="+233 24 555 0192"
                className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-base font-mono text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="profile-email" className="block text-sm font-medium text-[#334155] mb-1.5">
              Account email
            </label>
            <input
              id="profile-email"
              type="email"
              disabled
              value={profile.email}
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-[#64748B]"
            />
          </div>

          {profile.preferredWorkspace === 'pharmacist' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="profile-pharmacy"
                  className="block text-xs font-medium text-[#334155] mb-1.5"
                >
                  Pharmacy name
                </label>
                <input
                  id="profile-pharmacy"
                  type="text"
                  maxLength={FIELD_LIMITS.pharmacyNameMax}
                  value={pharmacyName}
                  onChange={(e) => setPharmacyName(e.target.value)}
                  placeholder="Harborview Pharmacy"
                  className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-base sm:text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="profile-license"
                  className="block text-xs font-medium text-[#334155] mb-1.5"
                >
                  Pharmacist license
                </label>
                <input
                  id="profile-license"
                  type="text"
                  maxLength={FIELD_LIMITS.licenseNumberMax}
                  value={licenseNumber}
                  onChange={(e) => setLicenseNumber(e.target.value)}
                  placeholder="RPh-482910"
                  className="w-full rounded-xl border border-[#CBD5E1] px-3.5 py-2.5 text-base sm:text-sm font-mono text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:outline-none"
                />
              </div>
            </div>
          )}

          {error && (
            <p className="text-sm text-[#B91C1C]" role="alert">
              {error}
            </p>
          )}
          {savedMsg && <p className="text-sm text-[#15803D]">{savedMsg}</p>}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-sm font-medium text-[#475569] hover:text-[#0F172A] rounded-xl transition-colors cursor-pointer"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 rounded-xl transition-colors cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
