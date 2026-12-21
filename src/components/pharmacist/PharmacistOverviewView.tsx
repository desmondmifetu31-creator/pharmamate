import { useMemo } from 'react';
import { AlertCircle, ArrowRight, MessageSquare, Phone, Plus, RefreshCw } from 'lucide-react';
import { type Prescription, type RefillRequest } from '../../types/medication';
import { formatShortDate, getAdherencePercent } from '../../lib/schedule';

interface PharmacistOverviewViewProps {
  prescriptions: Prescription[];
  refillRequests: RefillRequest[];
  onGoToIssue: () => void;
  onGoToRefills: () => void;
  onGoToPrescriptions: () => void;
  onOpenMessages: (rx: Prescription) => void;
  onCallPatient: (rx: Prescription) => void;
}

export function PharmacistOverviewView({
  prescriptions,
  refillRequests,
  onGoToIssue,
  onGoToRefills,
  onGoToPrescriptions,
  onOpenMessages,
  onCallPatient,
}: PharmacistOverviewViewProps) {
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            Clinical Overview
          </h1>
          <p className="text-sm text-[#64748B] mt-0.5">
            Track issued prescriptions, missed-dose alerts, and pending refill approvals.
          </p>
        </div>

        <button
          type="button"
          onClick={onGoToIssue}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg transition-colors whitespace-nowrap self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Issue Prescription</span>
        </button>
      </div>

      {/* Hairline KPI Strip */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-[#E2E8F0]">
        <div className="p-4 sm:p-5">
          <p className="text-xs text-[#64748B]">Active Prescriptions</p>
          <p className="font-display text-2xl font-semibold text-[#0F172A] mt-1 tabular-nums">
            {stats.activeCount}
          </p>
          <p className="text-[11px] text-[#64748B] mt-1 tabular-nums">
            {stats.uniquePatients} {stats.uniquePatients === 1 ? 'patient' : 'patients'} linked
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-xs text-[#64748B]">Average Adherence</p>
          <p className="font-display text-2xl font-semibold text-[#0F766E] mt-1 tabular-nums">
            {stats.avgAdherence === null ? '—' : `${stats.avgAdherence}%`}
          </p>
          <p className="text-[11px] text-[#64748B] mt-1">Across logged doses</p>
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-xs text-[#64748B]">Missed Doses Logged</p>
          <p
            className={`font-display text-2xl font-semibold mt-1 tabular-nums ${
              stats.totalMissed > 0 ? 'text-[#B91C1C]' : 'text-[#0F172A]'
            }`}
          >
            {stats.totalMissed}
          </p>
          <p className="text-[11px] text-[#64748B] mt-1">
            {flaggedRx.length} active {flaggedRx.length === 1 ? 'script' : 'scripts'} flagged
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-xs text-[#64748B]">Pending Refills</p>
          <p
            className={`font-display text-2xl font-semibold mt-1 tabular-nums ${
              stats.pendingRefills > 0 ? 'text-[#B45309]' : 'text-[#0F172A]'
            }`}
          >
            {stats.pendingRefills}
          </p>
          <p className="text-[11px] text-[#64748B] mt-1">Awaiting review</p>
        </div>
      </div>

      {/* Action Queues */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-[#0F172A] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[#DC2626]" />
              <span>Missed-Dose Follow-Up</span>
            </h2>
            <button
              type="button"
              onClick={onGoToPrescriptions}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E] hover:underline cursor-pointer"
            >
              <span>View all</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {flaggedRx.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#64748B]">
              No active prescriptions currently have missed doses logged.
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {flaggedRx.map((rx) => {
                const adherence = getAdherencePercent(rx.dosesTaken, rx.dosesMissed);
                return (
                  <div
                    key={rx.rxId}
                    className="px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FCFDFE]"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#0F172A] truncate">
                        {rx.medicationName} · {rx.patientName}
                      </p>
                      <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
                        <span className="text-[#B91C1C] font-medium">
                          {rx.dosesMissed} missed
                        </span>{' '}
                        · {adherence === null ? '—' : `${adherence}% adherence`} · ends{' '}
                        {formatShortDate(rx.endDate)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onCallPatient(rx)}
                        className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 text-xs font-medium text-[#15803D] bg-[#DCFCE7] hover:bg-[#BBF7D0] rounded-lg whitespace-nowrap cursor-pointer"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>Call</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenMessages(rx)}
                        className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 text-xs font-medium text-[#0F766E] bg-[#F0FDFA] hover:bg-[#CCFBF1] rounded-lg whitespace-nowrap cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Follow Up</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold text-[#0F172A] flex items-center gap-2">
              <RefreshCw className="w-4 h-4 text-[#0F766E]" />
              <span>Pending Refill Queue</span>
            </h2>
            <button
              type="button"
              onClick={onGoToRefills}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E] hover:underline cursor-pointer"
            >
              <span>Review queue</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {pendingRefills.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#64748B]">
              No pending refill requests right now.
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {pendingRefills.map((req) => (
                <div
                  key={req.reqId}
                  className="px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FCFDFE]"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#0F172A] truncate">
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
                    className="w-full sm:w-auto px-3 py-2 sm:py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#CBD5E1] hover:bg-[#F8FAFC] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Review
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
