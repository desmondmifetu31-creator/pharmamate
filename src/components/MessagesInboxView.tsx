import { useState } from 'react';
import { Check, Copy, MessageSquare, Phone } from 'lucide-react';
import { type Prescription, type UserProfile, type WorkspaceMode } from '../types/medication';
import { FREQUENCY_META } from '../lib/schedule';

interface MessagesInboxViewProps {
  profile: UserProfile;
  workspaceMode: WorkspaceMode;
  prescriptions: Prescription[];
  onOpenThread: (rx: Prescription) => void;
  onCall?: (rx: Prescription) => void;
}

export function MessagesInboxView({
  profile,
  workspaceMode,
  prescriptions,
  onOpenThread,
  onCall,
}: MessagesInboxViewProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(profile.careCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A]">
          {workspaceMode === 'patient' ? 'Care Team & Messages' : 'Patient Messages'}
        </h1>
        <p className="text-sm text-[#64748B] mt-0.5">
          Direct, prescription-scoped communication between pharmacist and patient.
        </p>
      </div>

      {workspaceMode === 'patient' && (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#64748B]">Your private Care Code</p>
            <p className="font-mono text-xl sm:text-2xl font-medium text-[#0F172A] mt-1 tabular-nums break-all">
              {profile.careCode}
            </p>
            <p className="text-xs text-[#64748B] mt-1">
              Give this code to your pharmacist so they can send digital prescriptions straight to
              your schedule.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-[#0F172A] bg-white border border-[#CBD5E1] hover:bg-[#F8FAFC] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            {copied ? (
              <Check className="w-4 h-4 text-[#16A34A]" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
            <span>{copied ? 'Code Copied' : 'Copy Care Code'}</span>
          </button>
        </div>
      )}

      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#E2E8F0] bg-[#F8FAFC]">
          <h2 className="font-display text-sm font-semibold text-[#0F172A]">
            Prescription Threads
          </h2>
        </div>

        {prescriptions.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#64748B]">
            No prescription threads yet. Conversations are attached to each digital prescription.
          </div>
        ) : (
          <div className="divide-y divide-[#E2E8F0]">
            {prescriptions.map((rx) => (
              <div
                key={rx.rxId}
                className="px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 hover:bg-[#FCFDFE]"
              >
                <div className="min-w-0">
                  <p className="font-mono text-xs text-[#64748B]">
                    {rx.rxNumber} · {FREQUENCY_META[rx.frequency].shortLabel}
                  </p>
                  <p className="text-sm font-semibold text-[#0F172A] mt-0.5 break-words sm:truncate">
                    {rx.medicationName}{' '}
                    <span className="font-normal text-[#475569]">{rx.dosage}</span>
                  </p>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    {workspaceMode === 'patient'
                      ? `${rx.pharmacistName} · ${rx.pharmacyName}`
                      : `Patient: ${rx.patientName} (${rx.patientCareCode})`}
                  </p>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto sm:self-center shrink-0">
                  {onCall && (
                    <button
                      type="button"
                      onClick={() => onCall(rx)}
                      className="flex-1 sm:flex-none h-10 sm:h-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#15803D] bg-[#DCFCE7] hover:bg-[#BBF7D0] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>Call</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenThread(rx)}
                    className="flex-1 sm:flex-none h-10 sm:h-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-[#0F766E] bg-[#F0FDFA] hover:bg-[#CCFBF1] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Open Thread</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
