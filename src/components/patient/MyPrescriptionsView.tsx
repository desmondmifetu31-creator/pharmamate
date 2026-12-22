import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  MessageSquare,
  PhoneCall,
  Plus,
  RefreshCw,
  Search,
  Square,
  Volume2,
} from 'lucide-react';
import {
  FIELD_LIMITS,
  type DosageFrequency,
  type Prescription,
  type PrescriptionStatus,
  type RefillRequest,
  type UserProfile,
} from '../../types/medication';
import {
  FOOD_META,
  FORM_LABELS,
  formatShortDate,
  formatTimeDisplay,
} from '../../lib/schedule';
import { createRefillRequest } from '../../lib/dataService';
import { canSpeak, speakText, stopSpeaking } from '../../lib/accessibility';

interface MyPrescriptionsViewProps {
  profile: UserProfile;
  prescriptions: Prescription[];
  refillRequests: RefillRequest[];
  onOpenMessages: (rx: Prescription) => void;
  onCallPharmacist: (rx: Prescription) => void;
  onAddMedication: () => void;
}

const STATUS_LABELS: Record<PrescriptionStatus, { label: string; colorClass: string }> = {
  active: { label: 'Active', colorClass: 'text-[#15803D]' },
  paused: { label: 'Paused', colorClass: 'text-[#B45309]' },
  completed: { label: 'Finished', colorClass: 'text-[#475569]' },
  discontinued: { label: 'Stopped', colorClass: 'text-[#B91C1C]' },
};

const PLAIN_FREQUENCY: Record<DosageFrequency, string> = {
  once_daily: 'Once a day',
  twice_daily: 'Twice a day',
  three_times_daily: 'Three times a day',
  four_times_daily: 'Four times a day',
  every_12_hours: 'Every 12 hours',
  every_8_hours: 'Every 8 hours',
  as_needed: 'Only when needed',
  weekly: 'Once a week',
};

