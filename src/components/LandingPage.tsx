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
    <div className="relative min-h-screen w-full overflow-hidden bg-[#0B3B38] flex flex-col lg:flex-row">
      {/* Ambient full-bleed backdrop for mobile & seamless glass depth behind right panel */}
      <div className="absolute inset-0">
        <ResilientImage
          src={PHARMACY_COUNTER_IMAGE}
          alt=""
          className="w-full h-full object-cover object-center lg:blur-md lg:scale-105"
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

      {/* Right Glassmorphic Sign-In Panel (Full Centered on Mobile) */}
      <div className="relative z-10 w-full lg:w-[460px] xl:w-[500px] min-h-dvh flex items-center justify-center p-4 sm:p-10 lg:p-12 lg:bg-[#E8F4F2]/40 lg:backdrop-blur-md lg:border-l lg:border-white/35">
        <main className="w-full max-w-[402px]">
          <KenteCardFrame>
            <div className="bg-white/90 backdrop-blur-2xl p-5 sm:p-9">
              {/* Brand Emblem */}
              <div className="flex flex-col items-center text-center">
                <img
                  src={`${import.meta.env.BASE_URL}icon.svg`}
                  alt="Pharmamate logo"
                  className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl shadow-[0_12px_28px_-8px_rgba(15,118,110,0.48)] mb-3.5 sm:mb-4"
                />

                <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-[#0F172A]">
                  Pharmamate
                </h1>
                <p className="mt-1.5 text-sm text-[#475569] leading-relaxed max-w-[30ch]">
                  {mode === 'signin'
                    ? 'Sign in to access your prescriptions, daily reminders, and pharmacist support.'
                    : 'Create your account to manage prescriptions and stay connected with your pharmacy.'}
                </p>
              </div>

              {/* Mode Switch */}
              <div className="mt-5 grid grid-cols-2 p-1 rounded-xl bg-[#F1F5F9] border border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => handleModeSwitch('signin')}
                  className={`h-9 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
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
                  className={`h-9 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                    mode === 'signup'
                      ? 'bg-white text-[#0F766E] shadow-xs'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  Create account
                </button>
              </div>

              {/* Email & Password Form */}
              <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
                {mode === 'signup' && (
                  <div className="space-y-1">
                    <label htmlFor="pm-full-name" className="block text-xs font-semibold text-[#334155]">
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
                      className="w-full h-11 px-3.5 rounded-xl bg-white border border-[#CBD5E1] text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/15"
                    />
                  </div>
                )}

                <div className="space-y-1">
                  <label htmlFor="pm-email" className="block text-xs font-semibold text-[#334155]">
                    Email address
                  </label>
                  <input
                    id="pm-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full h-11 px-3.5 rounded-xl bg-white border border-[#CBD5E1] text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/15"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="pm-password" className="block text-xs font-semibold text-[#334155]">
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
                      className="w-full h-11 pl-3.5 pr-10 rounded-xl bg-white border border-[#CBD5E1] text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/15"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={signingIn}
                  className="group w-full h-12 px-5 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-sm font-semibold text-white shadow-[0_8px_20px_-8px_rgba(15,118,110,0.55)] transition-all duration-200 disabled:opacity-60 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E]"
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
                    className="text-xs text-[#0F766E] bg-[#F0FDFA] border border-[#99F6E4] rounded-lg px-3.5 py-2.5 text-center"
                    role="status"
                  >
                    {authNotice}
                  </p>
                )}

                {authError && (
                  <p
                    className="text-xs text-[#B91C1C] bg-red-50/90 border border-red-200/80 rounded-lg px-3.5 py-2.5 text-center"
                    role="alert"
                  >
                    {authError}
                  </p>
                )}
              </form>

              {/* Quiet Unboxed Clinical Summary */}
              <div className="mt-5 pt-4 border-t border-[#0F766E]/12 text-center space-y-1">
                <p className="text-xs font-medium text-[#0F766E]">
                  Patients &amp; Pharmacists
                </p>
                <p className="text-xs text-[#64748B]">
                  Missed-dose alerts · Live schedules · Private Care Code
                </p>
              </div>
            </div>
          </KenteCardFrame>

          <div className="mt-4 flex flex-col items-center gap-3">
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
