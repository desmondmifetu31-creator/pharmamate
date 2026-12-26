import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  MessageSquare,
  Phone,
  Plus,
  RefreshCw,
  Search,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { type Prescription, type RefillRequest, type UserProfile } from '../../types/medication';
import { formatShortDate, getAdherencePercent } from '../../lib/schedule';
import { lookupCareCode, normalizeCareCode } from '../../lib/dataService';

export interface ConnectedPatient {
  patientId: string;
  patientName: string;
  careCode: string;
}

interface PharmacistOverviewViewProps {
  profile: UserProfile;
  prescriptions: Prescription[];
  refillRequests: RefillRequest[];
  onGoToIssue: (patient?: ConnectedPatient) => void;
  onGoToRefills: () => void;
  onGoToPrescriptions: () => void;
  onGoToMessages: () => void;
  onOpenMessages: (rx: Prescription) => void;
  onCallPatient: (rx: Prescription) => void;
}

export function describeCareCodeError(err: unknown): string {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return 'You appear to be offline. Reconnect to the internet and try checking this Care Code again.';
  }
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  if (msg.includes('permission-denied') || msg.includes('permission denied')) {
    return 'Access denied while checking Care Code. Please confirm your email is verified and sign in again.';
  }
  if (msg.includes('unavailable') || msg.includes('network') || msg.includes('offline')) {
    return 'Could not reach Pharmamate right now. Please check your internet connection and retry.';
  }
  return 'Unable to check that Care Code right now. Please try again in a moment.';
}

