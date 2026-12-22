import { Download, MoreVertical, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card' | 'subtle';
  className?: string;
}

export function PWAInstallButton({ variant = 'compact', className = '' }: PWAInstallButtonProps) {
  const { hasNativePrompt, isInstalled, isIOS, isAndroid, showIOSGuide, setShowIOSGuide, install } =
    usePWAInstall();

  // Hide only when already running as an installed app
  if (isInstalled) return null;

  const handleClick = () => {
    void install();
  };

  const modalTitle = isIOS
    ? 'Add Pharmamate to iPhone'
    : isAndroid
      ? 'Install Pharmamate on Android'
      : 'Install Pharmamate App';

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
                Put Pharmamate on your home screen so reminders pop up faster and your schedule
                opens in one tap.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClick}
            className="w-full h-14 inline-flex items-center justify-center gap-2.5 rounded-2xl bg-[#0F766E] hover:bg-[#115E59] text-white text-base font-semibold transition-colors cursor-pointer"
          >
            <Download className="w-5 h-5" />
            <span>{hasNativePrompt ? 'Install Pharmamate App' : 'Download Pharmamate App'}</span>
          </button>
        </section>
      ) : variant === 'subtle' ? (
        <button
          type="button"
          onClick={handleClick}
          className={`inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white hover:bg-[#F0FDFA] text-[#0F766E] border-2 border-[#0F766E]/20 shadow-md text-sm font-bold transition-colors cursor-pointer ${className}`}
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>Download Pharmamate App</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          aria-label="Download Pharmamate app"
          title="Download Pharmamate app"
          className={`inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${className}`}
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>Download App</span>
        </button>
      )}

      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/45 backdrop-blur-xs">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="install-guide-title"
            className="w-full max-w-md max-h-[90dvh] overflow-y-auto bg-white rounded-2xl sm:rounded-3xl border border-[#E2E8F0] shadow-2xl p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-4 sm:space-y-5"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id="install-guide-title" className="font-display text-xl font-bold text-[#0F172A]">
                  {modalTitle}
                </h3>
                <p className="text-sm text-[#475569] mt-1">
                  Follow these quick steps to put Pharmamate on your home screen.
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

            {isIOS ? (
              <ol className="space-y-3 text-base text-[#0F172A]">
                <li className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <span className="w-7 h-7 rounded-full bg-[#0F766E] text-white text-sm font-bold flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span className="flex-1">
                    Tap the{' '}
                    <strong className="inline-flex items-center gap-1">
                      Share <Share className="w-4 h-4 text-[#0F766E]" />
                    </strong>{' '}
                    button at the bottom of Safari.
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
            ) : isAndroid ? (
              <ol className="space-y-3 text-base text-[#0F172A]">
                <li className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <span className="w-7 h-7 rounded-full bg-[#0F766E] text-white text-sm font-bold flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span className="flex-1">
                    If you opened this inside WhatsApp or another app, choose{' '}
                    <strong>Open in Chrome</strong> first.
                  </span>
                </li>
                <li className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <span className="w-7 h-7 rounded-full bg-[#0F766E] text-white text-sm font-bold flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span className="flex-1">
                    Tap the{' '}
                    <strong className="inline-flex items-center gap-1">
                      menu <MoreVertical className="w-4 h-4 text-[#0F766E]" />
                    </strong>{' '}
                    at the top right of Chrome.
                  </span>
                </li>
                <li className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <span className="w-7 h-7 rounded-full bg-[#0F766E] text-white text-sm font-bold flex items-center justify-center shrink-0">
                    3
                  </span>
                  <span className="flex-1">
                    Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-3 text-base text-[#0F172A]">
                <li className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <span className="w-7 h-7 rounded-full bg-[#0F766E] text-white text-sm font-bold flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span className="flex-1">
                    Open this link in <strong>Chrome</strong> or <strong>Edge</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <span className="w-7 h-7 rounded-full bg-[#0F766E] text-white text-sm font-bold flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span className="flex-1">
                    Click the <strong>Install</strong> icon at the right edge of the address bar (or
                    the browser menu → <strong>Save and share → Install</strong>).
                  </span>
                </li>
              </ol>
            )}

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
