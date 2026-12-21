import { useMemo, useState } from 'react';
import { Edit3, MessageSquare, Phone, Plus, Search, X } from 'lucide-react';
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
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            Issued Prescriptions
          </h1>
          <p className="text-sm text-[#64748B] mt-0.5">
            Monitor patient adherence, adjust instructions, and manage active treatments.
          </p>
        </div>

        <button
          type="button"
          onClick={onGoToIssue}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg transition-colors whitespace-nowrap self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>New Prescription</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg overflow-x-auto max-w-full">
          {(['all', 'active', 'paused', 'completed', 'discontinued'] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === key ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
              }`}
            >
              {key === 'all' ? 'All' : STATUS_STYLE[key].label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search patient, drug, or Rx #"
            className="w-full rounded-lg border border-[#CBD5E1] bg-white pl-9 pr-3 py-2 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
          />
        </div>
      </div>

      {/* Data Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-[#0F172A]">No prescriptions found</p>
            <p className="text-xs text-[#64748B] mt-1 mb-4">
              Issue a digital prescription to populate this directory.
            </p>
            <button
              type="button"
              onClick={onGoToIssue}
              className="px-4 py-2 text-xs font-medium text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg transition-colors cursor-pointer"
            >
              Issue First Prescription
            </button>
          </div>
        ) : (
          <>
            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-[#E2E8F0]">
              {filtered.map((rx) => {
                const adherence = getAdherencePercent(rx.dosesTaken, rx.dosesMissed);
                const refillsLeft = Math.max(0, rx.refillsTotal - rx.refillsUsed);
                const isLocked = rx.status === 'completed' || rx.status === 'discontinued';
                return (
                  <div key={rx.rxId} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-base font-semibold text-[#0F172A] truncate">
                          {rx.medicationName}{' '}
                          <span className="font-normal text-[#475569] tabular-nums">{rx.dosage}</span>
                        </p>
                        <p className="text-xs text-[#64748B] truncate">
                          {rx.patientName} · <span className="font-mono">{rx.rxNumber}</span>
                        </p>
                      </div>
                      <span className={`text-xs font-semibold shrink-0 ${STATUS_STYLE[rx.status].textClass}`}>
                        {STATUS_STYLE[rx.status].label}
                      </span>
                    </div>
                    <p className="text-xs text-[#475569] tabular-nums">
                      {FREQUENCY_META[rx.frequency].shortLabel} · Adherence:{' '}
                      {adherence === null ? '—' : `${adherence}%`} · Missed: {rx.dosesMissed} ·
                      Refills: {refillsLeft}/{rx.refillsTotal}
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onCallPatient(rx)}
                        className="flex-1 h-10 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#DCFCE7] text-[#15803D] text-xs font-semibold cursor-pointer"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>Call</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenMessages(rx)}
                        className="flex-1 h-10 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#F0FDFA] text-[#0F766E] border border-[#99F6E4] text-xs font-semibold cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Message</span>
                      </button>
                      {!isLocked && (
                        <button
                          type="button"
                          onClick={() => openEdit(rx)}
                          aria-label={`Edit ${rx.medicationName}`}
                          className="h-10 w-10 inline-flex items-center justify-center rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] text-[#334155] shrink-0 cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Data Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-left text-xs font-medium text-[#64748B]">
                  <th className="py-2.5 px-5 whitespace-nowrap">Rx #</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Patient</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Medication</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Schedule</th>
                  <th className="py-2.5 px-4 whitespace-nowrap text-right">Adherence</th>
                  <th className="py-2.5 px-4 whitespace-nowrap text-right">Missed</th>
                  <th className="py-2.5 px-4 whitespace-nowrap text-right">Refills</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Status</th>
                  <th className="py-2.5 px-5 whitespace-nowrap text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filtered.map((rx) => {
                  const adherence = getAdherencePercent(rx.dosesTaken, rx.dosesMissed);
                  const refillsLeft = Math.max(0, rx.refillsTotal - rx.refillsUsed);
                  const isLocked = rx.status === 'completed' || rx.status === 'discontinued';

                  return (
                    <tr key={rx.rxId} className="hover:bg-[#FCFDFE]">
                      <td className="py-3 px-5 font-mono text-xs text-[#475569] whitespace-nowrap tabular-nums">
                        {rx.rxNumber}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="text-sm font-medium text-[#0F172A]">{rx.patientName}</p>
                        <p className="font-mono text-[11px] text-[#64748B]">{rx.patientCareCode}</p>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="text-sm font-medium text-[#0F172A]">
                          {rx.medicationName}{' '}
                          <span className="font-normal text-[#475569] tabular-nums">{rx.dosage}</span>
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          {formatShortDate(rx.startDate)} – {formatShortDate(rx.endDate)}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#475569] whitespace-nowrap">
                        {FREQUENCY_META[rx.frequency].shortLabel}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-right whitespace-nowrap tabular-nums">
                        <span
                          className={
                            adherence === null
                              ? 'text-[#64748B]'
                              : adherence >= 80
                                ? 'text-[#15803D] font-medium'
                                : adherence >= 50
                                  ? 'text-[#B45309] font-medium'
                                  : 'text-[#B91C1C] font-medium'
                          }
                        >
                          {adherence === null ? '—' : `${adherence}%`}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-right whitespace-nowrap tabular-nums">
                        <span
                          className={
                            rx.dosesMissed > 0 ? 'text-[#B91C1C] font-medium' : 'text-[#475569]'
                          }
                        >
                          {rx.dosesMissed}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-right text-[#475569] whitespace-nowrap tabular-nums">
                        {refillsLeft}/{rx.refillsTotal}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`text-xs font-medium ${STATUS_STYLE[rx.status].textClass}`}>
                          {STATUS_STYLE[rx.status].label}
                        </span>
                      </td>
                      <td className="py-3 px-5 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onCallPatient(rx)}
                            aria-label={`Call ${rx.patientName}`}
                            title={`Call ${rx.patientName}`}
                            className="p-1.5 text-[#15803D] hover:bg-[#DCFCE7] rounded-lg transition-colors cursor-pointer"
                          >
                            <Phone className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenMessages(rx)}
                            aria-label={`Message ${rx.patientName}`}
                            title={`Message ${rx.patientName}`}
                            className="p-1.5 text-[#475569] hover:text-[#0F766E] hover:bg-[#F0FDFA] rounded-lg transition-colors cursor-pointer"
                          >
                            <MessageSquare className="w-4 h-4" />
                          </button>
                          {!isLocked && (
                            <button
                              type="button"
                              onClick={() => openEdit(rx)}
                              aria-label={`Edit ${rx.medicationName}`}
                              title={`Edit ${rx.medicationName}`}
                              className="p-1.5 text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] rounded-lg transition-colors cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Edit Guidance & Status Modal */}
      {editingRx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-[#0F172A]/30"
            onClick={() => setEditingRx(null)}
            aria-hidden="true"
          />
          <div className="relative w-full max-w-lg max-h-[90dvh] overflow-y-auto bg-white border border-[#E2E8F0] rounded-xl">
            <div className="px-4 sm:px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-mono text-xs text-[#64748B]">{editingRx.rxNumber}</p>
                <h2 className="font-display text-base font-semibold text-[#0F172A] truncate">
                  Update {editingRx.medicationName} ({editingRx.dosage})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditingRx(null)}
                className="p-2 text-[#475569] hover:bg-[#F1F5F9] rounded-lg cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1.5">Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as PrescriptionStatus)}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                  >
                    <option value="active">Active</option>
                    <option value="paused">Paused</option>
                    <option value="completed">Completed (locks record)</option>
                    <option value="discontinued">Discontinued (locks record)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1.5">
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
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm font-mono text-[#0F172A] tabular-nums focus:border-[#0F766E] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Patient instructions
                </label>
                <textarea
                  rows={3}
                  maxLength={FIELD_LIMITS.instructionsMax}
                  value={editInstructions}
                  onChange={(e) => setEditInstructions(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Safety warnings
                </label>
                <textarea
                  rows={2}
                  maxLength={FIELD_LIMITS.warningsMax}
                  value={editWarnings}
                  onChange={(e) => setEditWarnings(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1.5">
                    Pharmacy phone
                  </label>
                  <input
                    type="tel"
                    maxLength={FIELD_LIMITS.phoneMax}
                    value={editPharmacistPhone}
                    onChange={(e) => setEditPharmacistPhone(e.target.value)}
                    placeholder="+233 30 255 0192"
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm font-mono text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155] mb-1.5">
                    Patient phone
                  </label>
                  <input
                    type="tel"
                    maxLength={FIELD_LIMITS.phoneMax}
                    value={editPatientPhone}
                    onChange={(e) => setEditPatientPhone(e.target.value)}
                    placeholder="+233 24 000 0000"
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm font-mono text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                  />
                </div>
              </div>

              {error && <p className="text-xs text-[#B91C1C]">{error}</p>}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setEditingRx(null)}
                  className="px-4 py-2 text-xs font-medium text-[#475569] hover:text-[#0F172A] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 rounded-lg cursor-pointer"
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
