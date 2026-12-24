import { HeartHandshake, ShieldCheck } from 'lucide-react';
import { KenteCardFrame } from './KenteRibbon';
import { ResilientImage } from './ResilientImage';
import { PWAInstallButton } from './PWAInstallButton';
import pharmacyCounterImage from '../assets/images/pharmacy_kente_patient_1797854106151.jpg';

interface LandingPageProps {
  onGoogleSignIn: () => Promise<void>;
  signingIn: boolean;
  authError: string | null;
  authNotice: string | null;
}

const PHARMACY_COUNTER_IMAGE = pharmacyCounterImage;

function GoogleIcon() {
  return (
    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export function LandingPage({
  onGoogleSignIn,
  signingIn,
  authError,
  authNotice,
}: LandingPageProps) {
  return (
    <div className="relative min-h-dvh w-full overflow-x-hidden bg-[#0B3B38] flex flex-col lg:flex-row">
      {/* Desktop full-bleed ambient backdrop behind right glass panel */}
      <div className="absolute inset-0 hidden lg:block">
        <ResilientImage
          src={PHARMACY_COUNTER_IMAGE}
          alt=""
          className="w-full h-full object-cover object-center blur-md scale-105"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(125deg, rgba(11, 59, 56, 0.34) 0%, rgba(15, 118, 110, 0.24) 48%, rgba(6, 78, 59, 0.48) 100%)',
          }}
        />
      </div>

      {/* Mobile Unobstructed Hero Photo */}
      <div className="relative w-full aspect-[16/10] max-h-[320px] shrink-0 overflow-hidden lg:hidden">
        <ResilientImage
          src={PHARMACY_COUNTER_IMAGE}
          alt="Pharmacist handing a prescription bag across a bright modern pharmacy counter to a smiling African patient dressed in woven Kente cloth"
          fallbackTitle="Pharmamate Clinical Care"
          className="w-full h-full object-cover object-[50%_20%]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(11, 59, 56, 0.28) 0%, rgba(11, 59, 56, 0) 38%, rgba(11, 59, 56, 0.65) 100%)',
          }}
        />
        <div className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#0B2F2D]/55 backdrop-blur-md border border-white/25 text-white">
          <HeartHandshake className="w-3.5 h-3.5 text-[#A7F3D0]" strokeWidth={2} />
          <span className="font-display text-xs font-semibold tracking-tight">Pharmamate</span>
        </div>
      </div>

      {/* Desktop Pharmacy Counter Showcase Side */}
      <div className="relative z-10 flex-1 hidden lg:flex flex-col justify-between p-10 xl:p-14 overflow-hidden">
        <div className="absolute inset-0">
          <ResilientImage
            src={PHARMACY_COUNTER_IMAGE}
            alt="Pharmacist handing a prescription bag across a bright modern pharmacy counter to a smiling African patient dressed in woven Kente cloth"
            fallbackTitle="Pharmamate Clinical Care"
            className="w-full h-full object-cover object-center"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(11, 59, 56, 0.22) 0%, rgba(15, 118, 110, 0.04) 45%, rgba(6, 46, 43, 0.48) 100%)',
            }}
          />
        </div>

        <div className="relative z-10 inline-flex items-center gap-2.5 self-start px-3.5 py-2 rounded-xl bg-white/18 backdrop-blur-md border border-white/30 text-white">
          <HeartHandshake className="w-4.5 h-4.5 text-[#A7F3D0]" strokeWidth={2} />
          <span className="font-display text-sm font-semibold tracking-tight">Pharmamate</span>
        </div>

        <div className="relative z-10 max-w-lg rounded-2xl bg-[#0B2F2D]/48 backdrop-blur-md border border-white/20 p-6 text-white">
          <p
            className="font-display text-2xl xl:text-3xl font-semibold leading-snug tracking-tight"
            style={{ textWrap: 'balance' }}
          >
            Trusted guidance from the pharmacy counter straight to your daily routine.
          </p>
          <p className="mt-2.5 text-sm text-white/85 leading-relaxed">
            Connected prescriptions, automatic schedules, timely dose reminders, and direct care
            messaging between pharmacists and patients.
          </p>
        </div>
      </div>

      {/* Right Glassmorphic One-Tap Google Sign-In Panel */}
      <div className="relative z-10 flex-1 lg:flex-none w-full lg:w-[460px] xl:w-[500px] lg:min-h-dvh flex flex-col items-center justify-start lg:justify-center px-4 pb-8 -mt-5 sm:-mt-6 lg:mt-0 sm:p-10 lg:p-12 lg:bg-[#E8F4F2]/40 lg:backdrop-blur-md lg:border-l lg:border-white/35">
        <main className="w-full max-w-[368px] sm:max-w-[404px]">
          <KenteCardFrame>
            <div className="bg-white/95 lg:bg-white/92 backdrop-blur-2xl p-6 sm:p-8 lg:p-10">
              {/* Brand Emblem */}
              <div className="flex flex-col items-center text-center">
                <img
                  src={`${import.meta.env.BASE_URL}icon.svg`}
                  alt="Pharmamate logo"
                  className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl shadow-[0_10px_24px_-8px_rgba(15,118,110,0.45)] mb-4"
                />
                <h1 className="font-display text-2xl sm:text-[30px] font-bold leading-tight tracking-tight text-[#0F172A]">
                  Pharmamate
                </h1>
                <p className="mt-2 text-sm text-[#475569] leading-relaxed max-w-[28ch]">
                  Your prescriptions, daily reminders, and pharmacist care in one simple place.
                </p>
              </div>

              {/* One-Tap Google Sign-In */}
              <div className="mt-7 space-y-3">
                <button
                  type="button"
                  onClick={() => void onGoogleSignIn()}
                  disabled={signingIn}
                  className="w-full h-13 px-5 inline-flex items-center justify-center gap-3 rounded-2xl bg-white hover:bg-[#F8FAFC] border border-[#CBD5E1] text-[15px] font-semibold text-[#0F172A] shadow-[0_8px_24px_-12px_rgba(15,23,42,0.28)] transition-all duration-200 disabled:opacity-60 cursor-pointer liquid-press focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E]"
                >
                  <GoogleIcon />
                  <span>{signingIn ? 'Opening Google...' : 'Continue with Google'}</span>
                </button>

                <p className="flex items-center justify-center gap-1.5 text-xs text-[#64748B]">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
                  <span>No passwords to remember · One tap to sign in</span>
                </p>

                {authNotice && (
                  <p
                    className="text-xs text-[#0F766E] bg-[#F0FDFA] border border-[#99F6E4] rounded-xl px-3.5 py-2.5 text-center leading-relaxed"
                    role="status"
                  >
                    {authNotice}
                  </p>
                )}

                {authError && (
                  <p
                    className="text-xs text-[#B91C1C] bg-red-50/90 border border-red-200/80 rounded-xl px-3.5 py-2.5 text-center leading-relaxed"
                    role="alert"
                  >
                    {authError}
                  </p>
                )}
              </div>

              {/* Quiet Unboxed Summary */}
              <div className="mt-7 pt-5 border-t border-[#0F766E]/12 text-center space-y-1">
                <p className="text-xs font-medium text-[#0F766E]">Patients &amp; Pharmacists</p>
                <p className="text-xs text-[#64748B]">
                  Missed-dose alerts · Live schedules · Private Care Code
                </p>
              </div>
            </div>
          </KenteCardFrame>

          <div className="mt-4 flex flex-col items-center gap-2.5">
            <PWAInstallButton variant="subtle" />
            <p className="text-center text-xs text-white/90 drop-shadow-xs">
              Account required to protect your prescription records · Made in Ghana
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}
