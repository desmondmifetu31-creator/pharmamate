import { useMemo, useState } from 'react';
import { Check, XCircle } from 'lucide-react';
import { FIELD_LIMITS, type RefillRequest, type RefillStatus } from '../../types/medication';
import { resolveRefillRequestAtomic } from '../../lib/dataService';

interface RefillRequestsViewProps {
  requests: RefillRequest[];
}

export function RefillRequestsView({ requests }: RefillRequestsViewProps) {
  const [filter, setFilter] = useState<'all' | RefillStatus>('pending');
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    if (filter === 'all') return requests;
    return requests.filter((r) => r.status === filter);
  }, [requests, filter]);

  const handleDecision = async (req: RefillRequest, decision: 'approved' | 'declined') => {
    setProcessingId(req.reqId);
    setError(null);
    try {
      await resolveRefillRequestAtomic(req, decision, notesById[req.reqId] ?? '');
    } catch {
      setError('Unable to process this refill request. Verify remaining refills are available.');
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
          Refill Requests
        </h1>
        <p className="text-sm text-[#64748B] mt-0.5">
          Review patient refill requests. Approvals update remaining refills atomically.
        </p>
      </div>

      <div className="inline-flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg overflow-x-auto max-w-full">
        {(['pending', 'approved', 'declined', 'all'] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer ${
              filter === key ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
            }`}
          >
            {key}
          </button>
        ))}
      </div>

      {error && (
        <p className="text-sm text-[#B91C1C]" role="alert">
          {error}
        </p>
      )}

      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center">
          <p className="text-sm font-medium text-[#0F172A]">No {filter === 'all' ? '' : filter} refill requests</p>
          <p className="text-xs text-[#64748B] mt-1">
            When patients request refills on active prescriptions, they appear here in real time.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((req) => (
            <article
              key={req.reqId}
              className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-6 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-xs text-[#64748B]">
                    {req.rxNumber} ·{' '}
                    <span
                      className={`font-sans font-medium capitalize ${
                        req.status === 'approved'
                          ? 'text-[#15803D]'
                          : req.status === 'declined'
                            ? 'text-[#B91C1C]'
                            : 'text-[#B45309]'
                      }`}
                    >
                      {req.status}
                    </span>
                  </p>
                  <h2 className="font-display text-base font-semibold text-[#0F172A] mt-1">
                    {req.medicationName}
                  </h2>
                  <p className="text-xs text-[#64748B] mt-0.5">Requested by {req.patientName}</p>
                </div>
                {req.createdAt && (
                  <span className="text-xs font-mono text-[#64748B] tabular-nums">
                    {req.createdAt.toDate().toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                    })}
                  </span>
                )}
              </div>

              {req.patientNote && (
                <p className="text-sm text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-4 py-2.5">
                  &ldquo;{req.patientNote}&rdquo;
                </p>
              )}

              {req.status === 'pending' ? (
                <div className="flex flex-col sm:flex-row gap-3 pt-2">
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.refillNoteMax}
                    value={notesById[req.reqId] ?? ''}
                    onChange={(e) =>
                      setNotesById((prev) => ({ ...prev, [req.reqId]: e.target.value }))
                    }
                    placeholder="Optional pharmacist note (e.g. Ready for pickup after 3 PM)"
                    className="flex-1 rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                  />
                  <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
                    <button
                      type="button"
                      disabled={processingId === req.reqId}
                      onClick={() => handleDecision(req, 'approved')}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 text-xs font-medium text-white bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Approve Refill</span>
                    </button>
                    <button
                      type="button"
                      disabled={processingId === req.reqId}
                      onClick={() => handleDecision(req, 'declined')}
                      className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 text-xs font-medium text-[#B91C1C] bg-white border border-red-200 hover:bg-red-50 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Decline</span>
                    </button>
                  </div>
                </div>
              ) : req.pharmacistNote ? (
                <p className="text-xs text-[#475569]">
                  <span className="font-medium text-[#0F172A]">Response:</span> {req.pharmacistNote}
                </p>
              ) : null}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
