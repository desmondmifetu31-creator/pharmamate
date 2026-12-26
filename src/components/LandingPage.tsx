import {
  AlertTriangle,
  ArrowDown,
  BellRing,
  CheckCircle2,
  HeartHandshake,
  Languages,
  Lock,
  MapPin,
  MessageSquareHeart,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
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

const FEATURES = [
  {
    icon: BellRing,
    title: 'Smart Dose Reminders',
    description:
      'Automatic daily schedules, missed-dose alerts, and simple adherence tracking so you never forget a medicine.',
    accent: 'bg-[#DCFCE7] text-[#15803D]',
  },
  {
    icon: Languages,
    title: 'Leticia AI in English & Twi',
    description:
      'Talk naturally with Leticia in live English or Twi (Akan) for first-aid steps, side-effect checks, and clear medicine guidance.',
    accent: 'bg-[#F0FDFA] text-[#0F766E]',
  },
  {
    icon: MessageSquareHeart,
    title: 'Connected Pharmacist Care',
    description:
      'Share a private Care Code with your pharmacist to receive digital prescriptions, request refills, and message directly.',
    accent: 'bg-[#E0F2FE] text-[#0369A1]',
  },
  {
    icon: MapPin,
    title: 'Nearby Pharmacies & Hospitals',
    description:
      'Find real pharmacies and hospitals near you with addresses, opening status, and directions on an interactive map.',
    accent: 'bg-[#FEF3C7] text-[#B45309]',
  },
];

const STEPS = [
  {
    step: '1',
    title: 'Sign in in one tap',
    description:
      'Use your Google account to create your private health workspace — no passwords to remember or forms to fill.',
  },
  {
    step: '2',
    title: 'Add medicines or share your Care Code',
    description:
      'Enter your own daily medicines, or give your pharmacist your private Care Code so they can send prescriptions straight to you.',
  },
  {
    step: '3',
    title: 'Stay on track every day',
    description:
      'Get timely reminders, log doses with one tap, track your history, and ask Leticia questions anytime in English or Twi.',
  },
];

const TRUST_POINTS = [
  {
    icon: Lock,
    title: 'Private prescription records',
    text: 'Your medicines and health notes are protected by strict access rules — only you and the pharmacist you link can view them.',
  },
  {
    icon: UserCheck,
    title: 'No email or phone exposed',
    text: 'Your private Care Code connects you to a pharmacist without posting your personal email or phone number anywhere.',
  },
  {
    icon: ShieldCheck,
    title: 'Free & built for Ghana',
    text: 'Created by Xenox in Ghana with zero ads, zero data selling, and free one-tap sign-in secured by Google & Firebase.',
  },
];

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
  const scrollToInfo = () => {
    document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="w-full overflow-x-hidden bg-[#F8FAFC] text-[#0F172A]">
      {/* Above-the-Fold Hero & One-Tap Sign-In */}
      <section className="relative min-h-dvh w-full bg-[#0B3B38] flex flex-col lg:flex-row">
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
                  'linear-gradient(180deg, rgba(11, 59, 56, 0.24) 0%, rgba(15, 118, 110, 0.06) 45%, rgba(6, 46, 43, 0.62) 100%)',
              }}
            />
          </div>

          <div className="relative z-10 inline-flex items-center gap-2.5 self-start px-3.5 py-2 rounded-xl bg-white/18 backdrop-blur-md border border-white/30 text-white">
            <HeartHandshake className="w-4.5 h-4.5 text-[#A7F3D0]" strokeWidth={2} />
            <span className="font-display text-sm font-semibold tracking-tight">Pharmamate</span>
            <span className="text-white/60 text-xs">·</span>
            <span className="text-xs text-[#A7F3D0] font-medium">by Xenox</span>
          </div>

          <div className="relative z-10 max-w-xl rounded-2xl bg-[#0B2F2D]/58 backdrop-blur-md border border-white/20 p-7 text-white">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#A7F3D0] mb-2.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Free Medication &amp; Care Platform · Made in Ghana</span>
            </p>
            <p
              className="font-display text-2xl xl:text-3xl font-semibold leading-snug tracking-tight"
              style={{ textWrap: 'balance' }}
            >
              Trusted guidance from the pharmacy counter straight to your daily routine.
            </p>
            <p className="mt-3 text-sm text-white/90 leading-relaxed">
              Pharmamate helps patients remember every dose, ask our AI health companion{' '}
              <strong>Leticia</strong> questions in <strong>English or Twi</strong>, find open
              pharmacies nearby, and stay connected to their pharmacist privately.
            </p>
          </div>
        </div>

        {/* Right Glassmorphic One-Tap Google Sign-In Panel */}
        <div className="relative z-10 flex-1 lg:flex-none w-full lg:w-[460px] xl:w-[500px] lg:min-h-dvh flex flex-col items-center justify-start lg:justify-center px-4 pb-8 -mt-5 sm:-mt-6 lg:mt-0 sm:p-10 lg:p-12 lg:bg-[#E8F4F2]/40 lg:backdrop-blur-md lg:border-l lg:border-white/35">
          <main className="w-full max-w-[380px] sm:max-w-[408px]">
            <KenteCardFrame>
              <div className="bg-white/95 lg:bg-white/92 backdrop-blur-2xl p-6 sm:p-8 lg:p-9">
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
                  <p className="mt-2 text-sm text-[#475569] leading-relaxed max-w-[30ch]">
                    Digital medication reminders, pharmacist care, and <strong>English &amp; Twi</strong>{' '}
                    voice health guidance in one private app.
                  </p>
                </div>

                {/* Quick Trust Highlights */}
                <div className="mt-5 flex flex-wrap items-center justify-center gap-1.5 text-[11px] font-semibold">
                  <span className="px-2.5 py-1 rounded-full bg-[#DCFCE7] text-[#15803D]">
                    Free to use
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-[#F0FDFA] text-[#0F766E]">
                    Private &amp; secure
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-[#E0F2FE] text-[#0369A1]">
                    English &amp; Twi AI
                  </span>
                </div>

                {/* One-Tap Google Sign-In */}
                <div className="mt-6 space-y-3">
                  <button
                    type="button"
                    onClick={() => void onGoogleSignIn()}
                    disabled={signingIn}
                    className="w-full h-13 px-5 inline-flex items-center justify-center gap-3 rounded-2xl bg-white hover:bg-[#F8FAFC] border border-[#CBD5E1] text-[15px] font-semibold text-[#0F172A] shadow-[0_8px_24px_-12px_rgba(15,23,42,0.28)] transition-all duration-200 disabled:opacity-60 cursor-pointer liquid-press focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E]"
                  >
                    <GoogleIcon />
                    <span>{signingIn ? 'Opening Google...' : 'Continue with Google'}</span>
                  </button>

                  <p className="flex items-center justify-center gap-1.5 text-xs text-[#64748B] text-center">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
                    <span>Only used to keep your prescriptions private · No spam</span>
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

                {/* Learn More Scroll Link for Hesitant First-Time Visitors */}
                <div className="mt-6 pt-5 border-t border-[#0F766E]/12 text-center space-y-2.5">
                  <button
                    type="button"
                    onClick={scrollToInfo}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] hover:text-[#115E59] cursor-pointer transition-colors"
                  >
                    <span>New here? See how Pharmamate works</span>
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <p className="text-[11px] text-[#64748B]">
                    For both Patients &amp; Pharmacists · Built in Ghana
                  </p>
                </div>
              </div>
            </KenteCardFrame>

            <div className="mt-4 flex flex-col items-center gap-2">
              <PWAInstallButton variant="subtle" />
              <p className="text-center text-xs text-white/90 drop-shadow-xs">
                Scroll down to learn how we protect your health data
              </p>
            </div>
          </main>
        </div>
      </section>

      {/* What Pharmamate Is — Core Features */}
      <section id="how-it-works" className="max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-20">
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">
            What is Pharmamate?
          </p>
          <h2 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-[#0F172A]">
            Everything you need to manage medicines safely — in one place
          </h2>
          <p className="text-sm sm:text-base text-[#475569] leading-relaxed">
            Whether you take daily medication yourself, care for a parent, or dispense prescriptions
            at a pharmacy, Pharmamate keeps every schedule clear and connected.
          </p>
        </div>

        <div className="mt-10 sm:mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <div
                key={feature.title}
                className="bg-white border border-[#E2E8F0] rounded-2xl p-6 shadow-xs hover:shadow-md transition-shadow"
              >
                <div
                  className={`w-11 h-11 rounded-xl flex items-center justify-center mb-4 ${feature.accent}`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-display text-base sm:text-lg font-bold text-[#0F172A]">
                  {feature.title}
                </h3>
                <p className="mt-2 text-sm text-[#475569] leading-relaxed">
                  {feature.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* How It Works in 3 Steps */}
      <section className="bg-white border-y border-[#E2E8F0]">
        <div className="max-w-5xl mx-auto px-5 sm:px-8 py-16 sm:py-20">
          <div className="text-center max-w-xl mx-auto space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">
              Simple Setup
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
              What happens after you sign in?
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
            {STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-6 space-y-3"
              >
                <div className="w-9 h-9 rounded-full bg-[#0F766E] text-white font-display font-bold text-sm flex items-center justify-center">
                  {item.step}
                </div>
                <h3 className="font-display text-lg font-bold text-[#0F172A]">{item.title}</h3>
                <p className="text-sm text-[#475569] leading-relaxed">{item.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Privacy, Trust & Safety */}
      <section className="max-w-5xl mx-auto px-5 sm:px-8 py-16 sm:py-20 space-y-8">
        <div className="text-center max-w-2xl mx-auto space-y-2.5">
          <p className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">
            Privacy &amp; Trust
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
            Why do we ask you to sign in with Google?
          </h2>
          <p className="text-sm sm:text-base text-[#475569] leading-relaxed">
            Prescription records are personal. Signing in ensures nobody else can read, change, or
            access your medication schedule — and lets you safely sync across your phone and laptop.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {TRUST_POINTS.map((point) => {
            const Icon = point.icon;
            return (
              <div
                key={point.title}
                className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-2.5"
              >
                <Icon className="w-5 h-5 text-[#0F766E]" />
                <h3 className="font-display text-base font-bold text-[#0F172A]">{point.title}</h3>
                <p className="text-sm text-[#475569] leading-relaxed">{point.text}</p>
              </div>
            );
          })}
        </div>

        {/* Medical Safety Disclaimer */}
        <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-2xl p-4 sm:p-5 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" />
          <p className="text-xs sm:text-sm text-[#78350F] leading-relaxed">
            <strong>Important safety notice:</strong> Pharmamate and Leticia AI provide supportive
            medication reminders and health information — they do not replace a licensed doctor or
            pharmacist. For medical emergencies in Ghana, call{' '}
            <a href="tel:112" className="font-bold underline">
              112
            </a>{' '}
            or{' '}
            <a href="tel:193" className="font-bold underline">
              193
            </a>{' '}
            immediately.
          </p>
        </div>

        {/* Bottom Sign-In CTA */}
        <div className="rounded-3xl bg-[#0B3B38] text-white p-8 sm:p-10 text-center space-y-5">
          <div className="space-y-2 max-w-lg mx-auto">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              Ready to try Pharmamate?
            </h2>
            <p className="text-sm sm:text-base text-[#CCFBF1]">
              Free for patients and pharmacists. Set up your medication routine in under a minute.
            </p>
          </div>
          <div className="flex flex-col items-center gap-3">
            <button
              type="button"
              onClick={() => void onGoogleSignIn()}
              disabled={signingIn}
              className="w-full max-w-xs h-13 px-5 inline-flex items-center justify-center gap-3 rounded-2xl bg-white hover:bg-[#F8FAFC] text-[15px] font-semibold text-[#0F172A] shadow-lg transition-all duration-200 disabled:opacity-60 cursor-pointer liquid-press"
            >
              <GoogleIcon />
              <span>{signingIn ? 'Opening Google...' : 'Continue with Google'}</span>
            </button>
            <p className="text-xs text-[#A7F3D0]/90">
              Built with care in Ghana by Xenox · Powered by secure Firebase Auth
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
