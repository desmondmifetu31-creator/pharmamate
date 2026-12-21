import { type FormEvent, useMemo, useState } from 'react';
import { AlertTriangle, CalendarClock, CheckCircle2, Search, UserCheck } from 'lucide-react';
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
import { issuePrescription, lookupCareCode } from '../../lib/dataService';

interface IssuePrescriptionViewProps {
  profile: UserProfile;
  onIssued: (rxId: string, medicationName: string, issuedToSelf: boolean) => void;
}

export function IssuePrescriptionView({ profile, onIssued }: IssuePrescriptionViewProps) {
  const today = formatDateISO(new Date());

  const [careCodeInput, setCareCodeInput] = useState('');
  const [resolvedPatient, setResolvedPatient] = useState<{
    patientId: string;
    patientName: string;
    careCode: string;
  }>({
    patientId: '',
    patientName: '',
    careCode: '',
  });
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

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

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
  };

  const handleFrequencyChange = (nextFreq: DosageFrequency) => {
    setFrequency(nextFreq);
    setTimesOfDay([...FREQUENCY_META[nextFreq].defaultTimes]);
  };

  const handleTimeChange = (idx: number, val: string) => {
    setTimesOfDay((prev) => prev.map((t, i) => (i === idx ? val : t)));
  };

  const handleLookup = async () => {
    const normalized = careCodeInput.trim().toUpperCase();
    setLookupError(null);
    if (!PATTERNS.careCode.test(normalized)) {
      setLookupError('Enter a valid Care Code (format: CRX-XXXXXX).');
      return;
    }
    setLookingUp(true);
    try {
      const record = await lookupCareCode(normalized);
      if (!record) {
        setLookupError('No patient account found for that Care Code.');
        setResolvedPatient({ patientId: '', patientName: '', careCode: '' });
      } else {
        setResolvedPatient({
          patientId: record.patientId,
          patientName:
            record.patientId === profile.uid ? profile.displayName : record.displayLabel,
          careCode: record.code,
        });
      }
    } catch {
      setLookupError('Could not look up Care Code right now.');
    } finally {
      setLookingUp(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!resolvedPatient.patientId) {
      setFormError('Look up and confirm a valid Patient Care Code first.');
      return;
    }
    if (!medicationName.trim() || !dosage.trim()) {
      setFormError('Medication name and dosage are required.');
      return;
    }
    if (timesOfDay.some((t) => !PATTERNS.time.test(t))) {
      setFormError('All scheduled times must use HH:MM format.');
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
          Issue Digital Prescription
        </h1>
        <p className="text-sm text-[#64748B] mt-0.5">
          Specify exact medication details and automatically generate the patient&apos;s daily
          schedule.
        </p>
      </div>

      {/* Clinical Quick-Fill Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-[#64748B] mr-1">Quick-fill template:</span>
        {MEDICATION_CATALOG.map((item) => (
          <button
            key={item.medicationName}
            type="button"
            onClick={() => applyCatalogItem(item.medicationName)}
            className="px-3 py-1.5 text-xs font-medium text-[#334155] bg-white border border-[#CBD5E1] hover:border-[#0F766E] hover:text-[#0F766E] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            {item.medicationName}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-8 bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-6 space-y-6"
        >
          {/* Patient Recipient Lookup */}
          <div className="pb-6 border-b border-[#E2E8F0]">
            <div className="mb-3">
              <label htmlFor="care-code-input" className="text-sm font-semibold text-[#0F172A]">
                1. Patient Care Code
              </label>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="care-code-input"
                type="text"
                maxLength={10}
                value={careCodeInput}
                onChange={(e) => setCareCodeInput(e.target.value.toUpperCase())}
                placeholder="CRX-XXXXXX"
                className="flex-1 rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm font-mono text-[#0F172A] uppercase focus:border-[#0F766E] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleLookup}
                disabled={lookingUp}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-[#0F172A] bg-[#F8FAFC] border border-[#CBD5E1] hover:bg-[#F1F5F9] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Search className="w-4 h-4" />
                <span>{lookingUp ? 'Checking...' : 'Verify Code'}</span>
              </button>
            </div>
            {lookupError && (
              <p className="text-xs text-[#B91C1C] mt-2" role="alert">
                {lookupError}
              </p>
            )}
            {resolvedPatient.patientId && !lookupError && (
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#15803D] mt-2">
                <UserCheck className="w-3.5 h-3.5" />
                <span>
                  Verified patient: {resolvedPatient.patientName} ({resolvedPatient.careCode})
                </span>
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4 pt-4 border-t border-[#E2E8F0]">
              <div>
                <label
                  htmlFor="pharmacist-phone"
                  className="block text-xs font-medium text-[#334155] mb-1.5"
                >
                  Pharmacy callback phone (for patient calls)
                </label>
                <input
                  id="pharmacist-phone"
                  type="tel"
                  maxLength={FIELD_LIMITS.phoneMax}
                  value={pharmacistPhone}
                  onChange={(e) => setPharmacistPhone(e.target.value)}
                  placeholder="e.g. +233 30 255 0192"
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm font-mono text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="patient-phone"
                  className="block text-xs font-medium text-[#334155] mb-1.5"
                >
                  Patient phone (optional, for follow-up calls)
                </label>
                <input
                  id="patient-phone"
                  type="tel"
                  maxLength={FIELD_LIMITS.phoneMax}
                  value={patientPhone}
                  onChange={(e) => setPatientPhone(e.target.value)}
                  placeholder="e.g. +233 24 000 0000"
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm font-mono text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Medication Details */}
          <div className="space-y-4 pb-6 border-b border-[#E2E8F0]">
            <h2 className="text-sm font-semibold text-[#0F172A]">2. Medication &amp; Dosage</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="med-name" className="block text-xs font-medium text-[#334155] mb-1.5">
                  Medication name
                </label>
                <input
                  id="med-name"
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.medicationNameMax}
                  value={medicationName}
                  onChange={(e) => setMedicationName(e.target.value)}
                  placeholder="e.g. Amoxicillin"
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="generic-name"
                  className="block text-xs font-medium text-[#334155] mb-1.5"
                >
                  Generic name (optional)
                </label>
                <input
                  id="generic-name"
                  type="text"
                  maxLength={FIELD_LIMITS.genericNameMax}
                  value={genericName}
                  onChange={(e) => setGenericName(e.target.value)}
                  placeholder="e.g. Amoxicillin trihydrate"
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="dosage" className="block text-xs font-medium text-[#334155] mb-1.5">
                  Dosage strength
                </label>
                <input
                  id="dosage"
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.dosageMax}
                  value={dosage}
                  onChange={(e) => setDosage(e.target.value)}
                  placeholder="e.g. 500 mg"
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="form" className="block text-xs font-medium text-[#334155] mb-1.5">
                  Dosage form
                </label>
                <select
                  id="form"
                  value={form}
                  onChange={(e) => setForm(e.target.value as MedicationForm)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                >
                  {(Object.keys(FORM_LABELS) as MedicationForm[]).map((key) => (
                    <option key={key} value={key}>
                      {FORM_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="with-food" className="block text-xs font-medium text-[#334155] mb-1.5">
                  Meal timing
                </label>
                <select
                  id="with-food"
                  value={withFood}
                  onChange={(e) => setWithFood(e.target.value as FoodInstruction)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                >
                  {(Object.keys(FOOD_META) as FoodInstruction[]).map((key) => (
                    <option key={key} value={key}>
                      {FOOD_META[key].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Schedule & Duration */}
          <div className="space-y-4 pb-6 border-b border-[#E2E8F0]">
            <h2 className="text-sm font-semibold text-[#0F172A]">3. Frequency &amp; Duration</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="frequency"
                  className="block text-xs font-medium text-[#334155] mb-1.5"
                >
                  Frequency
                </label>
                <select
                  id="frequency"
                  value={frequency}
                  onChange={(e) => handleFrequencyChange(e.target.value as DosageFrequency)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                >
                  {(Object.keys(FREQUENCY_META) as DosageFrequency[]).map((key) => (
                    <option key={key} value={key}>
                      {FREQUENCY_META[key].label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="start-date"
                  className="block text-xs font-medium text-[#334155] mb-1.5"
                >
                  Start date
                </label>
                <input
                  id="start-date"
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm font-mono text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="duration"
                  className="block text-xs font-medium text-[#334155] mb-1.5"
                >
                  Duration (days)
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
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm font-mono text-[#0F172A] tabular-nums focus:border-[#0F766E] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-[#334155] mb-2">
                Automated daily reminder times
              </p>
              <div className="flex flex-wrap gap-3">
                {timesOfDay.map((t, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="text-xs text-[#64748B]">Dose {idx + 1}</span>
                    <input
                      type="time"
                      required
                      value={t}
                      onChange={(e) => handleTimeChange(idx, e.target.value)}
                      className="rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 text-sm font-mono text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="w-40">
              <label htmlFor="refills" className="block text-xs font-medium text-[#334155] mb-1.5">
                Authorized refills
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
                className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm font-mono text-[#0F172A] tabular-nums focus:border-[#0F766E] focus:outline-none"
              />
            </div>
          </div>

          {/* Instructions & Warnings */}
          <div className="space-y-4">
            <h2 className="text-sm font-semibold text-[#0F172A]">
              4. Patient Guidance &amp; Warnings
            </h2>
            <div>
              <label
                htmlFor="instructions"
                className="block text-xs font-medium text-[#334155] mb-1.5"
              >
                Special instructions
              </label>
              <textarea
                id="instructions"
                rows={3}
                maxLength={FIELD_LIMITS.instructionsMax}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Write clear, plain-language instructions for how and when to take this medication..."
                className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="warnings" className="block text-xs font-medium text-[#334155] mb-1.5">
                Safety warnings (optional)
              </label>
              <textarea
                id="warnings"
                rows={2}
                maxLength={FIELD_LIMITS.warningsMax}
                value={warnings}
                onChange={(e) => setWarnings(e.target.value)}
                placeholder="Allergies, food interactions, or symptoms that warrant contacting the pharmacy..."
                className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F172A] focus:border-[#0F766E] focus:outline-none"
              />
            </div>
          </div>

          {formError && (
            <p className="text-sm text-[#B91C1C]" role="alert">
              {formError}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#E2E8F0]">
            <button
              type="submit"
              disabled={submitting}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 sm:py-2.5 text-sm font-medium text-white bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{submitting ? 'Issuing Prescription...' : 'Issue Prescription'}</span>
            </button>
          </div>
        </form>

        {/* Live Schedule Preview */}
        <aside className="xl:col-span-4 bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-6 space-y-5 xl:sticky xl:top-24">
          <div className="flex items-center gap-2 text-[#0F766E]">
            <CalendarClock className="w-4 h-4" />
            <h2 className="font-display text-sm font-semibold text-[#0F172A]">
              Live Schedule Preview
            </h2>
          </div>

          <div className="border-t border-[#E2E8F0] pt-4 space-y-1">
            <p className="font-display text-base font-semibold text-[#0F172A]">
              {medicationName || 'Medication Name'}{' '}
              <span className="font-normal text-[#475569] tabular-nums">
                {dosage || '—'}
              </span>
            </p>
            <p className="text-xs text-[#64748B]">
              {FORM_LABELS[form]} · {FOOD_META[withFood].label}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 py-4 border-y border-[#E2E8F0] text-xs">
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
              <p className="font-medium text-[#0F172A] mt-0.5">
                {FREQUENCY_META[frequency].label}
              </p>
            </div>
            <div>
              <p className="text-[#64748B]">Refills</p>
              <p className="font-mono font-medium text-[#0F172A] mt-0.5 tabular-nums">
                {refillsTotal} authorized
              </p>
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-[#475569] mb-2">Daily patient reminders</p>
            <ul className="divide-y divide-[#E2E8F0] border-y border-[#E2E8F0]">
              {timesOfDay.map((time, idx) => (
                <li key={idx} className="py-2.5 flex items-center justify-between text-xs">
                  <span className="font-mono font-medium text-[#0F172A] tabular-nums">
                    {PATTERNS.time.test(time) ? formatTimeDisplay(time) : time}
                  </span>
                  <span className="text-[#64748B]">{FOOD_META[withFood].shortLabel}</span>
                </li>
              ))}
            </ul>
          </div>

          {warnings && (
            <div className="text-xs text-[#78350F] bg-amber-50 border border-amber-200 rounded-lg p-3 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
              <p className="leading-relaxed">{warnings}</p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
