import { useMemo, useState } from 'react';
import { Check, ChevronDown, Copy, Edit3, MessageSquare, Phone, Plus, Search, Share2, SlidersHorizontal, X } from 'lucide-react';
import {
  FIELD_LIMITS,
  type Prescription,
  type PrescriptionStatus,
} from '../../types/medication';
import {
  FREQUENCY_META,
  formatShortDate,
  getAdherencePercent,
} from '../../lib/schedule';
import { updatePrescription } from '../../lib/dataService';

interface PrescriptionsTableViewProps {
  prescriptions: Prescription[];
  onOpenMessages: (rx: Prescription) => void;
  onCallPatient: (rx: Prescription) => void;
  onGoToIssue: () => void;
}

const STATUS_STYLE: Record<PrescriptionStatus, { label: string; textClass: string }> = {
  active: { label: 'Active', textClass: 'text-[#15803D]' },
  paused: { label: 'Paused', textClass: 'text-[#B45309]' },
  completed: { label: 'Completed', textClass: 'text-[#475569]' },
  discontinued: { label: 'Discontinued', textClass: 'text-[#B91C1C]' },
};

export function PrescriptionsTableView({
  prescriptions,
  onOpenMessages,
  onCallPatient,
  onGoToIssue,
}: PrescriptionsTableViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PrescriptionStatus>('all');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [editingRx, setEditingRx] = useState<Prescription | null>(null);
  const [editInstructions, setEditInstructions] = useState('');
  const [editWarnings, setEditWarnings] = useState('');
  const [editStatus, setEditStatus] = useState<PrescriptionStatus>('active');
  const [editRefills, setEditRefills] = useState(0);
  const [editPharmacistPhone, setEditPharmacistPhone] = useState('');
  const [editPatientPhone, setEditPatientPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return prescriptions.filter((rx) => {
      if (statusFilter !== 'all' && rx.status !== statusFilter) return false;
      if (!q) return true;
      return (
        rx.medicationName.toLowerCase().includes(q) ||
        rx.patientName.toLowerCase().includes(q) ||
        rx.rxNumber.toLowerCase().includes(q) ||
        rx.patientCareCode.toLowerCase().includes(q)
      );
    });
  }, [prescriptions, search, statusFilter]);

  const buildRxSummary = (rx: Prescription): string => {
    const freqLabel = FREQUENCY_META[rx.frequency].label;
    const lines = [
      `Pharmamate Prescription (${rx.rxNumber})`,
      `Patient: ${rx.patientName} (${rx.patientCareCode})`,
      `Medicine: ${rx.medicationName} — ${rx.dosage}`,
      `Schedule: ${freqLabel}${rx.timesOfDay.length ? ` (${rx.timesOfDay.join(', ')})` : ''}`,
      rx.instructions ? `Instructions: ${rx.instructions}` : '',
      rx.warnings ? `Warnings: ${rx.warnings}` : '',
      `Duration: ${formatShortDate(rx.startDate)} – ${formatShortDate(rx.endDate)}`,
      `Status: ${STATUS_STYLE[rx.status].label}`,
      '',
      'Manage reminders & ask Leticia in English or Twi: https://pharmamate-yon4.onrender.com',
    ];
    return lines.filter(Boolean).join('\n');
  };

  const handleCopySummary = async (rx: Prescription) => {
    try {
      await navigator.clipboard.writeText(buildRxSummary(rx));
      setCopiedId(rx.rxId);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === rx.rxId ? null : prev));
      }, 2000);
    } catch {
      setCopiedId(null);
    }
  };

  const openEdit = (rx: Prescription) => {
    setEditingRx(rx);
    setEditInstructions(rx.instructions);
    setEditWarnings(rx.warnings);
    setEditStatus(rx.status);
    setEditRefills(rx.refillsTotal);
    setEditPharmacistPhone(rx.pharmacistPhone ?? '');
    setEditPatientPhone(rx.patientPhone ?? '');
    setError(null);
  };

  const handleSave = async () => {
    if (!editingRx) return;
    setSaving(true);
    setError(null);
    try {
      await updatePrescription(editingRx.rxId, {
        instructions: editInstructions,
        warnings: editWarnings,
        status: editStatus,
        refillsTotal: Math.max(editingRx.refillsUsed, editRefills),
        pharmacistPhone: editPharmacistPhone.trim(),
        patientPhone: editPatientPhone.trim(),
      });
      setEditingRx(null);
    } catch {
      setError('Could not update prescription. Completed or discontinued scripts are locked.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 max-w-4xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
            Prescriptions
          </h1>
          <p className="text-sm text-[#64748B] mt-0.5">
            {filtered.length} {filtered.length === 1 ? 'record' : 'records'}
            {statusFilter !== 'all' ? ` · ${STATUS_STYLE[statusFilter].label}` : ''}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFiltersOpen((prev) => !prev)}
            aria-expanded={filtersOpen}
            className={`liquid-press h-10 px-3.5 inline-flex items-center gap-1.5 rounded-full text-xs font-semibold cursor-pointer ${
              filtersOpen || statusFilter !== 'all'
                ? 'bg-[#0F172A] text-white'
                : 'glass-pill text-[#0F172A] hover:bg-white'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Filter</span>
          </button>

          <button
            type="button"
            onClick={onGoToIssue}
            className="liquid-press h-10 px-4 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-full whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Prescribe</span>
          </button>
        </div>
      </div>

      {/* Expandable Search & Status Filter Bar */}
      <div className="liquid-collapse" data-open={filtersOpen ? 'true' : 'false'}>
        <div>
          <div className="glass-surface rounded-3xl p-4 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#94A3B8] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search patient, medicine, or Care Code"
                className="w-full h-11 rounded-2xl bg-white/90 border border-[#CBD5E1] pl-10 pr-4 text-base sm:text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(['all', 'active', 'paused', 'completed', 'discontinued'] as const).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  className={`liquid-press h-8 px-3 text-xs font-semibold rounded-full transition-colors whitespace-nowrap cursor-pointer ${
                    statusFilter === key
                      ? 'bg-[#0F766E] text-white'
                      : 'bg-white/80 text-[#475569] border border-[#E2E8F0] hover:bg-white'
                  }`}
                >
                  {key === 'all' ? 'All' : STATUS_STYLE[key].label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Clean Expandable Liquid List */}
      {filtered.length === 0 ? (
        <div className="glass-surface rounded-3xl p-10 text-center space-y-3">
          <p className="text-sm font-semibold text-[#0F172A]">No prescriptions found</p>
          <p className="text-xs text-[#64748B]">
            Connect a patient using their Care Code to issue your first digital prescription.
          </p>
          <button
            type="button"
            onClick={onGoToIssue}
            className="liquid-press h-10 px-5 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-full cursor-pointer"
          >
            New Prescription
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((rx) => {
            const adherence = getAdherencePercent(rx.dosesTaken, rx.dosesMissed);
            const refillsLeft = Math.max(0, rx.refillsTotal - rx.refillsUsed);
            const isLocked = rx.status === 'completed' || rx.status === 'discontinued';
            const isExpanded = expandedId === rx.rxId;

            return (
              <article key={rx.rxId} className="glass-surface rounded-3xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? null : rx.rxId)}
                  aria-expanded={isExpanded}
                  className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-white/40 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-display text-base font-semibold text-[#0F172A] truncate">
                        {rx.medicationName}{' '}
                        <span className="font-normal text-[#64748B] tabular-nums">{rx.dosage}</span>
                      </p>
                      <span className={`text-[11px] font-semibold ${STATUS_STYLE[rx.status].textClass}`}>
                        {STATUS_STYLE[rx.status].label}
                      </span>
                    </div>
                    <p className="text-xs text-[#64748B] mt-0.5 truncate">
                      {rx.patientName} · {FREQUENCY_META[rx.frequency].shortLabel} ·{' '}
                      {adherence === null ? 'No logs yet' : `${adherence}% adherence`}
                    </p>
                  </div>
                  <ChevronDown
                    className={`w-4.5 h-4.5 text-[#64748B] shrink-0 transition-transform duration-300 ${
                      isExpanded ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                <div className="liquid-collapse" data-open={isExpanded ? 'true' : 'false'}>
                  <div>
                    <div className="px-5 pb-4 pt-3 border-t border-[#0F172A]/6 space-y-3.5">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                        <div>
                          <p className="text-[#64748B]">Care Code</p>
                          <p className="font-mono font-medium text-[#0F172A] mt-0.5">{rx.patientCareCode}</p>
                        </div>
                        <div>
                          <p className="text-[#64748B]">Prescription #</p>
                          <p className="font-mono font-medium text-[#0F172A] mt-0.5">{rx.rxNumber}</p>
                        </div>
                        <div>
                          <p className="text-[#64748B]">Dates</p>
                          <p className="font-mono font-medium text-[#0F172A] mt-0.5">
                            {formatShortDate(rx.startDate)} – {formatShortDate(rx.endDate)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[#64748B]">Missed / Refills</p>
                          <p className="font-mono font-medium text-[#0F172A] mt-0.5 tabular-nums">
                            <span className={rx.dosesMissed > 0 ? 'text-[#B91C1C]' : ''}>
                              {rx.dosesMissed}
                            </span>{' '}
                            / {refillsLeft} left
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onCallPatient(rx)}
                          className="liquid-press flex-1 sm:flex-none h-10 px-4 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#DCFCE7] hover:bg-[#BBF7D0] text-[#15803D] text-xs font-semibold cursor-pointer"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>Call</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenMessages(rx)}
                          className="liquid-press flex-1 sm:flex-none h-10 px-4 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#CCFBF1]/80 hover:bg-[#99F6E4] text-[#0F766E] text-xs font-semibold cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>Message</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopySummary(rx)}
                          className="liquid-press h-10 px-4 inline-flex items-center justify-center gap-1.5 rounded-full bg-white/90 border border-[#CBD5E1] hover:bg-white text-[#334155] text-xs font-semibold cursor-pointer"
                        >
                          {copiedId === rx.rxId ? (
                            <Check className="w-3.5 h-3.5 text-[#15803D]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedId === rx.rxId ? 'Copied' : 'Copy Rx'}</span>
                        </button>
                        <a
                          href={`https://wa.me/?text=${encodeURIComponent(buildRxSummary(rx))}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="liquid-press h-10 px-4 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#F0FDFA] border border-[#99F6E4] hover:bg-[#CCFBF1] text-[#0F766E] text-xs font-semibold cursor-pointer"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          <span>WhatsApp</span>
                        </a>
                        {!isLocked && (
                          <button
                            type="button"
                            onClick={() => openEdit(rx)}
                            className="liquid-press h-10 px-4 inline-flex items-center justify-center gap-1.5 rounded-full bg-white/90 border border-[#CBD5E1] hover:bg-white text-[#334155] text-xs font-semibold cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Liquid Bottom-Sheet Edit Modal */}
      {editingRx && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div
            className="absolute inset-0 bg-[#0F172A]/40 backdrop-blur-xs"
            onClick={() => setEditingRx(null)}
            aria-hidden="true"
          />
          <div className="relative w-full max-w-lg max-h-[92dvh] overflow-y-auto bg-white/95 backdrop-blur-2xl border border-white rounded-t-3xl sm:rounded-3xl shadow-2xl">
            <div className="sticky top-0 z-10 bg-white/90 backdrop-blur-xl px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-mono text-xs text-[#64748B]">{editingRx.rxNumber}</p>
                <h2 className="font-display text-base font-semibold text-[#0F172A] truncate">
                  Update {editingRx.medicationName} ({editingRx.dosage})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditingRx(null)}
                aria-label="Close"
                className="w-9 h-9 inline-flex items-center justify-center text-[#475569] hover:bg-[#F1F5F9] rounded-full cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as PrescriptionStatus)}
                    className="w-full h-11 rounded-2xl border border-[#CBD5E1] bg-white px-3 text-base sm:text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                  >
                    <option value="active">Active</option>
                    <option value="paused">Paused</option>
                    <option value="completed">Completed (locks record)</option>
                    <option value="discontinued">Discontinued (locks record)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Total refills (min {editingRx.refillsUsed})
                  </label>
                  <input
                    type="number"
                    min={editingRx.refillsUsed}
                    max={12}
                    value={editRefills}
                    onChange={(e) =>
                      setEditRefills(
                        Math.max(editingRx.refillsUsed, Math.min(12, Number(e.target.value) || 0)),
                      )
                    }
                    className="w-full h-11 rounded-2xl border border-[#CBD5E1] px-3 text-base sm:text-sm font-mono text-[#0F172A] tabular-nums focus:border-[#0F766E] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Patient instructions
                </label>
                <textarea
                  rows={3}
                  maxLength={FIELD_LIMITS.instructionsMax}
                  value={editInstructions}
                  onChange={(e) => setEditInstructions(e.target.value)}
                  className="w-full rounded-2xl border border-[#CBD5E1] px-3.5 py-2.5 text-base sm:text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1">
                  Safety warnings
                </label>
                <textarea
                  rows={2}
                  maxLength={FIELD_LIMITS.warningsMax}
                  value={editWarnings}
                  onChange={(e) => setEditWarnings(e.target.value)}
                  className="w-full rounded-2xl border border-[#CBD5E1] px-3.5 py-2.5 text-base sm:text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Pharmacy phone
                  </label>
                  <input
                    type="tel"
                    maxLength={FIELD_LIMITS.phoneMax}
                    value={editPharmacistPhone}
                    onChange={(e) => setEditPharmacistPhone(e.target.value)}
                    placeholder="+233 30 255 0192"
                    className="w-full h-11 rounded-2xl border border-[#CBD5E1] px-3 text-base sm:text-sm font-mono text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1">
                    Patient phone
                  </label>
                  <input
                    type="tel"
                    maxLength={FIELD_LIMITS.phoneMax}
                    value={editPatientPhone}
                    onChange={(e) => setEditPatientPhone(e.target.value)}
                    placeholder="+233 24 000 0000"
                    className="w-full h-11 rounded-2xl border border-[#CBD5E1] px-3 text-base sm:text-sm font-mono text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                  />
                </div>
              </div>

              {error && <p className="text-xs text-[#B91C1C]">{error}</p>}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setEditingRx(null)}
                  className="h-11 px-4 text-sm font-medium text-[#475569] hover:text-[#0F172A] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving}
                  className="liquid-press h-11 px-5 text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 rounded-full cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
