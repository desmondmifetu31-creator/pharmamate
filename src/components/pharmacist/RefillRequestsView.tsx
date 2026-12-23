import { useMemo, useState } from 'react';
import { Check, ChevronDown, XCircle } from 'lucide-react';
import { FIELD_LIMITS, type RefillRequest, type RefillStatus } from '../../types/medication';
import { resolveRefillRequestAtomic } from '../../lib/dataService';

interface RefillRequestsViewProps {
  requests: RefillRequest[];
  onResolved?: (message: string) => void;
}

export function RefillRequestsView({ requests, onResolved }: RefillRequestsViewProps) {
  const [filter, setFilter] = useState<'all' | RefillStatus>('pending');
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [noteOpenId, setNoteOpenId] = useState<string | null>(null);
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
      onResolved?.(
        decision === 'approved'
          ? `Approved refill for ${req.medicationName} (${req.patientName}).`
          : `Declined refill for ${req.medicationName} (${req.patientName}).`,
      );
    } catch (err) {
      const detail = err instanceof Error && err.message ? err.message : '';
      setError(
        detail
          ? `Could not update refill request: ${detail}`
          : 'Unable to process this refill request right now. Please try again.',
      );
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-4 max-w-4xl mx-auto">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
          Refills
        </h1>
        <p className="text-sm text-[#64748B] mt-0.5">
          Approve or decline requests in one tap.
        </p>
      </div>

      <div className="inline-flex items-center gap-1 p-1 glass-pill rounded-full overflow-x-auto max-w-full">
        {(['pending', 'approved', 'declined', 'all'] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`liquid-press px-3.5 py-1.5 text-xs font-semibold rounded-full capitalize whitespace-nowrap cursor-pointer ${
              filter === key ? 'bg-[#0F172A] text-white' : 'text-[#475569] hover:text-[#0F172A]'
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
        <div className="glass-surface rounded-3xl p-10 text-center">
          <p className="text-sm font-semibold text-[#0F172A]">
            No {filter === 'all' ? '' : filter} refill requests
          </p>
          <p className="text-xs text-[#64748B] mt-1">
            New requests from patients appear here in real time.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((req) => {
            const noteExpanded = noteOpenId === req.reqId;
            return (
              <article key={req.reqId} className="glass-surface rounded-3xl p-5 space-y-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-xs text-[#64748B]">
                      {req.rxNumber} ·{' '}
                      <span
                        className={`font-sans font-semibold capitalize ${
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
                    <p className="text-xs text-[#64748B] mt-0.5">{req.patientName}</p>
                  </div>
                  {req.createdAt && (
                    <span className="text-xs font-mono text-[#64748B] tabular-nums shrink-0">
                      {req.createdAt.toDate().toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </span>
                  )}
                </div>

                {req.patientNote && (
                  <p className="text-sm text-[#475569] bg-white/70 border border-[#E2E8F0] rounded-2xl px-4 py-2.5">
                    &ldquo;{req.patientNote}&rdquo;
                  </p>
                )}

                {req.status === 'pending' ? (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={processingId === req.reqId}
                        onClick={() => handleDecision(req, 'approved')}
                        className="liquid-press flex-1 sm:flex-none h-10 px-4 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 rounded-full whitespace-nowrap cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{processingId === req.reqId ? 'Saving...' : 'Approve'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={processingId === req.reqId}
                        onClick={() => handleDecision(req, 'declined')}
                        className="liquid-press flex-1 sm:flex-none h-10 px-4 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[#B91C1C] bg-white/90 border border-red-200 hover:bg-red-50 disabled:opacity-60 rounded-full whitespace-nowrap cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>{processingId === req.reqId ? 'Saving...' : 'Decline'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setNoteOpenId(noteExpanded ? null : req.reqId)}
                        aria-expanded={noteExpanded}
                        className="liquid-press h-10 px-3.5 inline-flex items-center gap-1 text-xs font-semibold text-[#475569] hover:text-[#0F172A] rounded-full cursor-pointer"
                      >
                        <span>Add note</span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 transition-transform duration-300 ${
                            noteExpanded ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                    </div>

                    <div className="liquid-collapse" data-open={noteExpanded ? 'true' : 'false'}>
                      <div>
                        <input
                          type="text"
                          maxLength={FIELD_LIMITS.refillNoteMax}
                          value={notesById[req.reqId] ?? ''}
                          onChange={(e) =>
                            setNotesById((prev) => ({ ...prev, [req.reqId]: e.target.value }))
                          }
                          placeholder="Optional note (e.g. Ready after 3 PM)"
                          className="w-full h-11 rounded-2xl bg-white/90 border border-[#CBD5E1] px-4 text-base sm:text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                ) : req.pharmacistNote ? (
                  <p className="text-xs text-[#475569]">
                    <span className="font-semibold text-[#0F172A]">Response:</span>{' '}
                    {req.pharmacistNote}
                  </p>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