export function PharmacistOverviewView({
  profile,
  prescriptions,
  refillRequests,
  onGoToIssue,
  onGoToRefills,
  onGoToPrescriptions,
  onGoToMessages,
  onOpenMessages,
  onCallPatient,
}: PharmacistOverviewViewProps) {
  const [connectOpen, setConnectOpen] = useState(false);
  const [careCodeInput, setCareCodeInput] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [foundPatient, setFoundPatient] = useState<ConnectedPatient | null>(null);

  const stats = useMemo(() => {
    const active = prescriptions.filter((r) => r.status === 'active');
    const uniquePatients = new Set(prescriptions.map((r) => r.patientId)).size;
    const totalTaken = prescriptions.reduce((sum, r) => sum + r.dosesTaken, 0);
    const totalMissed = prescriptions.reduce((sum, r) => sum + r.dosesMissed, 0);
    const avgAdherence = getAdherencePercent(totalTaken, totalMissed);
    const pendingRefills = refillRequests.filter((r) => r.status === 'pending').length;
    return {
      activeCount: active.length,
      uniquePatients,
      totalMissed,
      avgAdherence,
      pendingRefills,
    };
  }, [prescriptions, refillRequests]);

  const flaggedRx = useMemo(
    () =>
      prescriptions
        .filter((r) => r.status === 'active' && r.dosesMissed > 0)
        .sort((a, b) => b.dosesMissed - a.dosesMissed)
        .slice(0, 5),
    [prescriptions],
  );

  const pendingRefills = useMemo(
    () => refillRequests.filter((r) => r.status === 'pending').slice(0, 5),
    [refillRequests],
  );

  const attentionCount = flaggedRx.length + pendingRefills.length;

  const [missedOpen, setMissedOpen] = useState(flaggedRx.length > 0);
  const [refillsOpen, setRefillsOpen] = useState(pendingRefills.length > 0);
  const [moreOpen, setMoreOpen] = useState(false);
  const autoOpenedMissedRef = useRef(flaggedRx.length > 0);
  const autoOpenedRefillsRef = useRef(pendingRefills.length > 0);

  useEffect(() => {
    if (flaggedRx.length > 0 && !autoOpenedMissedRef.current) {
      autoOpenedMissedRef.current = true;
      setMissedOpen(true);
    }
  }, [flaggedRx.length]);

  useEffect(() => {
    if (pendingRefills.length > 0 && !autoOpenedRefillsRef.current) {
      autoOpenedRefillsRef.current = true;
      setRefillsOpen(true);
    }
  }, [pendingRefills.length]);

  const firstName = profile.displayName.trim().split(' ')[0] || 'Pharmacist';

  const handleVerifyCareCode = async (e?: FormEvent) => {
    e?.preventDefault();
    setLookupError(null);
    setFoundPatient(null);

    const normalized = normalizeCareCode(careCodeInput);
    if (!normalized) {
      setLookupError('Enter a 6-character Care Code (like CRX-AB12CD or AB12CD).');
      return;
    }

    setLookingUp(true);
    try {
      const record = await lookupCareCode(normalized);
      if (!record) {
        setLookupError(
          `No patient found for ${normalized}. Ask the patient to open Pharmamate once to sync their Care Code, then try again.`,
        );
        return;
      }
      setCareCodeInput(record.code);
      setFoundPatient({
        patientId: record.patientId,
        patientName: record.patientId === profile.uid ? profile.displayName : record.displayLabel,
        careCode: record.code,
      });
    } catch (err) {
      setLookupError(describeCareCodeError(err));
    } finally {
      setLookingUp(false);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-5 max-w-4xl mx-auto">
      {/* Calm Apple-Simple Hero */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-1">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#0F766E]/80">
            {profile.pharmacyName || 'Pharmacist Console'}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0F172A] mt-1">
            Hello, {firstName}
          </h1>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setConnectOpen((prev) => !prev)}
            aria-expanded={connectOpen}
            className={`liquid-press flex-1 sm:flex-none h-11 px-4 inline-flex items-center justify-center gap-2 rounded-full text-sm font-semibold whitespace-nowrap cursor-pointer ${
              connectOpen
                ? 'bg-[#0F172A] text-white shadow-[0_8px_22px_-8px_rgba(15,23,42,0.5)]'
                : 'glass-pill text-[#0F172A] hover:bg-white/95'
            }`}
          >
            <UserPlus className="w-4 h-4 shrink-0" />
            <span>Connect Patient</span>
          </button>

          <button
            type="button"
            onClick={() => onGoToIssue(foundPatient ?? undefined)}
            className="liquid-press flex-1 sm:flex-none h-11 px-5 inline-flex items-center justify-center gap-1.5 rounded-full text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] shadow-[0_10px_24px_-10px_rgba(15,118,110,0.65)] whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Prescribe</span>
          </button>
        </div>
      </div>

      {/* Expandable Liquid "Connect Patient" Care Code Drawer */}
      <div className="liquid-collapse" data-open={connectOpen ? 'true' : 'false'}>
        <div>
          <section className="glass-surface rounded-3xl p-4 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-[#0F172A]">
                  Connect with a Patient
                </h2>
                <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
                  Paste or type their Care Code (spaces or lowercase are fine).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConnectOpen(false)}
                className="text-xs font-semibold text-[#64748B] hover:text-[#0F172A] px-2 py-1 rounded-lg cursor-pointer"
              >
                Hide
              </button>
            </div>

            <form onSubmit={handleVerifyCareCode} className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#94A3B8] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  value={careCodeInput}
                  onChange={(e) => {
                    setCareCodeInput(e.target.value.toUpperCase());
                    if (foundPatient) setFoundPatient(null);
                    if (lookupError) setLookupError(null);
                  }}
                  placeholder="CRX-XXXXXX"
                  aria-label="Patient Care Code"
                  className="w-full h-12 pl-11 pr-4 rounded-2xl bg-white/90 border border-[#CBD5E1]/90 font-mono text-base sm:text-sm text-[#0F172A] uppercase tracking-wider focus:border-[#0F766E] focus:ring-4 focus:ring-[#0F766E]/10 focus:outline-none transition-all"
                />
              </div>
              <button
                type="submit"
                disabled={lookingUp}
                className="liquid-press h-12 px-5 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 text-white text-sm font-semibold whitespace-nowrap cursor-pointer"
              >
                <span>{lookingUp ? 'Checking...' : 'Find Patient'}</span>
              </button>
            </form>

            {lookupError && (
              <p
                role="alert"
                className="text-xs sm:text-sm text-[#B91C1C] bg-red-50/90 border border-red-200/70 rounded-2xl px-4 py-2.5"
              >
                {lookupError}
              </p>
            )}

            {foundPatient && (
              <div className="rounded-2xl bg-[#F0FDFA]/90 border border-[#99F6E4] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-[#0F766E]/12 text-[#0F766E] flex items-center justify-center shrink-0">
                    <UserCheck className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F172A] truncate">
                      {foundPatient.patientName}
                    </p>
                    <p className="font-mono text-xs text-[#0F766E]">{foundPatient.careCode}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onGoToIssue(foundPatient)}
                  className="liquid-press h-11 px-4 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-semibold whitespace-nowrap cursor-pointer"
                >
                  <span>Issue Prescription</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Minimal 3-Metric Liquid Glass Strip */}
      <div className="glass-surface rounded-3xl grid grid-cols-3 divide-x divide-[#0F172A]/6">
        <button
          type="button"
          onClick={onGoToPrescriptions}
          className="liquid-press p-4 sm:p-6 text-left hover:bg-white/40 rounded-l-3xl cursor-pointer"
        >
          <p className="text-[11px] sm:text-xs font-medium text-[#64748B]">Active</p>
          <p className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A] mt-0.5 tabular-nums">
            {stats.activeCount}
          </p>
        </button>

        <div className="p-4 sm:p-6 text-left">
          <p className="text-[11px] sm:text-xs font-medium text-[#64748B]">Adherence</p>
          <p className="font-display text-2xl sm:text-3xl font-bold text-[#0F766E] mt-0.5 tabular-nums">
            {stats.avgAdherence === null ? '—' : `${stats.avgAdherence}%`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (flaggedRx.length > 0) setMissedOpen(true);
            else if (pendingRefills.length > 0) setRefillsOpen(true);
            else setMoreOpen((prev) => !prev);
          }}
          className="liquid-press p-4 sm:p-6 text-left hover:bg-white/40 rounded-r-3xl cursor-pointer"
        >
          <p className="text-[11px] sm:text-xs font-medium text-[#64748B]">Alerts</p>
          <p
            className={`font-display text-2xl sm:text-3xl font-bold mt-0.5 tabular-nums ${
              attentionCount > 0 ? 'text-[#B45309]' : 'text-[#15803D]'
            }`}
          >
            {attentionCount}
          </p>
        </button>
      </div>

      {/* Expandable Sections (Apple Progressive Disclosure) */}
      <div className="space-y-3">
        {/* 1. Missed Doses */}
        <section className="glass-surface rounded-3xl overflow-hidden">
          <button
            type="button"
            onClick={() => setMissedOpen((prev) => !prev)}
            aria-expanded={missedOpen}
            className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-white/40 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 ${
                  flaggedRx.length > 0
                    ? 'bg-red-500/10 text-[#DC2626]'
                    : 'bg-[#15803D]/10 text-[#15803D]'
                }`}
              >
                {flaggedRx.length > 0 ? (
                  <AlertCircle className="w-4.5 h-4.5" />
                ) : (
                  <CheckCircle2 className="w-4.5 h-4.5" />
                )}
              </div>
              <div className="min-w-0">
                <p className="font-display text-sm sm:text-base font-semibold text-[#0F172A]">
                  Missed-Dose Follow-Up
                </p>
                <p className="text-xs text-[#64748B] truncate">
                  {flaggedRx.length === 0
                    ? 'All patients are on track'
                    : `${flaggedRx.length} active ${flaggedRx.length === 1 ? 'script needs' : 'scripts need'} attention`}
                </p>
              </div>
            </div>
            <ChevronDown
              className={`w-4.5 h-4.5 text-[#64748B] shrink-0 transition-transform duration-300 ${
                missedOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          <div className="liquid-collapse" data-open={missedOpen ? 'true' : 'false'}>
            <div>
              <div className="border-t border-[#0F172A]/6">
                {flaggedRx.length === 0 ? (
                  <p className="px-5 py-5 text-sm text-[#64748B]">
                    No active prescriptions have missed doses logged right now.
                  </p>
                ) : (
                  <div className="divide-y divide-[#0F172A]/6">
                    {flaggedRx.map((rx) => {
                      const adherence = getAdherencePercent(rx.dosesTaken, rx.dosesMissed);
                      return (
                        <div
                          key={rx.rxId}
                          className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#0F172A] truncate">
                              {rx.medicationName} · {rx.patientName}
                            </p>
                            <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
                              <span className="text-[#B91C1C] font-medium">
                                {rx.dosesMissed} missed
                              </span>{' '}
                              · {adherence === null ? '—' : `${adherence}%`} · ends{' '}
                              {formatShortDate(rx.endDate)}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => onCallPatient(rx)}
                              className="liquid-press flex-1 sm:flex-none h-9 px-3.5 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[#15803D] bg-[#DCFCE7]/90 hover:bg-[#BBF7D0] rounded-full whitespace-nowrap cursor-pointer"
                            >
                              <Phone className="w-3.5 h-3.5" />
                              <span>Call</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenMessages(rx)}
                              className="liquid-press flex-1 sm:flex-none h-9 px-3.5 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[#0F766E] bg-[#CCFBF1]/70 hover:bg-[#99F6E4]/80 rounded-full whitespace-nowrap cursor-pointer"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span>Message</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 2. Pending Refills */}
        <section className="glass-surface rounded-3xl overflow-hidden">
          <button
            type="button"
            onClick={() => setRefillsOpen((prev) => !prev)}
            aria-expanded={refillsOpen}
            className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-white/40 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 ${
                  pendingRefills.length > 0
                    ? 'bg-amber-500/12 text-[#B45309]'
                    : 'bg-[#0F766E]/10 text-[#0F766E]'
                }`}
              >
                <RefreshCw className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <p className="font-display text-sm sm:text-base font-semibold text-[#0F172A]">
                  Refill Requests
                </p>
                <p className="text-xs text-[#64748B] truncate">
                  {pendingRefills.length === 0
                    ? 'No pending refills'
                    : `${pendingRefills.length} awaiting your approval`}
                </p>
              </div>
            </div>
            <ChevronDown
              className={`w-4.5 h-4.5 text-[#64748B] shrink-0 transition-transform duration-300 ${
                refillsOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          <div className="liquid-collapse" data-open={refillsOpen ? 'true' : 'false'}>
            <div>
              <div className="border-t border-[#0F172A]/6">
                {pendingRefills.length === 0 ? (
                  <p className="px-5 py-5 text-sm text-[#64748B]">
                    New patient refill requests will appear here live.
                  </p>
                ) : (
                  <div className="divide-y divide-[#0F172A]/6">
                    {pendingRefills.map((req) => (
                      <div
                        key={req.reqId}
                        className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#0F172A] truncate">
                            {req.medicationName} · {req.patientName}
                          </p>
                          <p className="text-xs text-[#64748B] font-mono mt-0.5 truncate">
                            {req.rxNumber}
                            {req.patientNote ? (
                              <span className="font-sans"> · &ldquo;{req.patientNote}&rdquo;</span>
                            ) : null}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={onGoToRefills}
                          className="liquid-press w-full sm:w-auto h-9 px-4 text-xs font-semibold text-[#0F172A] bg-white/90 border border-[#CBD5E1] hover:bg-white rounded-full whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Review
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 3. Expandable "More tools & stats" */}
        <section className="glass-surface rounded-3xl overflow-hidden">
          <button
            type="button"
            onClick={() => setMoreOpen((prev) => !prev)}
            aria-expanded={moreOpen}
            className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-white/40 transition-colors cursor-pointer"
          >
            <div>
              <p className="font-display text-sm sm:text-base font-semibold text-[#0F172A]">
                More Tools &amp; Summary
              </p>
              <p className="text-xs text-[#64748B]">
                {stats.uniquePatients} {stats.uniquePatients === 1 ? 'patient' : 'patients'} ·{' '}
                {stats.totalMissed} missed total
              </p>
            </div>
            <ChevronDown
              className={`w-4.5 h-4.5 text-[#64748B] shrink-0 transition-transform duration-300 ${
                moreOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          <div className="liquid-collapse" data-open={moreOpen ? 'true' : 'false'}>
            <div>
              <div className="px-5 pb-5 pt-2 border-t border-[#0F172A]/6 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={onGoToPrescriptions}
                  className="liquid-press h-12 px-4 rounded-2xl bg-white/80 hover:bg-white border border-[#E2E8F0] flex items-center justify-between text-sm font-semibold text-[#0F172A] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <ClipboardList className="w-4 h-4 text-[#0F766E]" />
                    <span>All Prescriptions</span>
                  </span>
                  <ArrowRight className="w-4 h-4 text-[#94A3B8]" />
                </button>
                <button
                  type="button"
                  onClick={onGoToRefills}
                  className="liquid-press h-12 px-4 rounded-2xl bg-white/80 hover:bg-white border border-[#E2E8F0] flex items-center justify-between text-sm font-semibold text-[#0F172A] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <RefreshCw className="w-4 h-4 text-[#0F766E]" />
                    <span>Refill Queue</span>
                  </span>
                  <ArrowRight className="w-4 h-4 text-[#94A3B8]" />
                </button>
                <button
                  type="button"
                  onClick={onGoToMessages}
                  className="liquid-press h-12 px-4 rounded-2xl bg-white/80 hover:bg-white border border-[#E2E8F0] flex items-center justify-between text-sm font-semibold text-[#0F172A] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-[#0F766E]" />
                    <span>Messages</span>
                  </span>
                  <ArrowRight className="w-4 h-4 text-[#94A3B8]" />
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
