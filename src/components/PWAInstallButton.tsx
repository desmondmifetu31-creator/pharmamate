import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card' | 'subtle';
  className?: string;
}

export function PWAInstallButton({ variant = 'compact', className = '' }: PWAInstallButtonProps) {
  const { canInstall, isInstalled, isIOS, showIOSGuide, setShowIOSGuide, install } = usePWAInstall();

  // Hide when already running as an installed standalone app
  if (isInstalled) return null;

  // In compact/subtle mode only render when installable (native prompt or iOS)
  if (variant !== 'card' && !canInstall) return null;

  const handleClick = () => {
    void install();
  };

  return (
    <>
      {variant === 'card' ? (
        <section
          className={`bg-white border-2 border-[#99F6E4] rounded-2xl sm:rounded-3xl p-4 sm:p-6 space-y-4 ${className}`}
        >
          <div className="flex items-start gap-3 sm:gap-4">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-[#F0FDFA] text-[#0F766E] flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-[#0F172A]">
                Install Pharmamate on This Device
              </h2>
              <p className="text-base text-[#475569] mt-1 leading-relaxed">
                {canInstall
                  ? 'Put Pharmamate on your home screen so reminders pop up faster and your schedule opens in one tap.'
                  : 'Open this page in Chrome on Android/desktop, or tap Share → Add to Home Screen on iPhone, to install Pharmamate.'}
              </p>
            </div>
          </div>

          {canInstall ? (
            <button
              type="button"
              onClick={handleClick}
              className="w-full h-14 inline-flex items-center justify-center gap-2.5 rounded-2xl bg-[#0F766E] hover:bg-[#115E59] text-white text-base font-semibold transition-colors cursor-pointer"
            >
              <Download className="w-5 h-5" />
              <span>{isIOS ? 'How to Add on iPhone' : 'Install Pharmamate App'}</span>
            </button>
          ) : (
            <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] px-4 py-3 text-sm text-[#475569]">
              Once added to your home screen, background medication alerts can reach you even when
              the app is closed (internet connection required).
            </div>
          )}
        </section>
      ) : variant === 'subtle' ? (
        <button
          type="button"
          onClick={handleClick}
          className={`inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl bg-white/18 hover:bg-white/28 backdrop-blur-md border border-white/30 text-white text-xs font-semibold transition-colors cursor-pointer ${className}`}
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>{isIOS ? 'Add to Home Screen' : 'Install App'}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          aria-label="Install Pharmamate app"
          title="Install Pharmamate app"
          className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#F0FDFA] hover:bg-[#CCFBF1] border border-[#99F6E4] text-[#0F766E] text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${className}`}
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>Install</span>
        </button>
      )}

      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/45 backdrop-blur-xs">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            className="w-full max-w-md max-h-[90dvh] overflow-y-auto bg-white rounded-2xl sm:rounded-3xl border border-[#E2E8F0] shadow-2xl p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-4 sm:space-y-5"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id="ios-install-title" className="font-display text-xl font-bold text-[#0F172A]">
                  Add Pharmamate to iPhone
                </h3>
                <p className="text-sm text-[#475569] mt-1">
                  iPhone requires adding Pharmamate to your Home Screen before background alerts can
                  work.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Close instructions"
                className="p-2 text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] rounded-xl cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <ol className="space-y-3 text-base text-[#0F172A]">
              <li className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]">
                <span className="w-7 h-7 rounded-full bg-[#0F766E] text-white text-sm font-bold flex items-center justify-center shrink-0">
                  1
                </span>
                <span className="flex-1">
                  Tap the <strong className="inline-flex items-center gap-1">Share <Share className="w-4 h-4 text-[#0F766E]" /></strong> button at the bottom of Safari.
                </span>
              </li>
              <li className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]">
                <span className="w-7 h-7 rounded-full bg-[#0F766E] text-white text-sm font-bold flex items-center justify-center shrink-0">
                  2
                </span>
                <span className="flex-1">
                  Scroll down and tap{' '}
                  <strong className="inline-flex items-center gap-1">
                    Add to Home Screen <PlusSquare className="w-4 h-4 text-[#0F766E]" />
                  </strong>
                  .
                </span>
              </li>
              <li className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]">
                <span className="w-7 h-7 rounded-full bg-[#0F766E] text-white text-sm font-bold flex items-center justify-center shrink-0">
                  3
                </span>
                <span className="flex-1">
                  Open <strong>Pharmamate</strong> from your Home Screen and tap{' '}
                  <strong>Turn On Reminders</strong>.
                </span>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full h-12 rounded-2xl bg-[#0F766E] hover:bg-[#115E59] text-white text-base font-semibold transition-colors cursor-pointer"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
}
