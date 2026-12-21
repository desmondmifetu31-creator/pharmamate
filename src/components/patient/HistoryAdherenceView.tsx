import { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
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

  const summary = useMemo(() => {
    const taken = allLogs.filter((l) => l.status === 'taken').length;
    const missed = allLogs.filter((l) => l.status === 'missed').length;
    const skipped = allLogs.filter((l) => l.status === 'skipped').length;
    const rate = getAdherencePercent(taken, missed);
    return { taken, missed, skipped, rate };
  }, [allLogs]);

  const filteredLogs = useMemo(() => {
    if (statusFilter === 'all') return allLogs;
    return allLogs.filter((l) => l.status === statusFilter);
  }, [allLogs, statusFilter]);

  const rxNumberById = useMemo(() => {
    const m = new Map<string, string>();
    for (const rx of prescriptions) m.set(rx.rxId, rx.rxNumber);
    return m;
  }, [prescriptions]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            History &amp; Adherence
          </h1>
          <p className="text-sm text-[#64748B] mt-0.5">
            Track consistency over time and export a complete log for your care team.
          </p>
        </div>

        <div className="flex items-center gap-2 no-print">
          <button
            type="button"
            onClick={() => exportMedicationHistoryCsv(prescriptions, allLogs)}
            disabled={allLogs.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#CBD5E1] hover:bg-[#F8FAFC] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-[#CBD5E1] hover:bg-[#F8FAFC] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl sm:rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-[#E2E8F0]">
        <div className="p-4 sm:p-5">
          <p className="text-xs text-[#64748B]">Overall Adherence</p>
          <p className="font-display text-2xl font-semibold text-[#0F766E] mt-1 tabular-nums">
            {summary.rate === null ? '—' : `${summary.rate}%`}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs text-[#64748B]">Doses Taken</p>
          <p className="font-display text-2xl font-semibold text-[#0F172A] mt-1 tabular-nums">
            {summary.taken}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs text-[#64748B]">Doses Missed</p>
          <p
            className={`font-display text-2xl font-semibold mt-1 tabular-nums ${
              summary.missed > 0 ? 'text-[#B91C1C]' : 'text-[#0F172A]'
            }`}
          >
            {summary.missed}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs text-[#64748B]">Doses Skipped</p>
          <p className="font-display text-2xl font-semibold text-[#475569] mt-1 tabular-nums">
            {summary.skipped}
          </p>
        </div>
      </div>

      {/* Custom SVG Adherence Chart */}
      <section className="bg-white border border-[#E2E8F0] rounded-2xl sm:rounded-xl p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0F172A]">
              Daily Adherence Trend
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Taken versus scheduled doses across your active prescriptions.
            </p>
          </div>
          <div className="inline-flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg self-start no-print">
            <button
              type="button"
              onClick={() => setRangeDays(7)}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                rangeDays === 7 ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
              }`}
            >
              7 Days
            </button>
            <button
              type="button"
              onClick={() => setRangeDays(30)}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                rangeDays === 30 ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
              }`}
            >
              30 Days
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <div
            className="grid gap-1.5 items-end h-44 min-w-[420px]"
            style={{ gridTemplateColumns: `repeat(${series.length}, minmax(0, 1fr))` }}
          >
            {series.map((day, idx) => {
              const barPct = day.rate ?? 0;
              const showLabel = rangeDays === 7 || idx % 5 === 0 || idx === series.length - 1;
              return (
                <div
                  key={day.date}
                  className="flex flex-col items-center h-full justify-end group"
                  title={`${day.date}: ${day.taken}/${day.scheduled} taken (${
                    day.rate === null ? 'no doses' : `${day.rate}%`
                  })`}
                >
                  <div className="w-full max-w-[36px] flex-1 bg-[#F1F5F9] rounded-t-md flex flex-col justify-end overflow-hidden relative">
                    {day.scheduled > 0 && (
                      <div
                        className={`w-full rounded-t-md transition-all ${
                          barPct >= 80
                            ? 'bg-[#0F766E]'
                            : barPct >= 50
                              ? 'bg-[#D97706]'
                              : barPct > 0
                                ? 'bg-[#DC2626]'
                                : day.missed > 0
                                  ? 'bg-[#FECACA]'
                                  : 'bg-[#CBD5E1]'
                        }`}
                        style={{
                          height:
                            barPct > 0 ? `${Math.max(8, barPct)}%` : day.missed > 0 ? '12%' : '0%',
                        }}
                      />
                    )}
                  </div>
                  <span className="text-[10px] font-mono text-[#64748B] mt-2 h-3 whitespace-nowrap">
                    {showLabel ? day.label : ''}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-[#E2E8F0] flex flex-wrap items-center gap-5 text-xs text-[#64748B]">
          <span>Teal: 80–100% taken</span>
          <span>Amber: 50–79% taken</span>
          <span>Red: Under 50% or missed</span>
        </div>
      </section>

      {/* Dose History Table */}
      <section className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-display text-base font-semibold text-[#0F172A]">
            Recorded Dose Log
          </h2>
          <div className="grid grid-cols-4 sm:inline-flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg no-print w-full sm:w-auto">
            {(['all', 'taken', 'missed', 'skipped'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`px-2 sm:px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer ${
                  statusFilter === s ? 'bg-white text-[#0F172A] shadow-xs' : 'text-[#475569]'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-[#64748B]">
            No dose entries logged yet. Mark doses taken, skipped, or missed in Today&apos;s
            Schedule.
          </div>
        ) : (
          <>
            {/* Mobile Card List */}
            <div className="sm:hidden divide-y divide-[#E2E8F0]">
              {filteredLogs.map((log) => (
                <div key={`${log.rxId}_${log.doseId}`} className="p-4 space-y-1">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-semibold text-[#0F172A]">
                      {log.medicationName}{' '}
                      <span className="font-normal text-[#64748B] tabular-nums">{log.dosage}</span>
                    </p>
                    <span
                      className={`text-xs font-semibold capitalize shrink-0 ${
                        log.status === 'taken'
                          ? 'text-[#15803D]'
                          : log.status === 'missed'
                            ? 'text-[#B91C1C]'
                            : 'text-[#475569]'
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

            {/* Desktop Table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-left text-xs font-medium text-[#64748B]">
                    <th className="py-2.5 px-6 whitespace-nowrap">Date</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Time</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Medication</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Rx #</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Status</th>
                    <th className="py-2.5 px-6">Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {filteredLogs.map((log) => (
                    <tr key={`${log.rxId}_${log.doseId}`} className="hover:bg-[#FCFDFE]">
                      <td className="py-3 px-6 font-mono text-xs text-[#0F172A] whitespace-nowrap tabular-nums">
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
                          className={`text-xs font-medium capitalize ${
                            log.status === 'taken'
                              ? 'text-[#15803D]'
                              : log.status === 'missed'
                                ? 'text-[#B91C1C]'
                                : 'text-[#475569]'
                          }`}
                        >
                          {log.status}
                        </span>
                      </td>
                      <td className="py-3 px-6 text-xs text-[#475569] max-w-xs truncate">
                        {log.note || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
