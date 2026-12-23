import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  MessageSquare,
  PhoneCall,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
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
  const [filterOpen, setFilterOpen] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [refillOpenId, setRefillOpenId] = useState<string | null>(null);
  const [refillNote, setRefillNote] = useState('');
  const [submittingRefill, setSubmittingRefill] = useState(false);
  const [speakingRxId, setSpeakingRxId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ rxId: string; message: string; isError?: boolean } | null>(
    null,
  );
  const refillPanelRef = useRef<HTMLDivElement | null>(null);
  const refillInputRef = useRef<HTMLInputElement | null>(null);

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

  const toggleRefillDrawer = (rxId: string) => {
    setExpandedId(rxId);
    if (refillOpenId === rxId) {
      setRefillOpenId(null);
      return;
    }
    setRefillNote('');
    setFeedback(null);
    setRefillOpenId(rxId);
    window.setTimeout(() => {
      refillPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      refillInputRef.current?.focus({ preventScroll: true });
    }, 100);
  };

  const handleRequestRefill = async (rx: Prescription) => {
    setSubmittingRefill(true);
    setFeedback(null);
    try {
      await createRefillRequest(rx, profile, refillNote);
      setRefillOpenId(null);
      setRefillNote('');
      setFeedback({ rxId: rx.rxId, message: 'Refill request sent to your pharmacist.' });
    } catch (err) {
      const detail = err instanceof Error && err.message ? ` (${err.message})` : '';
      setFeedback({
        rxId: rx.rxId,
        message: `Could not send refill request${detail}. Please try again.`,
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

  const hasActiveFilter = filter !== 'all' || queryText.trim().length > 0;

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-3 pt-1">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#0F172A]">
            Medicines
          </h1>
          <p className="text-xs sm:text-sm text-[#64748B] mt-0.5 tabular-nums">
            {prescriptions.length} {prescriptions.length === 1 ? 'medicine' : 'medicines'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {prescriptions.length > 0 && (
            <button
              type="button"
              onClick={() => setFilterOpen((prev) => !prev)}
              aria-expanded={filterOpen}
              className={`liquid-press h-10 px-3.5 inline-flex items-center gap-1.5 rounded-full text-xs sm:text-sm font-semibold cursor-pointer ${
                filterOpen || hasActiveFilter
                  ? 'bg-[#0F172A] text-white'
                  : 'glass-pill text-[#0F172A]'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span className="hidden sm:inline">Filter</span>
            </button>
          )}
          <button
            type="button"
            onClick={onAddMedication}
            className="liquid-press h-10 px-4 inline-flex items-center gap-1.5 rounded-full bg-[#15803D] hover:bg-[#166534] text-white text-xs sm:text-sm font-semibold shadow-[0_8px_20px_-8px_rgba(21,128,61,0.55)] whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add</span>
          </button>
        </div>
      </div>

      {/* Expandable Search & Filter Drawer */}
      <div className="liquid-collapse" data-open={filterOpen ? 'true' : 'false'}>
        <div>
          <div className="glass-surface rounded-3xl p-4 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#94A3B8] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder="Find a medicine..."
                className="w-full h-11 rounded-2xl border border-[#CBD5E1] bg-white/90 pl-11 pr-4 text-base sm:text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:outline-none"
              />
            </div>

            <div className="inline-flex items-center gap-1 p-1 bg-white/80 border border-[#E2E8F0] rounded-full">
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
                  className={`liquid-press px-4 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap cursor-pointer ${
                    filter === item.id ? 'bg-[#0F172A] text-white' : 'text-[#475569]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="glass-surface rounded-3xl p-8 text-center space-y-4">
          <div>
            <p className="text-base font-bold text-[#0F172A]">No medicines found</p>
            <p className="text-sm text-[#64748B] mt-1">
              Add a medicine manually, or share your Care Code{' '}
              <span className="font-mono font-bold text-[#0F172A]">{profile.careCode}</span> with
              your pharmacist.
            </p>
          </div>
          <button
            type="button"
            onClick={onAddMedication}
            className="liquid-press h-12 px-6 inline-flex items-center justify-center gap-2 rounded-full bg-[#15803D] hover:bg-[#166534] text-white text-sm font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Medicine</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((rx) => {
            const refillsRemaining = Math.max(0, rx.refillsTotal - rx.refillsUsed);
            const hasPendingRefill = pendingRefillByRx.has(rx.rxId);
            const isSelfAdded = rx.pharmacyName === 'Self-added medicine';
            const statusMeta = STATUS_LABELS[rx.status];
            const isExpanded = expandedId === rx.rxId || refillOpenId === rx.rxId;

            return (
              <article key={rx.rxId} className="glass-surface rounded-3xl overflow-hidden">
                <div className="p-4 sm:p-5 flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setExpandedId(expandedId === rx.rxId ? null : rx.rxId)}
                    aria-expanded={isExpanded}
                    className="flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <p className="text-xs font-semibold">
                      <span className={statusMeta.colorClass}>{statusMeta.label}</span>
                      <span className="text-[#CBD5E1]"> · </span>
                      <span className="text-[#64748B] font-normal">
                        {rx.timesOfDay.map(formatTimeDisplay).join(', ')}
                      </span>
                    </p>
                    <h2 className="font-display text-lg sm:text-xl font-bold text-[#0F172A] mt-0.5 break-words">
                      {rx.medicationName}{' '}
                      <span className="font-normal text-[#64748B] tabular-nums">{rx.dosage}</span>
                    </h2>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      {isSelfAdded
                        ? 'Added by you'
                        : `${refillsRemaining} refill${refillsRemaining === 1 ? '' : 's'} left${
                            hasPendingRefill ? ' · Pending' : ''
                          }`}
                    </p>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {!isSelfAdded &&
                      !hasPendingRefill &&
                      (rx.status === 'active' || rx.status === 'completed') && (
                        <button
                          type="button"
                          onClick={() => toggleRefillDrawer(rx.rxId)}
                          className={`liquid-press h-9 px-3 inline-flex items-center gap-1 rounded-full text-xs font-semibold cursor-pointer ${
                            refillOpenId === rx.rxId
                              ? 'bg-[#0F766E] text-white'
                              : 'bg-[#F0FDFA] border border-[#99F6E4] text-[#0F766E]'
                          }`}
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>{refillsRemaining > 0 ? 'Refill' : 'Renew'}</span>
                        </button>
                      )}
                    {hasPendingRefill && (
                      <span className="h-9 px-3 inline-flex items-center rounded-full bg-[#FEF3C7] text-[#B45309] text-xs font-semibold">
                        Pending
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setExpandedId(expandedId === rx.rxId ? null : rx.rxId)}
                      aria-label={isExpanded ? 'Hide details' : 'Show details'}
                      className="h-9 w-9 inline-flex items-center justify-center rounded-full text-[#64748B] hover:bg-white/60 cursor-pointer"
                    >
                      <ChevronDown
                        className={`w-4.5 h-4.5 transition-transform duration-300 ${
                          isExpanded ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {feedback?.rxId === rx.rxId && (
                  <p
                    role={feedback.isError ? 'alert' : 'status'}
                    className={`px-5 pb-3 text-sm font-semibold ${
                      feedback.isError ? 'text-[#B91C1C]' : 'text-[#15803D]'
                    }`}
                  >
                    {feedback.message}
                  </p>
                )}

                <div className="liquid-collapse" data-open={isExpanded ? 'true' : 'false'}>
                  <div>
                    <div className="px-4 sm:px-5 pb-5 pt-3 border-t border-[#0F172A]/6 space-y-3.5">
                      <div className="text-xs sm:text-sm text-[#475569] space-y-1.5 bg-white/75 rounded-2xl p-3.5">
                        <p className="font-semibold text-[#0F172A]">
                          {PLAIN_FREQUENCY[rx.frequency]} · {FOOD_META[rx.withFood].label}
                        </p>
                        <p>{rx.instructions || 'Take as prescribed.'}</p>
                        {rx.warnings && (
                          <p className="text-[#B45309] flex items-start gap-1.5 pt-1.5 border-t border-[#0F172A]/6">
                            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                            <span>{rx.warnings}</span>
                          </p>
                        )}
                        <p className="text-xs text-[#64748B] pt-1">
                          {FORM_LABELS[rx.form]} · {formatShortDate(rx.startDate)} –{' '}
                          {formatShortDate(rx.endDate)}
                          {!isSelfAdded && ` · ${rx.pharmacistName}`}
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {!isSelfAdded && (
                          <>
                            <button
                              type="button"
                              onClick={() => onCallPharmacist(rx)}
                              className="liquid-press flex-1 sm:flex-none h-10 px-4 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#15803D] text-white text-xs font-semibold cursor-pointer"
                            >
                              <PhoneCall className="w-3.5 h-3.5" />
                              <span>Call</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenMessages(rx)}
                              className="liquid-press flex-1 sm:flex-none h-10 px-4 inline-flex items-center justify-center gap-1.5 rounded-full bg-white/90 border border-[#CBD5E1] text-[#0F172A] text-xs font-semibold cursor-pointer"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span>Message</span>
                            </button>
                          </>
                        )}
                        {canSpeak() && (
                          <button
                            type="button"
                            onClick={() => handleReadAloud(rx)}
                            className="liquid-press flex-1 sm:flex-none h-10 px-4 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#F0FDFA] border border-[#99F6E4] text-[#0F766E] text-xs font-semibold cursor-pointer"
                          >
                            {speakingRxId === rx.rxId ? (
                              <Square className="w-3.5 h-3.5" />
                            ) : (
                              <Volume2 className="w-3.5 h-3.5" />
                            )}
                            <span>{speakingRxId === rx.rxId ? 'Stop' : 'Read Aloud'}</span>
                          </button>
                        )}
                      </div>

                      {/* Expandable Refill Request Form */}
                      <div
                        className="liquid-collapse"
                        data-open={refillOpenId === rx.rxId ? 'true' : 'false'}
                      >
                        <div ref={refillOpenId === rx.rxId ? refillPanelRef : null}>
                          <div className="pt-3 border-t border-[#0F172A]/6 space-y-2.5">
                            {refillsRemaining === 0 && (
                              <p className="text-xs text-[#B45309] bg-[#FFFBEB] border border-[#FDE68A] rounded-2xl px-3.5 py-2.5">
                                No refills left. Your pharmacist will review this renewal request.
                              </p>
                            )}
                            <label
                              htmlFor={`refill-note-${rx.rxId}`}
                              className="block text-xs font-semibold text-[#0F172A]"
                            >
                              Note for {rx.pharmacistName} (optional)
                            </label>
                            <input
                              ref={refillOpenId === rx.rxId ? refillInputRef : null}
                              id={`refill-note-${rx.rxId}`}
                              type="text"
                              maxLength={FIELD_LIMITS.refillNoteMax}
                              value={refillNote}
                              onChange={(e) => setRefillNote(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && !submittingRefill) {
                                  e.preventDefault();
                                  void handleRequestRefill(rx);
                                }
                              }}
                              placeholder="Example: Almost finished, picking up Friday"
                              className="w-full h-11 rounded-2xl border border-[#CBD5E1] bg-white/90 px-4 text-base sm:text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                            />
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleRequestRefill(rx)}
                                disabled={submittingRefill}
                                className="liquid-press h-10 px-5 rounded-full bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold cursor-pointer"
                              >
                                {submittingRefill ? 'Sending...' : 'Send Refill Request'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setRefillOpenId(null)}
                                className="liquid-press h-10 px-4 rounded-full bg-white/90 border border-[#CBD5E1] text-[#334155] text-xs sm:text-sm font-semibold cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
