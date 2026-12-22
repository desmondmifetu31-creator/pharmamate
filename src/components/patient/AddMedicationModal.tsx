import { type FormEvent, useEffect, useState } from 'react';
import { Clock, Plus, Trash2, X } from 'lucide-react';
import {
  FIELD_LIMITS,
  type FoodInstruction,
} from '../../types/medication';
import { formatTimeDisplay } from '../../lib/schedule';
import type { AddSelfMedicationInput } from '../../lib/dataService';

interface AddMedicationModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (input: AddSelfMedicationInput) => Promise<void>;
}

const FOOD_OPTIONS: { value: FoodInstruction; label: string }[] = [
  { value: 'anytime', label: 'Anytime' },
  { value: 'with_food', label: 'With food' },
  { value: 'empty_stomach', label: 'Before food' },
  { value: 'before_bed', label: 'Before bed' },
];

const SUGGESTED_TIMES = ['08:00', '14:00', '20:00', '22:00'];

export function AddMedicationModal({
  open,
  onClose,
  onSubmit,
}: AddMedicationModalProps) {
  const [medicationName, setMedicationName] = useState('');
  const [dosage, setDosage] = useState('');
  const [times, setTimes] = useState<string[]>(['08:00']);
  const [withFood, setWithFood] = useState<FoodInstruction>('anytime');
  const [durationDays, setDurationDays] = useState('30');
  const [instructions, setInstructions] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, saving, onClose]);

  if (!open) return null;

  const resetForm = () => {
    setMedicationName('');
    setDosage('');
    setTimes(['08:00']);
    setWithFood('anytime');
    setDurationDays('30');
    setInstructions('');
    setError(null);
  };

  const handleClose = () => {
    if (saving) return;
    resetForm();
    onClose();
  };

  const handleTimeChange = (index: number, value: string) => {
    setTimes((prev) => prev.map((t, i) => (i === index ? value : t)));
  };

  const handleAddTime = () => {
    if (times.length >= FIELD_LIMITS.timesMax) return;
    const next = SUGGESTED_TIMES.find((candidate) => !times.includes(candidate)) ?? '12:00';
    setTimes((prev) => [...prev, next]);
  };

  const handleRemoveTime = (index: number) => {
    if (times.length <= 1) return;
    setTimes((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const cleanName = medicationName.trim();
    if (!cleanName) {
      setError('Please enter the name of your medicine.');
      return;
    }

    const validTimes = Array.from(
      new Set(times.map((t) => t.trim()).filter((t) => /^\d{2}:\d{2}$/.test(t))),
    ).sort();

    if (validTimes.length === 0) {
      setError('Please choose at least one prescribed time.');
      return;
    }

    const parsedDuration = Math.min(
      FIELD_LIMITS.durationMax,
      Math.max(FIELD_LIMITS.durationMin, Number.parseInt(durationDays, 10) || 30),
    );

    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        medicationName: cleanName,
        dosage: dosage.trim(),
        timesOfDay: validTimes,
        withFood,
        durationDays: parsedDuration,
        instructions: instructions.trim(),
      });
      resetForm();
      onClose();
    } catch (err) {
      console.error('Failed to add medication:', err);
      setError('Could not save your medicine right now. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0F172A]/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-med-title"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-lg max-h-[92dvh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl border-2 border-[#E2E8F0] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 bg-white px-5 py-4 sm:px-6 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
          <div>
            <h2 id="add-med-title" className="font-display text-xl sm:text-2xl font-bold text-[#0F172A]">
              Add a Medicine
            </h2>
            <p className="text-xs sm:text-sm text-[#64748B]">
              Enter your medicine name and prescribed time.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close"
            className="h-10 w-10 rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#334155] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-6 space-y-5">
          {/* Medicine Name */}
          <div className="space-y-1.5">
            <label htmlFor="med-name" className="block text-sm font-bold text-[#0F172A]">
              Medicine name *
            </label>
            <input
              id="med-name"
              type="text"
              required
              autoFocus
              maxLength={FIELD_LIMITS.medicationNameMax}
              value={medicationName}
              onChange={(e) => setMedicationName(e.target.value)}
              placeholder="e.g., Paracetamol, Amlodipine, Metformin"
              className="w-full h-12 px-4 rounded-2xl border-2 border-[#CBD5E1] bg-white text-base text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:outline-none"
            />
          </div>

          {/* Prescribed Times */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-sm font-bold text-[#0F172A] inline-flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-[#0F766E]" />
                <span>Prescribed time(s) *</span>
              </label>
              <span className="text-xs text-[#64748B]">
                {times.length} of {FIELD_LIMITS.timesMax} max
              </span>
            </div>

            <div className="space-y-2">
              {times.map((timeVal, index) => (
                <div key={`time-${index}`} className="flex items-center gap-2.5">
                  <input
                    type="time"
                    required
                    aria-label={`Prescribed time ${index + 1}`}
                    value={timeVal}
                    onChange={(e) => handleTimeChange(index, e.target.value)}
                    className="flex-1 h-12 px-4 rounded-2xl border-2 border-[#CBD5E1] bg-white text-base font-mono text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                  />
                  <span className="text-sm font-semibold text-[#0F766E] w-20 text-right tabular-nums shrink-0">
                    {/^\d{2}:\d{2}$/.test(timeVal) ? formatTimeDisplay(timeVal) : ''}
                  </span>
                  {times.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveTime(index)}
                      aria-label={`Remove time ${index + 1}`}
                      className="h-11 w-11 rounded-xl border-2 border-[#E2E8F0] hover:bg-red-50 hover:border-red-200 hover:text-[#B91C1C] text-[#64748B] flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {times.length < FIELD_LIMITS.timesMax && (
              <button
                type="button"
                onClick={handleAddTime}
                className="h-10 px-3.5 inline-flex items-center gap-1.5 rounded-xl bg-[#F0FDFA] border border-[#99F6E4] hover:bg-[#CCFBF1] text-[#0F766E] text-sm font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add another time</span>
              </button>
            )}
          </div>

          {/* Optional Dosage & Duration */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="med-dosage" className="block text-sm font-bold text-[#0F172A]">
                Dose / strength <span className="font-normal text-[#64748B]">(optional)</span>
              </label>
              <input
                id="med-dosage"
                type="text"
                maxLength={FIELD_LIMITS.dosageMax}
                value={dosage}
                onChange={(e) => setDosage(e.target.value)}
                placeholder="e.g., 500 mg or 1 tablet"
                className="w-full h-12 px-4 rounded-2xl border-2 border-[#CBD5E1] bg-white text-base text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="med-duration" className="block text-sm font-bold text-[#0F172A]">
                For how many days?
              </label>
              <input
                id="med-duration"
                type="number"
                inputMode="numeric"
                min={FIELD_LIMITS.durationMin}
                max={FIELD_LIMITS.durationMax}
                value={durationDays}
                onChange={(e) => setDurationDays(e.target.value)}
                className="w-full h-12 px-4 rounded-2xl border-2 border-[#CBD5E1] bg-white text-base tabular-nums text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
              />
            </div>
          </div>

          {/* Food timing */}
          <div className="space-y-2">
            <p className="text-sm font-bold text-[#0F172A]">When should you take it?</p>
            <div className="grid grid-cols-2 gap-2">
              {FOOD_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setWithFood(opt.value)}
                  className={`h-11 px-3 rounded-xl border-2 text-sm font-semibold transition-colors cursor-pointer ${
                    withFood === opt.value
                      ? 'bg-[#DCFCE7] border-[#86EFAC] text-[#15803D]'
                      : 'bg-white border-[#E2E8F0] text-[#475569] hover:border-[#CBD5E1]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Optional instructions */}
          <div className="space-y-1.5">
            <label htmlFor="med-notes" className="block text-sm font-bold text-[#0F172A]">
              Notes <span className="font-normal text-[#64748B]">(optional)</span>
            </label>
            <textarea
              id="med-notes"
              rows={2}
              maxLength={FIELD_LIMITS.instructionsMax}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="e.g., Swallow with a full glass of water"
              className="w-full p-3.5 rounded-2xl border-2 border-[#CBD5E1] bg-white text-base text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F766E] focus:outline-none resize-none"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="text-sm font-medium text-[#B91C1C] bg-red-50 border border-red-200 rounded-xl px-4 py-2.5"
            >
              {error}
            </p>
          )}

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleClose}
              disabled={saving}
              className="h-12 px-5 rounded-2xl bg-white border-2 border-[#CBD5E1] text-[#334155] text-base font-semibold hover:bg-[#F8FAFC] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 h-12 px-6 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 text-white text-base font-bold transition-colors cursor-pointer"
            >
              <Plus className="w-5 h-5" />
              <span>{saving ? 'Saving...' : 'Save Medicine'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
