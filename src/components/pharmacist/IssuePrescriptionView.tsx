import { type FormEvent, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Search,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import {
  FIELD_LIMITS,
  PATTERNS,
  type DosageFrequency,
  type FoodInstruction,
  type MedicationForm,
  type UserProfile,
} from '../../types/medication';
import {
  FOOD_META,
  FORM_LABELS,
  FREQUENCY_META,
  MEDICATION_CATALOG,
  calculateEndDate,
  calculateTotalDoses,
  formatDateISO,
  formatShortDate,
  formatTimeDisplay,
  makeDisplayLabel,
} from '../../lib/schedule';
import { issuePrescription, lookupCareCode, normalizeCareCode } from '../../lib/dataService';
import type { ConnectedPatient } from './PharmacistOverviewView';

interface IssuePrescriptionViewProps {
  profile: UserProfile;
  initialPatient?: ConnectedPatient | null;
  onIssued: (rxId: string, medicationName: string, issuedToSelf: boolean) => void;
}

export function IssuePrescriptionView({
  profile,
  initialPatient,
  onIssued,
}: IssuePrescriptionViewProps) {
  const today = formatDateISO(new Date());

  const [careCodeInput, setCareCodeInput] = useState(initialPatient?.careCode ?? '');
  const [resolvedPatient, setResolvedPatient] = useState<ConnectedPatient>(
    initialPatient ?? {
      patientId: '',
      patientName: '',
      careCode: '',
    },
  );
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const [medicationName, setMedicationName] = useState('');
  const [genericName, setGenericName] = useState('');
  const [dosage, setDosage] = useState('');
  const [form, setForm] = useState<MedicationForm>('tablet');
  const [frequency, setFrequency] = useState<DosageFrequency>('twice_daily');
  const [timesOfDay, setTimesOfDay] = useState<string[]>(['08:00', '20:00']);
  const [durationDays, setDurationDays] = useState(14);
  const [startDate, setStartDate] = useState(today);
  const [withFood, setWithFood] = useState<FoodInstruction>('with_food');
  const [instructions, setInstructions] = useState('');
  const [warnings, setWarnings] = useState('');
  const [refillsTotal, setRefillsTotal] = useState(1);
  const [pharmacistPhone, setPharmacistPhone] = useState(profile.phoneNumber ?? '');
  const [patientPhone, setPatientPhone] = useState('');

  // Progressive disclosure toggles (Apple-simple default view)
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [moreOptionsOpen, setMoreOptionsOpen] = useState(false);
  const [guidanceOpen, setGuidanceOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (initialPatient) {
      setCareCodeInput(initialPatient.careCode);
      setResolvedPatient(initialPatient);
      setLookupError(null);
    }
  }, [initialPatient]);

  const preview = useMemo(() => {
    const endDate = calculateEndDate(startDate, durationDays);
    const totalDoses = calculateTotalDoses(frequency, timesOfDay.length, durationDays);
    return { endDate, totalDoses };
  }, [startDate, durationDays, frequency, timesOfDay.length]);

  const applyCatalogItem = (medName: string) => {
    const item = MEDICATION_CATALOG.find((m) => m.medicationName === medName);
    if (!item) return;
    setMedicationName(item.medicationName);
    setGenericName(item.genericName);
    setDosage(item.dosage);
    setForm(item.form);
    setFrequency(item.frequency);
    setTimesOfDay([...item.timesOfDay]);
    setDurationDays(item.durationDays);
    setWithFood(item.withFood);
    setInstructions(item.instructions);
    setWarnings(item.warnings);
    setRefillsTotal(item.refillsTotal);
    setFormError(null);
    setTemplatesOpen(false);
  };

  const handleFrequencyChange = (nextFreq: DosageFrequency) => {
    setFrequency(nextFreq);
    setTimesOfDay([...FREQUENCY_META[nextFreq].defaultTimes]);
  };

  const handleTimeChange = (idx: number, val: string) => {
    setTimesOfDay((prev) => prev.map((t, i) => (i === idx ? val : t)));
  };

  const handleLookup = async () => {
    const normalized = normalizeCareCode(careCodeInput);
    setLookupError(null);
    if (!normalized) {
      setLookupError('Enter a valid 6-character Care Code (like CRX-AB12CD or AB12CD).');
      return;
    }
    setLookingUp(true);
    try {
      const record = await lookupCareCode(normalized);
      if (!record) {
        setLookupError(
          `No patient found for ${normalized}. Have the patient open Pharmamate once to sync their Care Code, then retry.`,
        );
        setResolvedPatient({ patientId: '', patientName: '', careCode: '' });
      } else {
        setCareCodeInput(record.code);
        setResolvedPatient({
          patientId: record.patientId,
          patientName:
            record.patientId === profile.uid ? profile.displayName : record.displayLabel,
          careCode: record.code,
        });
      }
    } catch {
      setLookupError('Could not check Care Code right now. Please try again.');
    } finally {
      setLookingUp(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!resolvedPatient.patientId) {
      setFormError('Verify a Patient Care Code first.');
      return;
    }
    if (!medicationName.trim() || !dosage.trim()) {
      setFormError('Medication name and dosage are required.');
      return;
    }
    if (timesOfDay.some((t) => !PATTERNS.time.test(t))) {
      setFormError('Please select valid dosing times.');
      return;
    }

    setSubmitting(true);
    try {
      const rxId = await issuePrescription(profile, {
        patientId: resolvedPatient.patientId,
        patientName:
          resolvedPatient.patientName || makeDisplayLabel(resolvedPatient.careCode),
        patientCareCode: resolvedPatient.careCode,
        medicationName,
        genericName,
        dosage,
        form,
        frequency,
        timesOfDay,
        durationDays,
        startDate,
        withFood,
        instructions,
        warnings,
        refillsTotal,
        pharmacistPhone: pharmacistPhone.trim(),
        patientPhone: patientPhone.trim(),
      });
      onIssued(rxId, medicationName.trim(), resolvedPatient.patientId === profile.uid);
    } catch {
      setFormError('Unable to issue prescription. Check all fields and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const schedulePreviewBody = (
    <div className="space-y-4">
      <div className="space-y-0.5">
        <p className="font-display text-base font-semibold text-[#0F172A]">
          {medicationName || 'Medication Name'}{' '}
          <span className="font-normal text-[#475569] tabular-nums">{dosage || '—'}</span>
        </p>
        <p className="text-xs text-[#64748B]">
          {FORM_LABELS[form]} · {FOOD_META[withFood].label}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 py-3 border-y border-[#0F172A]/8 text-xs">
        <div>
          <p className="text-[#64748B]">Date range</p>
          <p className="font-mono font-medium text-[#0F172A] mt-0.5 tabular-nums">
            {formatShortDate(startDate)} – {formatShortDate(preview.endDate)}
          </p>
        </div>
        <div>
          <p className="text-[#64748B]">Total doses</p>
          <p className="font-mono font-medium text-[#0F172A] mt-0.5 tabular-nums">
            {preview.totalDoses} scheduled
          </p>
        </div>
        <div>
          <p className="text-[#64748B]">Frequency</p>
          <p className="font-medium text-[#0F172A] mt-0.5">{FREQUENCY_META[frequency].label}</p>
        </div>
        <div>
          <p className="text-[#64748B]">Refills</p>
          <p className="font-mono font-medium text-[#0F172A] mt-0.5 tabular-nums">
            {refillsTotal} authorized
          </p>
        </div>
      </div>

      <ul className="divide-y divide-[#0F172A]/8">
        {timesOfDay.map((time, idx) => (
          <li key={idx} className="py-2 flex items-center justify-between text-xs">
            <span className="font-mono font-medium text-[#0F172A] tabular-nums">
              {PATTERNS.time.test(time) ? formatTimeDisplay(time) : time}
            </span>
            <span className="text-[#64748B]">{FOOD_META[withFood].shortLabel}</span>
          </li>
        ))}
      </ul>

      {warnings && (
        <div className="text-xs text-[#78350F] bg-amber-50/90 border border-amber-200/80 rounded-2xl p-3 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
          <p className="leading-relaxed">{warnings}</p>
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-4 sm:space-y-5 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
            New Prescription
          </h1>
          <p className="text-sm text-[#64748B] mt-0.5">
            Verify the patient code, add the medicine, and send.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setTemplatesOpen((prev) => !prev)}
          aria-expanded={templatesOpen}
          className="liquid-press self-start sm:self-auto h-10 px-4 inline-flex items-center gap-1.5 rounded-full glass-pill text-xs font-semibold text-[#0F172A] hover:bg-white cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#0F766E]" />
          <span>Quick Templates</span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-[#64748B] transition-transform duration-300 ${
              templatesOpen ? 'rotate-180' : ''
            }`}
          />
        </button>
      </div>

      {/* Expandable Quick-Fill Templates */}
      <div className="liquid-collapse" data-open={templatesOpen ? 'true' : 'false'}>
        <div>
          <div className="glass-surface rounded-3xl p-4 flex flex-wrap items-center gap-2">
            {MEDICATION_CATALOG.map((item) => (
              <button
                key={item.medicationName}
                type="button"
                onClick={() => applyCatalogItem(item.medicationName)}
                className="liquid-press h-9 px-3.5 text-xs font-semibold text-[#0F172A] bg-white/90 border border-[#CBD5E1] hover:border-[#0F766E] hover:text-[#0F766E] rounded-full whitespace-nowrap cursor-pointer"
              >
                {item.medicationName}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <form onSubmit={handleSubmit} className="xl:col-span-8 space-y-4">
          {/* Core Card 1: Patient Care Code */}
          <section className="glass-surface rounded-3xl p-4 sm:p-6 space-y-3">
            <label htmlFor="care-code-input" className="block text-sm font-semibold text-[#0F172A]">
              Patient Care Code
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#94A3B8] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="care-code-input"
                  type="text"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  value={careCodeInput}
                  onChange={(e) => {
                    setCareCodeInput(e.target.value.toUpperCase());
                    if (lookupError) setLookupError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleLookup();
                    }
                  }}
                  placeholder="CRX-XXXXXX"
                  className="w-full h-12 rounded-2xl bg-white/90 border border-[#CBD5E1] pl-11 pr-4 text-base sm:text-sm font-mono text-[#0F172A] uppercase tracking-wider focus:border-[#0F766E] focus:ring-4 focus:ring-[#0F766E]/10 focus:outline-none transition-all"
                />
              </div>
              <button
                type="button"
                onClick={() => void handleLookup()}
                disabled={lookingUp}
                className="liquid-press h-12 px-5 inline-flex items-center justify-center gap-1.5 text-sm font-semibold text-[#0F172A] bg-white/90 border border-[#CBD5E1] hover:bg-white rounded-2xl whitespace-nowrap cursor-pointer"
              >
                <span>{lookingUp ? 'Checking...' : 'Verify Code'}</span>
              </button>
            </div>
            {lookupError && (
              <p className="text-xs text-[#B91C1C]" role="alert">
                {lookupError}
              </p>
            )}
            {resolvedPatient.patientId && !lookupError && (
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#15803D] bg-[#DCFCE7]/80 border border-[#86EFAC]/70 rounded-full px-3.5 py-1.5">
                <UserCheck className="w-3.5 h-3.5" />
                <span>
                  {resolvedPatient.patientName} ({resolvedPatient.careCode})
                </span>
              </div>
            )}
          </section>

          {/* Core Card 2: Essential Medicine & Schedule */}
          <section className="glass-surface rounded-3xl p-4 sm:p-6 space-y-4">
            <h2 className="text-sm font-semibold text-[#0F172A]">Medicine &amp; Timing</h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="sm:col-span-2">
                <label htmlFor="med-name" className="block text-xs font-medium text-[#475569] mb-1">
                  Medicine name
                </label>
                <input
                  id="med-name"
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.medicationNameMax}
                  value={medicationName}
                  onChange={(e) => setMedicationName(e.target.value)}
                  placeholder="e.g. Amoxicillin"
                  className="w-full h-11 rounded-2xl bg-white/90 border border-[#CBD5E1] px-3.5 text-base sm:text-sm text-[#0F172A] focus:border-[#0F766E] focus:ring-4 focus:ring-[#0F766E]/10 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="dosage" className="block text-xs font-medium text-[#475569] mb-1">
                  Strength
                </label>
                <input
                  id="dosage"
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.dosageMax}
                  value={dosage}
                  onChange={(e) => setDosage(e.target.value)}
                  placeholder="500 mg"
                  className="w-full h-11 rounded-2xl bg-white/90 border border-[#CBD5E1] px-3.5 text-base sm:text-sm text-[#0F172A] focus:border-[#0F766E] focus:ring-4 focus:ring-[#0F766E]/10 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="frequency" className="block text-xs font-medium text-[#475569] mb-1">
                  How often
                </label>
                <select
                  id="frequency"
                  value={frequency}
                  onChange={(e) => handleFrequencyChange(e.target.value as DosageFrequency)}
                  className="w-full h-11 rounded-2xl border border-[#CBD5E1] bg-white/90 px-3.5 text-base sm:text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                >
                  {(Object.keys(FREQUENCY_META) as DosageFrequency[]).map((key) => (
                    <option key={key} value={key}>
                      {FREQUENCY_META[key].label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="duration" className="block text-xs font-medium text-[#475569] mb-1">
                  Days
                </label>
                <input
                  id="duration"
                  type="number"
                  min={1}
                  max={365}
                  required
                  value={durationDays}
                  onChange={(e) =>
                    setDurationDays(Math.max(1, Math.min(365, Number(e.target.value) || 1)))
                  }
                  className="w-full h-11 rounded-2xl bg-white/90 border border-[#CBD5E1] px-3.5 text-base sm:text-sm font-mono text-[#0F172A] tabular-nums focus:border-[#0F766E] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-[#475569] mb-2">Daily reminder times</p>
              <div className="flex flex-wrap gap-2.5">
                {timesOfDay.map((t, idx) => (
                  <div key={idx} className="flex items-center gap-2 bg-white/80 border border-[#E2E8F0] rounded-2xl px-3 py-1.5">
                    <span className="text-[11px] font-medium text-[#64748B]">#{idx + 1}</span>
                    <input
                      type="time"
                      required
                      value={t}
                      onChange={(e) => handleTimeChange(idx, e.target.value)}
                      className="bg-transparent text-base sm:text-sm font-mono text-[#0F172A] focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Expandable: More Details (Phone, Form, Food, Start date, Refills) */}
          <section className="glass-surface rounded-3xl overflow-hidden">
            <button
              type="button"
              onClick={() => setMoreOptionsOpen((prev) => !prev)}
              aria-expanded={moreOptionsOpen}
              className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-white/40 transition-colors cursor-pointer"
            >
              <div>
                <p className="text-sm font-semibold text-[#0F172A]">More Details</p>
                <p className="text-xs text-[#64748B]">
                  {FORM_LABELS[form]} · {FOOD_META[withFood].shortLabel} · {refillsTotal} refills · Phones
                </p>
              </div>
              <ChevronDown
                className={`w-4.5 h-4.5 text-[#64748B] shrink-0 transition-transform duration-300 ${
                  moreOptionsOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            <div className="liquid-collapse" data-open={moreOptionsOpen ? 'true' : 'false'}>
              <div>
                <div className="px-5 pb-5 pt-3 border-t border-[#0F172A]/6 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label htmlFor="generic-name" className="block text-xs font-medium text-[#475569] mb-1">
                        Generic name
                      </label>
                      <input
                        id="generic-name"
                        type="text"
                        maxLength={FIELD_LIMITS.genericNameMax}
                        value={genericName}
                        onChange={(e) => setGenericName(e.target.value)}
                        placeholder="Optional"
                        className="w-full h-11 rounded-2xl bg-white/90 border border-[#CBD5E1] px-3.5 text-base sm:text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="form" className="block text-xs font-medium text-[#475569] mb-1">
                        Form
                      </label>
                      <select
                        id="form"
                        value={form}
                        onChange={(e) => setForm(e.target.value as MedicationForm)}
                        className="w-full h-11 rounded-2xl border border-[#CBD5E1] bg-white/90 px-3.5 text-base sm:text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                      >
                        {(Object.keys(FORM_LABELS) as MedicationForm[]).map((key) => (
                          <option key={key} value={key}>
                            {FORM_LABELS[key]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div>
                      <label htmlFor="with-food" className="block text-xs font-medium text-[#475569] mb-1">
                        Meal timing
                      </label>
                      <select
                        id="with-food"
                        value={withFood}
                        onChange={(e) => setWithFood(e.target.value as FoodInstruction)}
                        className="w-full h-11 rounded-2xl border border-[#CBD5E1] bg-white/90 px-3.5 text-base sm:text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                      >
                        {(Object.keys(FOOD_META) as FoodInstruction[]).map((key) => (
                          <option key={key} value={key}>
                            {FOOD_META[key].label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="start-date" className="block text-xs font-medium text-[#475569] mb-1">
                        Start date
                      </label>
                      <input
                        id="start-date"
                        type="date"
                        required
                        value={startDate}
                        onChange={(e) => setStartDate(e.target.value)}
                        className="w-full h-11 rounded-2xl bg-white/90 border border-[#CBD5E1] px-3.5 text-base sm:text-sm font-mono text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="refills" className="block text-xs font-medium text-[#475569] mb-1">
                        Refills
                      </label>
                      <input
                        id="refills"
                        type="number"
                        min={0}
                        max={12}
                        value={refillsTotal}
                        onChange={(e) =>
                          setRefillsTotal(Math.max(0, Math.min(12, Number(e.target.value) || 0)))
                        }
                        className="w-full h-11 rounded-2xl bg-white/90 border border-[#CBD5E1] px-3.5 text-base sm:text-sm font-mono text-[#0F172A] tabular-nums focus:border-[#0F766E] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label htmlFor="pharmacist-phone" className="block text-xs font-medium text-[#475569] mb-1">
                        Pharmacy callback phone
                      </label>
                      <input
                        id="pharmacist-phone"
                        type="tel"
                        maxLength={FIELD_LIMITS.phoneMax}
                        value={pharmacistPhone}
                        onChange={(e) => setPharmacistPhone(e.target.value)}
                        placeholder="+233 30 255 0192"
                        className="w-full h-11 rounded-2xl bg-white/90 border border-[#CBD5E1] px-3.5 text-base sm:text-sm font-mono text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="patient-phone" className="block text-xs font-medium text-[#475569] mb-1">
                        Patient phone
                      </label>
                      <input
                        id="patient-phone"
                        type="tel"
                        maxLength={FIELD_LIMITS.phoneMax}
                        value={patientPhone}
                        onChange={(e) => setPatientPhone(e.target.value)}
                        placeholder="Optional"
                        className="w-full h-11 rounded-2xl bg-white/90 border border-[#CBD5E1] px-3.5 text-base sm:text-sm font-mono text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Expandable: Patient Instructions & Warnings */}
          <section className="glass-surface rounded-3xl overflow-hidden">
            <button
              type="button"
              onClick={() => setGuidanceOpen((prev) => !prev)}
              aria-expanded={guidanceOpen}
              className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-white/40 transition-colors cursor-pointer"
            >
              <div>
                <p className="text-sm font-semibold text-[#0F172A]">Instructions &amp; Warnings</p>
                <p className="text-xs text-[#64748B]">
                  {instructions || warnings ? 'Custom guidance added' : 'Optional patient notes'}
                </p>
              </div>
              <ChevronDown
                className={`w-4.5 h-4.5 text-[#64748B] shrink-0 transition-transform duration-300 ${
                  guidanceOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            <div className="liquid-collapse" data-open={guidanceOpen ? 'true' : 'false'}>
              <div>
                <div className="px-5 pb-5 pt-3 border-t border-[#0F172A]/6 space-y-3.5">
                  <div>
                    <label htmlFor="instructions" className="block text-xs font-medium text-[#475569] mb-1">
                      Special instructions
                    </label>
                    <textarea
                      id="instructions"
                      rows={3}
                      maxLength={FIELD_LIMITS.instructionsMax}
                      value={instructions}
                      onChange={(e) => setInstructions(e.target.value)}
                      placeholder="Plain-language instructions for the patient..."
                      className="w-full rounded-2xl bg-white/90 border border-[#CBD5E1] px-3.5 py-2.5 text-base sm:text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="warnings" className="block text-xs font-medium text-[#475569] mb-1">
                      Safety warnings
                    </label>
                    <textarea
                      id="warnings"
                      rows={2}
                      maxLength={FIELD_LIMITS.warningsMax}
                      value={warnings}
                      onChange={(e) => setWarnings(e.target.value)}
                      placeholder="Allergies, food interactions, or when to call..."
                      className="w-full rounded-2xl bg-white/90 border border-[#CBD5E1] px-3.5 py-2.5 text-base sm:text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Mobile-only expandable preview */}
          <section className="xl:hidden glass-surface rounded-3xl overflow-hidden">
            <button
              type="button"
              onClick={() => setPreviewOpen((prev) => !prev)}
              aria-expanded={previewOpen}
              className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-white/40 transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
                <CalendarClock className="w-4 h-4 text-[#0F766E]" />
                <span>Preview Schedule ({preview.totalDoses} doses)</span>
              </span>
              <ChevronDown
                className={`w-4.5 h-4.5 text-[#64748B] transition-transform duration-300 ${
                  previewOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            <div className="liquid-collapse" data-open={previewOpen ? 'true' : 'false'}>
              <div>
                <div className="px-5 pb-5 pt-3 border-t border-[#0F172A]/6">
                  {schedulePreviewBody}
                </div>
              </div>
            </div>
          </section>

          {formError && (
            <p className="text-sm text-[#B91C1C] px-2" role="alert">
              {formError}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="liquid-press w-full h-13 inline-flex items-center justify-center gap-2 px-6 text-base font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 rounded-full shadow-[0_12px_28px_-12px_rgba(15,118,110,0.75)] cursor-pointer"
          >
            <CheckCircle2 className="w-5 h-5" />
            <span>{submitting ? 'Issuing Prescription...' : 'Issue Prescription'}</span>
          </button>
        </form>

        {/* Desktop Glass Live Schedule Preview */}
        <aside className="hidden xl:block xl:col-span-4 glass-surface rounded-3xl p-6 space-y-4 sticky top-24">
          <div className="flex items-center gap-2 text-[#0F766E]">
            <CalendarClock className="w-4 h-4" />
            <h2 className="font-display text-sm font-semibold text-[#0F172A]">
              Live Schedule Preview
            </h2>
          </div>
          {schedulePreviewBody}
        </aside>
      </div>
    </div>
  );
}
