import { useMemo, useState } from 'react';
import {
  ChevronDown,
  Download,
  Flame,
  Printer,
  Share2,
  TrendingUp,
} from 'lucide-react';
import { type DoseLog, type DoseStatus, type Prescription } from '../../types/medication';
import {
  buildDailyAdherenceSeries,
  exportMedicationHistoryCsv,
  formatShortDate,
  formatTimeDisplay,
  getAdherencePercent,
} from '../../lib/schedule';

interface HistoryAdherenceViewProps {
  prescriptions: Prescription[];
  logsByRx: Record<string, Record<string, DoseLog>>;
}

export function HistoryAdherenceView({ prescriptions, logsByRx }: HistoryAdherenceViewProps) {
  const [rangeDays, setRangeDays] = useState<7 | 30>(7);
  const [statusFilter, setStatusFilter] = useState<'all' | DoseStatus>('all');
  const [selectedBarDate, setSelectedBarDate] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [byMedOpen, setByMedOpen] = useState(true);
  const [logOpen, setLogOpen] = useState(false);

  const allLogs = useMemo(() => {
    const out: DoseLog[] = [];
    for (const map of Object.values(logsByRx)) {
      for (const log of Object.values(map)) {
        out.push(log);
      }
    }
    return out.sort((a, b) =>
      `${b.scheduledDate} ${b.scheduledTime}`.localeCompare(`${a.scheduledDate} ${a.scheduledTime}`),
    );
  }, [logsByRx]);

  const series = useMemo(
    () => buildDailyAdherenceSeries(prescriptions, logsByRx, rangeDays, new Date()),
    [prescriptions, logsByRx, rangeDays],
  );

  const streakSeries = useMemo(
    () => buildDailyAdherenceSeries(prescriptions, logsByRx, 30, new Date()),
    [prescriptions, logsByRx],
  );

  const summary = useMemo(() => {
    const taken = allLogs.filter((l) => l.status === 'taken').length;
    const missed = allLogs.filter((l) => l.status === 'missed').length;
    const skipped = allLogs.filter((l) => l.status === 'skipped').length;
    const rate = getAdherencePercent(taken, missed);

    // Consecutive recent days with 100% taken (skipping future/empty days)
    let streak = 0;
    for (let i = streakSeries.length - 1; i >= 0; i--) {
      const day = streakSeries[i];
      if (day.scheduled === 0) continue;
      if (day.taken === day.scheduled) {
        streak += 1;
      } else if (i === streakSeries.length - 1 && day.taken === 0 && day.missed === 0) {
        // Today hasn't been logged yet — don't break yesterday's streak
        continue;
      } else {
        break;
      }
    }

    const activeDays = series.filter((d) => d.scheduled > 0 && d.rate !== null);
    const rangeTaken = series.reduce((sum, d) => sum + d.taken, 0);
    const rangeScheduled = series.reduce((sum, d) => sum + d.scheduled, 0);
    const rangeAvg =
      activeDays.length > 0
        ? Math.round(activeDays.reduce((sum, d) => sum + (d.rate ?? 0), 0) / activeDays.length)
        : null;

    let statusMessage = 'Mark doses as taken on Today to build your health history.';
    if (taken + missed > 0) {
      if ((rate ?? 0) >= 90) {
        statusMessage = 'Excellent consistency — you are right on track.';
      } else if ((rate ?? 0) >= 75) {
        statusMessage = 'Strong progress. A few reminders can help close the gap.';
      } else if ((rate ?? 0) >= 50) {
        statusMessage = 'Making progress. Consider turning on reminders in Help.';
      } else {
        statusMessage = 'Several doses were missed. Reach out to your pharmacist if needed.';
      }
    }

    return { taken, missed, skipped, rate, streak, rangeAvg, rangeTaken, rangeScheduled, statusMessage };
  }, [allLogs, series, streakSeries]);

  const byMedicine = useMemo(() => {
    return prescriptions
      .map((rx) => {
        const logs = Object.values(logsByRx[rx.rxId] ?? {});
        const taken = logs.filter((l) => l.status === 'taken').length;
        const missed = logs.filter((l) => l.status === 'missed').length;
        const skipped = logs.filter((l) => l.status === 'skipped').length;
        const rate = getAdherencePercent(taken, missed);
        return { rx, taken, missed, skipped, rate };
      })
      .sort((a, b) => (b.taken + b.missed) - (a.taken + a.missed));
  }, [prescriptions, logsByRx]);

  const filteredLogs = useMemo(() => {
    if (statusFilter === 'all') return allLogs;
    return allLogs.filter((l) => l.status === statusFilter);
  }, [allLogs, statusFilter]);

  const rxNumberById = useMemo(() => {
    const m = new Map<string, string>();
    for (const rx of prescriptions) m.set(rx.rxId, rx.rxNumber);
    return m;
  }, [prescriptions]);

  const selectedBar = useMemo(
    () => (selectedBarDate ? series.find((d) => d.date === selectedBarDate) ?? null : null),
    [series, selectedBarDate],
  );

  return (
    <div className="space-y-4">
      {/* Header + Export Dropdown */}
      <div className="flex items-end justify-between gap-3 pt-1">
        <div className="min-w-0">
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#0F172A]">
            History
          </h1>
          <p className="text-xs sm:text-sm text-[#64748B] mt-0.5 leading-snug">
            {summary.statusMessage}
          </p>
        </div>

        <div className="relative shrink-0 no-print">
          <button
            type="button"
            onClick={() => setExportOpen((prev) => !prev)}
            aria-expanded={exportOpen}
            className={`liquid-press h-10 px-3.5 inline-flex items-center gap-1.5 rounded-full text-xs sm:text-sm font-semibold cursor-pointer ${
              exportOpen ? 'bg-[#0F172A] text-white' : 'glass-pill text-[#0F172A]'
            }`}
          >
            <Share2 className="w-4 h-4" />
            <span>Export</span>
          </button>

          {exportOpen && (
            <>
              <div
                className="fixed inset-0 z-10"
                onClick={() => setExportOpen(false)}
                aria-hidden="true"
              />
              <div className="absolute right-0 mt-2 w-44 glass-surface rounded-2xl p-1.5 z-20 space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    exportMedicationHistoryCsv(prescriptions, allLogs);
                    setExportOpen(false);
                  }}
                  disabled={allLogs.length === 0}
                  className="w-full h-10 px-3 inline-flex items-center gap-2 rounded-xl text-xs font-semibold text-[#0F172A] hover:bg-white/80 disabled:opacity-40 cursor-pointer"
                >
                  <Download className="w-4 h-4 text-[#0F766E]" />
                  <span>Download CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportOpen(false);
                    window.print();
                  }}
                  className="w-full h-10 px-3 inline-flex items-center gap-2 rounded-xl text-xs font-semibold text-[#0F172A] hover:bg-white/80 cursor-pointer"
                >
                  <Printer className="w-4 h-4 text-[#0F766E]" />
                  <span>Print Report</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Calm 3-Metric Summary Strip */}
      <div className="glass-surface rounded-3xl grid grid-cols-3 divide-x divide-[#0F172A]/6">
        <div className="p-4 sm:p-5">
          <p className="text-[11px] sm:text-xs font-medium text-[#64748B]">Adherence</p>
          <p className="font-display text-2xl sm:text-3xl font-bold text-[#0F766E] mt-0.5 tabular-nums">
            {summary.rate === null ? '—' : `${summary.rate}%`}
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-[11px] sm:text-xs font-medium text-[#64748B] flex items-center gap-1">
            <Flame className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
            <span>Streak</span>
          </p>
          <p className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A] mt-0.5 tabular-nums">
            {summary.streak}
            <span className="text-xs font-normal text-[#64748B] ml-1">d</span>
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-[11px] sm:text-xs font-medium text-[#64748B]">Taken</p>
          <p className="font-display text-2xl sm:text-3xl font-bold text-[#0F172A] mt-0.5 tabular-nums">
            {summary.taken}
          </p>
          <p className="text-[11px] text-[#64748B] tabular-nums truncate">
            {summary.missed} missed · {summary.skipped} skip
          </p>
        </div>
      </div>

      {/* Interactive Daily Trend Chart */}
      <section className="glass-surface rounded-3xl p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-sm sm:text-base font-semibold text-[#0F172A] flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-[#0F766E]" />
              <span>Daily Trend</span>
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
              {selectedBar
                ? `${formatShortDate(selectedBar.date)}: ${selectedBar.taken} of ${selectedBar.scheduled} taken${
                    selectedBar.rate !== null ? ` (${selectedBar.rate}%)` : ''
                  }`
                : summary.rangeAvg !== null
                  ? `Average ${summary.rangeAvg}% · ${summary.rangeTaken}/${summary.rangeScheduled} doses in ${rangeDays} days`
                  : 'Tap any bar to see that day'}
            </p>
          </div>
          <div className="inline-flex items-center gap-1 p-1 bg-white/80 border border-[#E2E8F0] rounded-full shrink-0 no-print">
            <button
              type="button"
              onClick={() => {
                setRangeDays(7);
                setSelectedBarDate(null);
              }}
              className={`liquid-press px-3 py-1 text-xs font-semibold rounded-full cursor-pointer ${
                rangeDays === 7 ? 'bg-[#0F172A] text-white' : 'text-[#475569]'
              }`}
            >
              7d
            </button>
            <button
              type="button"
              onClick={() => {
                setRangeDays(30);
                setSelectedBarDate(null);
              }}
              className={`liquid-press px-3 py-1 text-xs font-semibold rounded-full cursor-pointer ${
                rangeDays === 30 ? 'bg-[#0F172A] text-white' : 'text-[#475569]'
              }`}
            >
              30d
            </button>
          </div>
        </div>

        <div className={rangeDays === 30 ? 'overflow-x-auto pb-1' : ''}>
          <div
            className={`grid gap-1.5 items-end h-36 ${rangeDays === 30 ? 'min-w-[460px]' : ''}`}
            style={{ gridTemplateColumns: `repeat(${series.length}, minmax(0, 1fr))` }}
          >
            {series.map((day, idx) => {
              const barPct = day.rate ?? 0;
              const showLabel = rangeDays === 7 || idx % 5 === 0 || idx === series.length - 1;
              const isSelected = selectedBarDate === day.date;
              return (
                <button
                  key={day.date}
                  type="button"
                  onClick={() => setSelectedBarDate(isSelected ? null : day.date)}
                  title={`${day.date}: ${day.taken}/${day.scheduled} taken`}
                  className="flex flex-col items-center h-full justify-end cursor-pointer focus:outline-none group"
                >
                  <div
                    className={`w-full max-w-[36px] flex-1 rounded-t-xl flex flex-col justify-end overflow-hidden transition-all ${
                      isSelected
                        ? 'bg-[#0F172A]/10 ring-2 ring-[#0F766E]/50'
                        : 'bg-[#0F172A]/5 group-hover:bg-[#0F172A]/8'
                    }`}
                  >
                    {day.scheduled > 0 && (
                      <div
                        className={`w-full rounded-t-xl transition-all duration-300 ${
                          barPct >= 80
                            ? 'bg-[#0F766E]'
                            : barPct >= 50
                              ? 'bg-[#D97706]'
                              : barPct > 0
                                ? 'bg-[#DC2626]'
                                : day.missed > 0
                                  ? 'bg-[#FCA5A5]'
                                  : 'bg-[#CBD5E1]'
                        }`}
                        style={{
                          height:
                            barPct > 0 ? `${Math.max(10, barPct)}%` : day.missed > 0 ? '14%' : '0%',
                        }}
                      />
                    )}
                  </div>
                  <span
                    className={`text-[10px] font-mono mt-1.5 h-3 whitespace-nowrap ${
                      isSelected ? 'text-[#0F766E] font-bold' : 'text-[#64748B]'
                    }`}
                  >
                    {showLabel ? day.label : ''}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#64748B] pt-2 border-t border-[#0F172A]/6">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0F766E]" />
            80–100% taken
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#D97706]" />
            50–79%
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626]" />
            Under 50% / missed
          </span>
        </div>
      </section>

      {/* Expandable Per-Medicine Breakdown */}
      {byMedicine.length > 0 && (
        <section className="glass-surface rounded-3xl overflow-hidden">
          <button
            type="button"
            onClick={() => setByMedOpen((prev) => !prev)}
            aria-expanded={byMedOpen}
            className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-white/40 transition-colors cursor-pointer"
          >
            <div>
              <p className="font-display text-sm sm:text-base font-semibold text-[#0F172A]">
                By Medicine
              </p>
              <p className="text-xs text-[#64748B]">
                Progress across each prescription
              </p>
            </div>
            <ChevronDown
              className={`w-4.5 h-4.5 text-[#64748B] transition-transform duration-300 ${
                byMedOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          <div className="liquid-collapse" data-open={byMedOpen ? 'true' : 'false'}>
            <div>
              <div className="divide-y divide-[#0F172A]/6 border-t border-[#0F172A]/6">
                {byMedicine.map(({ rx, taken, missed, skipped, rate }) => (
                  <div key={rx.rxId} className="px-5 py-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#0F172A] truncate">
                          {rx.medicationName}{' '}
                          <span className="font-normal text-[#64748B] tabular-nums">
                            {rx.dosage}
                          </span>
                        </p>
                        <p className="text-xs text-[#64748B] tabular-nums">
                          {taken} taken · {missed} missed
                          {skipped > 0 ? ` · ${skipped} skipped` : ''}
                        </p>
                      </div>
                      <span
                        className={`font-mono text-sm font-bold tabular-nums shrink-0 ${
                          rate === null
                            ? 'text-[#94A3B8]'
                            : rate >= 80
                              ? 'text-[#0F766E]'
                              : rate >= 50
                                ? 'text-[#B45309]'
                                : 'text-[#B91C1C]'
                        }`}
                      >
                        {rate === null ? '—' : `${rate}%`}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#0F172A]/6 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          rate === null
                            ? 'bg-transparent'
                            : rate >= 80
                              ? 'bg-[#0F766E]'
                              : rate >= 50
                                ? 'bg-[#D97706]'
                                : 'bg-[#DC2626]'
                        }`}
                        style={{ width: `${rate ?? 0}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Expandable Full Dose Log */}
      <section className="glass-surface rounded-3xl overflow-hidden">
        <button
          type="button"
          onClick={() => setLogOpen((prev) => !prev)}
          aria-expanded={logOpen}
          className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-white/40 transition-colors cursor-pointer"
        >
          <div>
            <p className="font-display text-sm sm:text-base font-semibold text-[#0F172A]">
              Full Dose Log
            </p>
            <p className="text-xs text-[#64748B] tabular-nums">
              {allLogs.length} recorded {allLogs.length === 1 ? 'entry' : 'entries'}
            </p>
          </div>
          <ChevronDown
            className={`w-4.5 h-4.5 text-[#64748B] transition-transform duration-300 ${
              logOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        <div className="liquid-collapse" data-open={logOpen ? 'true' : 'false'}>
          <div>
            <div className="border-t border-[#0F172A]/6">
              <div className="px-4 sm:px-5 py-3 flex items-center gap-1 overflow-x-auto no-print">
                {(['all', 'taken', 'missed', 'skipped'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStatusFilter(s)}
                    className={`liquid-press px-3 py-1.5 text-xs font-semibold rounded-full capitalize cursor-pointer ${
                      statusFilter === s ? 'bg-[#0F172A] text-white' : 'text-[#475569]'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>

              {filteredLogs.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-[#64748B]">
                  No dose entries recorded yet.
                </p>
              ) : (
                <>
                  <div className="sm:hidden divide-y divide-[#0F172A]/6 border-t border-[#0F172A]/6">
                    {filteredLogs.map((log) => (
                      <div key={`${log.rxId}_${log.doseId}`} className="px-5 py-3.5 space-y-0.5">
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-sm font-semibold text-[#0F172A]">
                            {log.medicationName}{' '}
                            <span className="font-normal text-[#64748B] tabular-nums">
                              {log.dosage}
                            </span>
                          </p>
                          <span
                            className={`text-xs font-semibold capitalize shrink-0 ${
                              log.status === 'taken'
                                ? 'text-[#15803D]'
                                : log.status === 'missed'
                                  ? 'text-[#B91C1C]'
                                  : 'text-[#64748B]'
                            }`}
                          >
                            {log.status}
                          </span>
                        </div>
                        <p className="font-mono text-xs text-[#64748B] tabular-nums">
                          {formatShortDate(log.scheduledDate)} · {formatTimeDisplay(log.scheduledTime)}
                        </p>
                        {log.note && <p className="text-xs text-[#475569]">{log.note}</p>}
                      </div>
                    ))}
                  </div>

                  <div className="hidden sm:block overflow-x-auto border-t border-[#0F172A]/6">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-[#0F172A]/6 text-left text-xs font-medium text-[#64748B]">
                          <th className="py-2.5 px-5 whitespace-nowrap">Date</th>
                          <th className="py-2.5 px-4 whitespace-nowrap">Time</th>
                          <th className="py-2.5 px-4 whitespace-nowrap">Medicine</th>
                          <th className="py-2.5 px-4 whitespace-nowrap">Prescription #</th>
                          <th className="py-2.5 px-4 whitespace-nowrap">Status</th>
                          <th className="py-2.5 px-5">Note</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#0F172A]/6">
                        {filteredLogs.map((log) => (
                          <tr key={`${log.rxId}_${log.doseId}`}>
                            <td className="py-3 px-5 font-mono text-xs text-[#0F172A] whitespace-nowrap tabular-nums">
                              {formatShortDate(log.scheduledDate)}
                            </td>
                            <td className="py-3 px-4 font-mono text-xs text-[#475569] whitespace-nowrap tabular-nums">
                              {formatTimeDisplay(log.scheduledTime)}
                            </td>
                            <td className="py-3 px-4 text-[#0F172A] whitespace-nowrap">
                              <span className="font-medium">{log.medicationName}</span>{' '}
                              <span className="text-[#64748B] tabular-nums">{log.dosage}</span>
                            </td>
                            <td className="py-3 px-4 font-mono text-xs text-[#64748B] whitespace-nowrap tabular-nums">
                              {rxNumberById.get(log.rxId) ?? '—'}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span
                                className={`text-xs font-semibold capitalize ${
                                  log.status === 'taken'
                                    ? 'text-[#15803D]'
                                    : log.status === 'missed'
                                      ? 'text-[#B91C1C]'
                                      : 'text-[#64748B]'
                                }`}
                              >
                                {log.status}
                              </span>
                            </td>
                            <td className="py-3 px-5 text-xs text-[#475569] max-w-xs truncate">
                              {log.note || '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
