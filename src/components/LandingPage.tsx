import { type FormEvent, useState } from 'react';
import { ArrowRight, Eye, EyeOff, HeartHandshake } from 'lucide-react';
import { KenteCardFrame } from './KenteRibbon';
import { ResilientImage } from './ResilientImage';
import { PWAInstallButton } from './PWAInstallButton';
import pharmacyCounterImage from '../assets/images/pharmacy_kente_patient_1797854106151.jpg';

interface LandingPageProps {
  onSignIn: (email: string, password: string) => Promise<void>;
  onSignUp: (fullName: string, email: string, password: string) => Promise<void>;
  signingIn: boolean;
  authError: string | null;
  authNotice: string | null;
  onClearMessages: () => void;
}

const PHARMACY_COUNTER_IMAGE = pharmacyCounterImage;

export function LandingPage({
  onSignIn,
  onSignUp,
  signingIn,
  authError,
  authNotice,
  onClearMessages,
}: LandingPageProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const handleModeSwitch = (next: 'signin' | 'signup') => {
    setMode(next);
    onClearMessages();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (signingIn) return;
    if (mode === 'signup') {
      await onSignUp(fullName, email, password);
    } else {
      await onSignIn(email, password);
    }
  };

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

      {/* Mobile Unobstructed Hero Photo (shows both pharmacist and woman in Kente cloth) */}
      <div className="relative w-full aspect-[16/10] max-h-[300px] shrink-0 overflow-hidden lg:hidden">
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

      {/* Unobstructed Pharmacy Counter Showcase Side (Desktop) */}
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

      {/* Right Glassmorphic Sign-In Panel (Compact Below Hero on Mobile) */}
      <div className="relative z-10 flex-1 lg:flex-none w-full lg:w-[460px] xl:w-[500px] lg:min-h-dvh flex flex-col items-center justify-start lg:justify-center px-4 pb-6 -mt-4 sm:-mt-6 lg:mt-0 sm:p-10 lg:p-12 lg:bg-[#E8F4F2]/40 lg:backdrop-blur-md lg:border-l lg:border-white/35">
        <main className="w-full max-w-[360px] sm:max-w-[402px]">
          <KenteCardFrame>
            <div className="bg-white/95 lg:bg-white/90 backdrop-blur-2xl p-4 sm:p-8 lg:p-9">
              {/* Brand Emblem — compact horizontal row on mobile, stacked on sm+ */}
              <div className="flex flex-row sm:flex-col items-center justify-center sm:text-center gap-2.5 sm:gap-0">
                <img
                  src={`${import.meta.env.BASE_URL}icon.svg`}
                  alt="Pharmamate logo"
                  className="w-9 h-9 sm:w-16 sm:h-16 rounded-xl sm:rounded-2xl shadow-[0_8px_20px_-6px_rgba(15,118,110,0.45)] sm:mb-4 shrink-0"
                />

                <div className="text-left sm:text-center">
                  <h1 className="font-display text-lg sm:text-[28px] font-bold leading-tight tracking-tight text-[#0F172A]">
                    Pharmamate
                  </h1>
                  <p className="mt-0.5 sm:mt-1.5 text-[11px] sm:text-sm text-[#475569] leading-snug sm:leading-relaxed max-w-[30ch]">
                    {mode === 'signin'
                      ? 'Your prescriptions, reminders & pharmacist care.'
                      : 'Create your account to connect with your pharmacy.'}
                  </p>
                </div>
              </div>

              {/* Mode Switch */}
              <div className="mt-3 sm:mt-5 grid grid-cols-2 p-0.5 sm:p-1 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => handleModeSwitch('signin')}
                  className={`h-8 sm:h-9 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                    mode === 'signin'
                      ? 'bg-white text-[#0F766E] shadow-xs'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={() => handleModeSwitch('signup')}
                  className={`h-8 sm:h-9 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                    mode === 'signup'
                      ? 'bg-white text-[#0F766E] shadow-xs'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  Create account
                </button>
              </div>

              {/* Email & Password Form */}
              <form onSubmit={handleSubmit} className="mt-3 sm:mt-4 space-y-2.5 sm:space-y-3.5">
                {mode === 'signup' && (
                  <div className="space-y-1">
                    <label htmlFor="pm-full-name" className="block text-[11px] sm:text-xs font-semibold text-[#334155]">
                      Full name
                    </label>
                    <input
                      id="pm-full-name"
                      type="text"
                      autoComplete="name"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g., Ama Mensah"
                      className="w-full h-11 px-3 sm:px-3.5 rounded-xl bg-white border border-[#CBD5E1] text-base sm:text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/15"
                    />
                  </div>
                )}

                <div className="space-y-1">
                  <label htmlFor="pm-email" className="block text-[11px] sm:text-xs font-semibold text-[#334155]">
                    Email address
                  </label>
                  <input
                    id="pm-email"
                    type="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full h-11 px-3 sm:px-3.5 rounded-xl bg-white border border-[#CBD5E1] text-base sm:text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/15"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="pm-password" className="block text-[11px] sm:text-xs font-semibold text-[#334155]">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="pm-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      required
                      minLength={mode === 'signup' ? 6 : undefined}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === 'signup' ? 'At least 6 characters' : 'Enter your password'}
                      className="w-full h-11 pl-3 sm:pl-3.5 pr-11 rounded-xl bg-white border border-[#CBD5E1] text-base sm:text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/15"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 inline-flex items-center justify-center rounded-lg text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={signingIn}
                  className="group w-full h-10 sm:h-12 px-5 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-sm font-semibold text-white shadow-[0_8px_20px_-8px_rgba(15,118,110,0.55)] transition-all duration-200 disabled:opacity-60 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E]"
                >
                  <span>
                    {signingIn
                      ? mode === 'signup'
                        ? 'Creating account...'
                        : 'Signing in...'
                      : mode === 'signup'
                        ? 'Create Account'
                        : 'Sign In'}
                  </span>
                  {!signingIn && (
                    <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                  )}
                </button>

                {authNotice && (
                  <p
                    className="text-xs text-[#0F766E] bg-[#F0FDFA] border border-[#99F6E4] rounded-lg px-3 py-2 text-center"
                    role="status"
                  >
                    {authNotice}
                  </p>
                )}

                {authError && (
                  <p
                    className="text-xs text-[#B91C1C] bg-red-50/90 border border-red-200/80 rounded-lg px-3 py-2 text-center"
                    role="alert"
                  >
                    {authError}
                  </p>
                )}
              </form>

              {/* Quiet Unboxed Clinical Summary */}
              <div className="mt-3 sm:mt-5 pt-2.5 sm:pt-4 border-t border-[#0F766E]/12 text-center space-y-0.5 sm:space-y-1">
                <p className="text-[11px] sm:text-xs font-medium text-[#0F766E]">
                  Patients &amp; Pharmacists
                </p>
                <p className="text-[11px] sm:text-xs text-[#64748B]">
                  Missed-dose alerts · Live schedules · Private Care Code
                </p>
              </div>
            </div>
          </KenteCardFrame>

          <div className="mt-3 sm:mt-4 flex flex-col items-center gap-2 sm:gap-3">
            <PWAInstallButton variant="subtle" />
            <p className="text-center text-[11px] sm:text-xs text-white/90 drop-shadow-xs">
              Account required to protect your prescription records · Made in Ghana
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}