export function MyPrescriptionsView({
  profile,
  prescriptions,
  refillRequests,
  onOpenMessages,
  onCallPharmacist,
  onAddMedication,
}: MyPrescriptionsViewProps) {
  const [filter, setFilter] = useState<'all' | 'active' | 'completed'>('all');
  const [queryText, setQueryText] = useState('');
  const [refillOpenId, setRefillOpenId] = useState<string | null>(null);
  const [refillNote, setRefillNote] = useState('');
  const [submittingRefill, setSubmittingRefill] = useState(false);
  const [speakingRxId, setSpeakingRxId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ rxId: string; message: string; isError?: boolean } | null>(
    null,
  );

  const pendingRefillByRx = useMemo(() => {
    const map = new Map<string, RefillRequest>();
    for (const req of refillRequests) {
      if (req.status === 'pending') map.set(req.rxId, req);
    }
    return map;
  }, [refillRequests]);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return prescriptions.filter((rx) => {
      if (filter === 'active' && rx.status !== 'active') return false;
      if (filter === 'completed' && rx.status !== 'completed' && rx.status !== 'discontinued') {
        return false;
      }
      if (!q) return true;
      return (
        rx.medicationName.toLowerCase().includes(q) ||
        rx.genericName.toLowerCase().includes(q) ||
        rx.pharmacistName.toLowerCase().includes(q)
      );
    });
  }, [prescriptions, filter, queryText]);

  const handleRequestRefill = async (rx: Prescription) => {
    setSubmittingRefill(true);
    setFeedback(null);
    try {
      await createRefillRequest(rx, profile, refillNote);
      setRefillOpenId(null);
      setRefillNote('');
      setFeedback({ rxId: rx.rxId, message: 'Refill request sent to your pharmacist.' });
    } catch {
      setFeedback({
        rxId: rx.rxId,
        message: 'Could not send refill request. Please try again.',
        isError: true,
      });
    } finally {
      setSubmittingRefill(false);
    }
  };

  const handleReadAloud = (rx: Prescription) => {
    if (speakingRxId === rx.rxId) {
      stopSpeaking();
      setSpeakingRxId(null);
      return;
    }
    setSpeakingRxId(rx.rxId);
    const times = rx.timesOfDay.map(formatTimeDisplay).join(' and ');
    const text = `${rx.medicationName}, ${rx.dosage}. Take ${PLAIN_FREQUENCY[rx.frequency]} at ${times}, ${FOOD_META[rx.withFood].label.toLowerCase()}. ${rx.instructions || ''} ${rx.warnings ? `Safety note: ${rx.warnings}` : ''}`;
    speakText(text);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#0F172A]">
            My Medicines
          </h1>
          <p className="text-base text-[#475569] mt-1">
            Your prescriptions, daily times, and pharmacist help.
          </p>
        </div>
        <button
          type="button"
          onClick={onAddMedication}
          className="h-12 px-5 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#15803D] hover:bg-[#166534] text-white text-base font-semibold transition-colors self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-5 h-5" />
          <span>Add Medicine</span>
        </button>
      </div>

      {/* Large Simple Filter & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1.5 bg-white border-2 border-[#E2E8F0] rounded-2xl w-full sm:w-auto">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'active', label: 'Active' },
              { id: 'completed', label: 'Finished' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`h-11 px-2 sm:px-4 text-sm font-semibold rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
                filter === item.id
                  ? 'bg-[#DCFCE7] text-[#15803D]'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-5 h-5 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Find a medicine..."
            className="w-full h-12 rounded-2xl border-2 border-[#CBD5E1] bg-white pl-11 pr-4 text-base text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:outline-none"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border-2 border-[#E2E8F0] rounded-3xl p-8 text-center space-y-4">
          <div>
            <p className="text-lg font-bold text-[#0F172A]">No medicines found</p>
            <p className="text-base text-[#475569] mt-1">
              Add a medicine manually, or give your Care Code{' '}
              <span className="font-mono font-bold">{profile.careCode}</span> to your pharmacist.
            </p>
          </div>
          <button
            type="button"
            onClick={onAddMedication}
            className="h-12 px-6 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#15803D] hover:bg-[#166534] text-white text-base font-semibold transition-colors cursor-pointer"
          >
            <Plus className="w-5 h-5" />
            <span>Add Medicine</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((rx) => {
            const refillsRemaining = Math.max(0, rx.refillsTotal - rx.refillsUsed);
            const hasPendingRefill = pendingRefillByRx.has(rx.rxId);
            const statusMeta = STATUS_LABELS[rx.status];

            return (
              <article
                key={rx.rxId}
                className="bg-white border-2 border-[#E2E8F0] rounded-2xl sm:rounded-3xl p-4 sm:p-6 space-y-4 sm:space-y-5"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">
                      <span className={statusMeta.colorClass}>{statusMeta.label}</span>
                      <span className="text-[#94A3B8]"> · </span>
                      <span className="text-[#64748B]">
                        {formatShortDate(rx.startDate)} – {formatShortDate(rx.endDate)}
                      </span>
                    </p>
                    <h2 className="font-display text-2xl font-bold text-[#0F172A] mt-1">
                      {rx.medicationName}{' '}
                      <span className="font-normal text-[#475569] tabular-nums">{rx.dosage}</span>
                    </h2>
                    <p className="text-base text-[#334155] mt-1">
                      {PLAIN_FREQUENCY[rx.frequency]} ({rx.timesOfDay.map(formatTimeDisplay).join(', ')})
                      {' · '}
                      {FOOD_META[rx.withFood].label}
                    </p>
                    <p className="text-sm text-[#64748B] mt-1">
                      {FORM_LABELS[rx.form]} · {refillsRemaining} refill
                      {refillsRemaining === 1 ? '' : 's'} left
                      {hasPendingRefill ? ' (refill requested)' : ''}
                    </p>
                  </div>

                  {canSpeak() && (
                    <button
                      type="button"
                      onClick={() => handleReadAloud(rx)}
                      aria-label={speakingRxId === rx.rxId ? 'Stop reading' : 'Read medicine aloud'}
                      className="h-12 w-12 shrink-0 flex items-center justify-center rounded-2xl bg-[#F0FDFA] text-[#0F766E] hover:bg-[#CCFBF1] transition-colors cursor-pointer"
                    >
                      {speakingRxId === rx.rxId ? (
                        <Square className="w-5 h-5" />
                      ) : (
                        <Volume2 className="w-5 h-5" />
                      )}
                    </button>
                  )}
                </div>

                {/* Clear Instructions & Safety Note always visible */}
                <div className="space-y-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-4">
                  <div>
                    <p className="text-sm font-bold text-[#0F172A]">How to take it</p>
                    <p className="text-base text-[#334155] mt-0.5 leading-relaxed">
                      {rx.instructions || 'Take as your pharmacist explained.'}
                    </p>
                  </div>
                  {rx.warnings && (
                    <div className="pt-2 border-t border-[#E2E8F0]">
                      <p className="text-sm font-bold text-[#B45309] flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>Important note</span>
                      </p>
                      <p className="text-base text-[#334155] mt-0.5 leading-relaxed">
                        {rx.warnings}
                      </p>
                    </div>
                  )}
                  <p className="text-sm text-[#64748B]">
                    {rx.pharmacyName === 'Self-added medicine'
                      ? 'Added by you'
                      : `From ${rx.pharmacistName} · ${rx.pharmacyName}`}
                  </p>
                </div>

                {/* Big Friendly Actions */}
                {rx.pharmacyName === 'Self-added medicine' ? (
                  <div className="flex flex-wrap items-center justify-between gap-2.5 text-sm text-[#64748B]">
                    <span>Personal reminder schedule</span>
                  </div>
                ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => onCallPharmacist(rx)}
                    className="h-13 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#15803D] hover:bg-[#166534] text-white text-base font-semibold transition-colors cursor-pointer"
                  >
                    <PhoneCall className="w-5 h-5" />
                    <span>Call Pharmacist</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenMessages(rx)}
                    className="h-13 inline-flex items-center justify-center gap-2 rounded-2xl bg-white border-2 border-[#CBD5E1] hover:bg-[#F8FAFC] text-[#0F172A] text-base font-semibold transition-colors cursor-pointer"
                  >
                    <MessageSquare className="w-5 h-5" />
                    <span>Message</span>
                  </button>

                  {rx.status === 'active' && refillsRemaining > 0 && !hasPendingRefill ? (
                    <button
                      type="button"
                      onClick={() =>
                        setRefillOpenId(refillOpenId === rx.rxId ? null : rx.rxId)
                      }
                      className="h-13 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#F0FDFA] border-2 border-[#99F6E4] hover:bg-[#CCFBF1] text-[#0F766E] text-base font-semibold transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-5 h-5" />
                      <span>Ask for Refill</span>
                    </button>
                  ) : (
                    <div className="h-13 inline-flex items-center justify-center rounded-2xl bg-[#F1F5F9] text-[#64748B] text-sm font-semibold px-3 text-center">
                      {hasPendingRefill ? 'Refill Pending' : 'No Refills Left'}
                    </div>
                  )}
                </div>
                )}

                {feedback?.rxId === rx.rxId && (
                  <p
                    className={`text-base font-semibold ${
                      feedback.isError ? 'text-[#B91C1C]' : 'text-[#15803D]'
                    }`}
                  >
                    {feedback.message}
                  </p>
                )}

                {refillOpenId === rx.rxId && (
                  <div className="pt-4 border-t-2 border-[#E2E8F0] space-y-3">
                    <label
                      htmlFor={`refill-note-${rx.rxId}`}
                      className="block text-base font-semibold text-[#0F172A]"
                    >
                      Note for {rx.pharmacistName} (optional)
                    </label>
                    <input
                      id={`refill-note-${rx.rxId}`}
                      type="text"
                      maxLength={FIELD_LIMITS.refillNoteMax}
                      value={refillNote}
                      onChange={(e) => setRefillNote(e.target.value)}
                      placeholder="Example: Almost finished, I will pick up Friday"
                      className="w-full h-12 rounded-2xl border-2 border-[#CBD5E1] px-4 text-base text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                    />
                    <div className="flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={() => handleRequestRefill(rx)}
                        disabled={submittingRefill}
                        className="h-12 px-6 rounded-2xl bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 text-white text-base font-semibold transition-colors cursor-pointer"
                      >
                        {submittingRefill ? 'Sending...' : 'Send Refill Request'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setRefillOpenId(null)}
                        className="h-12 px-5 rounded-2xl bg-white border-2 border-[#CBD5E1] text-[#334155] text-base font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
