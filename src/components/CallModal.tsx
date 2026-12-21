import { useState } from 'react';
import { Check, Copy, MessageSquare, Phone, PhoneCall, X } from 'lucide-react';
import { normalizeTelHref } from '../lib/accessibility';

export interface CallTarget {
  name: string;
  roleLabel: string;
  subtitle: string;
  phone: string;
  onMessageInstead?: () => void;
}

interface CallModalProps {
  target: CallTarget | null;
  onClose: () => void;
  onOpenProfile?: () => void;
}

export function CallModal({ target, onClose, onOpenProfile }: CallModalProps) {
  const [copied, setCopied] = useState(false);

  if (!target) return null;

  const telHref = normalizeTelHref(target.phone);
  const hasPhone = Boolean(telHref);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(target.phone);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-[#0F172A]/45 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="call-modal-title"
        className="relative w-full max-w-md max-h-[90dvh] overflow-y-auto bg-white border border-[#E2E8F0] rounded-3xl shadow-2xl"
      >
        <div className="px-6 py-5 border-b border-[#E2E8F0] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#DCFCE7] text-[#15803D] flex items-center justify-center shrink-0">
              <Phone className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#15803D]">{target.roleLabel}</p>
              <h2
                id="call-modal-title"
                className="font-display text-lg font-bold text-[#0F172A] truncate"
              >
                {target.name}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close call window"
            className="w-11 h-11 flex items-center justify-center text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] rounded-xl cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 text-center">
          <p className="text-sm text-[#475569]">{target.subtitle}</p>

          {hasPhone ? (
            <>
              <div className="py-5 px-4 rounded-2xl bg-[#F0FDFA] border border-[#CCFBF1]">
                <p className="text-xs font-medium text-[#0F766E] mb-1">Phone number</p>
                <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#0F172A] tabular-nums tracking-wide">
                  {target.phone}
                </p>
              </div>

              <div className="space-y-3">
                <a
                  href={telHref}
                  className="w-full h-14 inline-flex items-center justify-center gap-3 rounded-2xl bg-[#15803D] hover:bg-[#166534] text-white text-base font-semibold transition-colors cursor-pointer"
                >
                  <PhoneCall className="w-5 h-5" />
                  <span>Call Now</span>
                </a>

                <button
                  type="button"
                  onClick={handleCopy}
                  className="w-full h-12 inline-flex items-center justify-center gap-2 rounded-2xl bg-white border-2 border-[#CBD5E1] hover:bg-[#F8FAFC] text-[#0F172A] text-sm font-semibold transition-colors cursor-pointer"
                >
                  {copied ? (
                    <Check className="w-4 h-4 text-[#15803D]" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                  <span>{copied ? 'Number Copied' : 'Copy Phone Number'}</span>
                </button>
              </div>
            </>
          ) : (
            <div className="py-5 px-4 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3">
              <p className="text-base font-medium text-[#0F172A]">No phone number saved yet</p>
              <p className="text-sm text-[#475569] leading-relaxed">
                Add a phone number in Profile Settings to enable one-tap calling, or send a message
                right now.
              </p>
              {onOpenProfile && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenProfile();
                  }}
                  className="px-4 py-2.5 text-sm font-semibold text-[#0F766E] bg-[#F0FDFA] hover:bg-[#CCFBF1] rounded-xl cursor-pointer"
                >
                  Add Phone Number
                </button>
              )}
            </div>
          )}

          {target.onMessageInstead && (
            <button
              type="button"
              onClick={() => {
                onClose();
                target.onMessageInstead?.();
              }}
              className="w-full h-12 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#F0FDFA] hover:bg-[#CCFBF1] text-[#0F766E] text-sm font-semibold transition-colors cursor-pointer"
            >
              <MessageSquare className="w-4 h-4" />
              <span>Send a Message Instead</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
