import { ArrowRight, HeartHandshake, LogOut, Stethoscope } from 'lucide-react';
import { type WorkspaceMode } from '../types/medication';
import { KenteCardFrame } from './KenteRibbon';

interface WorkspaceSelectorProps {
  displayName: string;
  onSelect: (mode: WorkspaceMode) => void;
  onSignOut: () => void;
  saving?: boolean;
  error?: string | null;
}

export function WorkspaceSelector({
  displayName,
  onSelect,
  onSignOut,
  saving = false,
  error = null,
}: WorkspaceSelectorProps) {
  return (
    <div className="min-h-dvh bg-[#EEF7F6] text-[#0F172A] flex flex-col items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      {/* Calm ambient health & safety washes */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 -left-24 w-[420px] h-[420px] rounded-full blur-3xl opacity-60"
        style={{ background: 'radial-gradient(circle, rgba(20,184,166,0.28) 0%, transparent 70%)' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 -right-24 w-[460px] h-[460px] rounded-full blur-3xl opacity-60"
        style={{ background: 'radial-gradient(circle, rgba(16,185,129,0.26) 0%, transparent 70%)' }}
      />

      <div className="relative z-10 w-full max-w-4xl">
        <div className="flex items-center justify-between gap-3 mb-6 sm:mb-8">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <img
              src={`${import.meta.env.BASE_URL}icon.svg`}
              alt="Pharmamate"
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl shrink-0"
            />
            <div className="min-w-0">
              <p className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#0F172A] truncate">
                Pharmamate
              </p>
              <p className="text-xs text-[#475569] truncate">Signed in as {displayName}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onSignOut}
            disabled={saving}
            className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm font-medium text-[#475569] hover:text-[#B91C1C] bg-white border border-[#E2E8F0] rounded-xl transition-colors disabled:opacity-50 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign out</span>
          </button>
        </div>

        <div className="text-center mb-6 sm:mb-10">
          <h1
            className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-[#0F172A]"
            style={{ textWrap: 'balance' }}
          >
            Choose your account type
          </h1>
          <p className="text-base text-[#475569] mt-2 max-w-xl mx-auto">
            Each Pharmamate account is dedicated to one role — either a Patient or a Pharmacist.
            Select how you will use this account.
          </p>
        </div>

        {error && (
          <p
            role="alert"
            className="mb-6 text-center text-sm font-medium text-[#B91C1C] bg-red-50 border border-red-200 rounded-xl px-4 py-3"
          >
            {error}
          </p>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 items-stretch">
          {/* Patient Account Card framed gently with KenteCardFrame */}
          <KenteCardFrame>
            <button
              type="button"
              disabled={saving}
              onClick={() => onSelect('patient')}
              className="w-full h-full text-left bg-white/95 hover:bg-white p-6 sm:p-8 flex flex-col justify-between transition-colors disabled:opacity-60 cursor-pointer group"
            >
              <div>
                <div className="w-14 h-14 rounded-2xl bg-[#DCFCE7] text-[#15803D] flex items-center justify-center mb-5">
                  <HeartHandshake className="w-7 h-7" />
                </div>
                <h2 className="font-display text-2xl font-bold text-[#0F172A]">
                  I am a Patient
                </h2>
                <p className="text-base text-[#475569] mt-2 leading-relaxed">
                  Easy to read with large buttons. See your next medicine, hear reminders read
                  aloud, and call your pharmacist in one tap.
                </p>
                <p className="text-sm text-[#15803D] font-medium mt-4">
                  Simple schedule · Gentle alerts · One-tap calling
                </p>
              </div>

              <div className="mt-8 h-12 px-5 inline-flex items-center justify-between rounded-xl bg-[#15803D] group-hover:bg-[#166534] text-white text-base font-semibold transition-colors">
                <span>{saving ? 'Setting up...' : 'Continue as Patient'}</span>
                <ArrowRight className="w-5 h-5" />
              </div>
            </button>
          </KenteCardFrame>

          {/* Pharmacist Account Card */}
          <button
            type="button"
            disabled={saving}
            onClick={() => onSelect('pharmacist')}
            className="w-full h-full text-left bg-white hover:bg-[#FCFDFE] border-2 border-[#CBD5E1] hover:border-[#0F766E] rounded-[30px] p-6 sm:p-9 flex flex-col justify-between shadow-[0_20px_50px_-20px_rgba(15,23,42,0.14)] transition-all disabled:opacity-60 cursor-pointer group"
          >
            <div>
              <div className="w-14 h-14 rounded-2xl bg-[#F0FDFA] text-[#0F766E] flex items-center justify-center mb-5">
                <Stethoscope className="w-7 h-7" />
              </div>
              <h2 className="font-display text-2xl font-bold text-[#0F172A]">
                I am a Pharmacist
              </h2>
              <p className="text-base text-[#475569] mt-2 leading-relaxed">
                Issue digital prescriptions, track patient adherence rates, respond to missed-dose
                alerts, approve refills, and call patients directly.
              </p>
              <p className="text-sm text-[#0F766E] font-medium mt-4">
                Prescribe · Monitor adherence · Refill queue
              </p>
            </div>

            <div className="mt-8 h-12 px-5 inline-flex items-center justify-between rounded-xl bg-[#0F766E] group-hover:bg-[#115E59] text-white text-base font-semibold transition-colors">
              <span>{saving ? 'Setting up...' : 'Continue as Pharmacist'}</span>
              <ArrowRight className="w-5 h-5" />
            </div>
          </button>
        </div>

        <p className="text-center text-xs text-[#64748B] mt-6">
          Your account stays dedicated to this role · Made in Ghana
        </p>
      </div>
    </div>
  );
}
