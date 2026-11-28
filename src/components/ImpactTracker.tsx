import { useState } from 'react';
import {
  Download,
  Info,
  Leaf,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import type {
  EmissionFactorOverrides,
  ImpactActionLog,
  ImpactActionType,
} from '../types/smogshield';
import {
  calculateEstimatedCo2,
  getEffectiveEmissionFactor,
  getLast7DaysSeries,
  getTodayDateString,
  IMPACT_ACTION_PRESETS,
} from '../utils/impactCalculations';

interface ImpactTrackerProps {
  logs: ImpactActionLog[];
  emissionFactorOverrides: EmissionFactorOverrides;
  onUpdateEmissionFactor: (type: ImpactActionType, value: number) => void;
  onResetEmissionFactors: () => void;
  onAddLog: (entry: Omit<ImpactActionLog, 'id' | 'createdAt'>) => void;
  onDeleteLog: (id: string) => void;
  onExportReport: () => void;
}

type DateFilter = 'today' | 'week' | 'all';

export function ImpactTracker({
  logs,
  emissionFactorOverrides,
  onUpdateEmissionFactor,
  onResetEmissionFactors,
  onAddLog,
  onDeleteLog,
  onExportReport,
}: ImpactTrackerProps) {
  const [selectedType, setSelectedType] = useState<ImpactActionType>('transit_switch');
  const [quantity, setQuantity] = useState<number>(
    IMPACT_ACTION_PRESETS.transit_switch.defaultQuantity
  );
  const [date, setDate] = useState<string>(getTodayDateString());
  const [notes, setNotes] = useState<string>('');
  const [dateFilter, setDateFilter] = useState<DateFilter>('week');
  const [showFactorConfig, setShowFactorConfig] = useState<boolean>(false);
  const [exportFlash, setExportFlash] = useState<boolean>(false);

  const activePreset = IMPACT_ACTION_PRESETS[selectedType];
  const activeFactor = getEffectiveEmissionFactor(selectedType, emissionFactorOverrides);
  const preview = calculateEstimatedCo2(selectedType, quantity, emissionFactorOverrides);
  const hasCustomFactors = Object.keys(emissionFactorOverrides).length > 0;

  const handleTypeChange = (nextType: ImpactActionType) => {
    setSelectedType(nextType);
    setQuantity(IMPACT_ACTION_PRESETS[nextType].defaultQuantity);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const calc = calculateEstimatedCo2(selectedType, quantity, emissionFactorOverrides);
    onAddLog({
      date: date || getTodayDateString(),
      type: selectedType,
      label: activePreset.label,
      category: activePreset.category,
      quantity,
      unit: activePreset.unit,
      emissionFactorUsed: calc.emissionFactorUsed,
      estimatedCo2Kg: calc.estimatedCo2Kg,
      formulaNote: calc.formulaNote,
      notes: notes.trim() || undefined,
    });
    setNotes('');
  };

  const handleExportClick = () => {
    onExportReport();
    setExportFlash(true);
    setTimeout(() => setExportFlash(false), 2600);
  };

  const todayStr = getTodayDateString();
  const series7d = getLast7DaysSeries(logs);
  const sevenDayDates = new Set(series7d.map((d) => d.date));

  const todayLogs = logs.filter((l) => l.date === todayStr);
  const weekLogs = logs.filter((l) => sevenDayDates.has(l.date));

  const todayCo2 = todayLogs.reduce((sum, l) => sum + l.estimatedCo2Kg, 0);
  const weekCo2 = weekLogs.reduce((sum, l) => sum + l.estimatedCo2Kg, 0);

  const visibleLogs =
    dateFilter === 'today' ? todayLogs : dateFilter === 'week' ? weekLogs : logs;

  const maxDayCo2 = Math.max(...series7d.map((d) => d.co2Kg), 2);

  return (
    <div className="space-y-6">
      {/* Header + Export Report + Configurable Emission Factors */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 px-6 py-5">
          <div>
            <p className="text-xs font-medium text-teal-800">
              Environmental Impact Calculator &amp; Tracker · Self-Reported Estimates
            </p>
            <h2 className="mt-0.5 text-lg font-semibold text-slate-900">
              Daily &amp; Weekly Low-Emission Progress
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowFactorConfig((prev) => !prev)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
              {showFactorConfig ? 'Hide Emission Factors' : 'Configure Emission Factors'}
              {hasCustomFactors ? ' (Custom)' : ''}
            </button>

            <button
              type="button"
              onClick={handleExportClick}
              className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-[#0B192C] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#132945]"
            >
              <Download className="h-3.5 w-3.5 text-teal-300" aria-hidden="true" />
              {exportFlash ? 'PDF Report Downloaded' : 'Export Impact Report (PDF)'}
            </button>
          </div>
        </div>

        {/* Explicit Non-Causal AQI Limitation Banner */}
        <div className="flex items-start gap-2.5 border-b border-slate-200 bg-slate-50/80 px-6 py-3 text-xs leading-relaxed text-slate-600">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
          <p>
            <strong className="font-semibold text-slate-900">
              Important data distinction:{' '}
            </strong>
            Values below are transparent <strong>estimated CO₂e savings</strong> calculated from your inputs and configurable benchmark emission factors (not verified sensor measurements). Individual actions contribute to cumulative emission reductions over time and{' '}
            <strong>do not directly reduce your measured local AQI</strong>.
          </p>
        </div>

        {/* Configurable Emission Factors Drawer */}
        {showFactorConfig && (
          <div className="border-b border-slate-200 bg-slate-50/50 px-6 py-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Configurable Emission Factors
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  Customize factors to reflect your vehicle fuel economy or regional electricity grid intensity. Changes apply to new entries immediately.
                </p>
              </div>
              <button
                type="button"
                onClick={onResetEmissionFactors}
                disabled={!hasCustomFactors}
                className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-45"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Reset to DEFRA / EPA Defaults
              </button>
            </div>

            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {Object.values(IMPACT_ACTION_PRESETS).map((preset) => {
                const currentVal = getEffectiveEmissionFactor(
                  preset.type,
                  emissionFactorOverrides
                );
                const isCustom =
                  typeof emissionFactorOverrides[preset.type] === 'number' &&
                  Math.abs(currentVal - preset.co2KgPerUnit) > 0.0001;
                return (
                  <div
                    key={preset.type}
                    className="rounded-lg border border-slate-200 bg-white p-3.5"
                  >
                    <label
                      htmlFor={`factor-${preset.type}`}
                      className="block text-xs font-medium text-slate-900"
                    >
                      {preset.label}
                    </label>
                    <div className="mt-2 flex items-center gap-2">
                      <input
                        id={`factor-${preset.type}`}
                        type="number"
                        min={preset.factorMin}
                        max={preset.factorMax}
                        step={preset.factorStep}
                        value={currentVal}
                        onChange={(e) => {
                          const parsed = Number(e.target.value);
                          if (Number.isFinite(parsed)) {
                            onUpdateEmissionFactor(preset.type, parsed);
                          }
                        }}
                        className="w-24 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 tabular-nums focus:border-teal-600 focus:bg-white focus:outline-none"
                      />
                      <span className="font-mono text-[11px] text-slate-500">
                        {preset.factorUnitLabel}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[11px] text-slate-500">
                      Default: <span className="font-mono tabular-nums">{preset.co2KgPerUnit}</span>
                      {isCustom ? ' · Customized' : ''}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 4-Column Flat KPI Strip */}
        <div className="grid grid-cols-2 divide-y divide-slate-200 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
          <div className="p-5">
            <p className="text-xs text-slate-500">Today (Estimated)</p>
            <p className="mt-1.5 font-mono text-3xl font-semibold text-emerald-800 tabular-nums">
              {todayCo2.toFixed(2)}
              <span className="ml-1 text-sm font-normal text-slate-500">kg CO₂e</span>
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {todayLogs.length} {todayLogs.length === 1 ? 'action' : 'actions'} logged today
            </p>
          </div>

          <div className="p-5 border-l border-slate-200 lg:border-l-0">
            <p className="text-xs text-slate-500">Last 7 Days (Estimated)</p>
            <p className="mt-1.5 font-mono text-3xl font-semibold text-[#0B192C] tabular-nums">
              {weekCo2.toFixed(2)}
              <span className="ml-1 text-sm font-normal text-slate-500">kg CO₂e</span>
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {weekLogs.length} {weekLogs.length === 1 ? 'action' : 'actions'} across 7 days
            </p>
          </div>

          <div className="p-5">
            <p className="text-xs text-slate-500">Total Logged Actions</p>
            <p className="mt-1.5 font-mono text-3xl font-semibold text-[#0B192C] tabular-nums">
              {logs.length}
            </p>
            <p className="mt-1 text-xs text-slate-500">Saved locally in your browser</p>
          </div>

          <div className="p-5 border-l border-slate-200 lg:border-l-0">
            <p className="text-xs text-slate-500">Data Classification</p>
            <p className="mt-1.5 text-base font-semibold text-slate-900">
              Self-Reported Estimate
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Separate from observed Open-Meteo AQI
            </p>
          </div>
        </div>
      </section>

      {/* Main Split: Environmental Impact Calculator Form + 7-Day Progress & Log Table */}
      <div className="grid gap-6 lg:grid-cols-12 items-start">
        <section className="rounded-xl border border-slate-200 bg-white lg:col-span-5">
          <div className="border-b border-slate-200 px-6 py-4">
            <h3 className="text-base font-semibold text-slate-900">
              Environmental Impact Calculator
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Enter distance (km) or household energy (kWh) inputs to estimate avoided CO₂e.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4 p-6">
            <div>
              <label
                htmlFor="impact-action-type"
                className="block text-xs font-medium text-slate-700"
              >
                Sustainable Action
              </label>
              <select
                id="impact-action-type"
                value={selectedType}
                onChange={(e) => handleTypeChange(e.target.value as ImpactActionType)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              >
                {Object.values(IMPACT_ACTION_PRESETS).map((preset) => (
                  <option key={preset.type} value={preset.type}>
                    {preset.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="impact-quantity"
                  className="block text-xs font-medium text-slate-700"
                >
                  {activePreset.inputKind} Input ({activePreset.unit})
                </label>
                <input
                  id="impact-quantity"
                  type="number"
                  min={activePreset.min}
                  max={activePreset.max}
                  step={activePreset.step}
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value) || activePreset.min)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="impact-date" className="block text-xs font-medium text-slate-700">
                  Date
                </label>
                <input
                  id="impact-date"
                  type="date"
                  value={date}
                  max={todayStr}
                  onChange={(e) => setDate(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="impact-notes" className="block text-xs font-medium text-slate-700">
                Optional Note
              </label>
              <input
                id="impact-notes"
                type="text"
                maxLength={120}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g., Took Namma Metro instead of solo car commute"
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
              />
            </div>

            {/* Live Transparent Calculation Preview */}
            <div className="rounded-lg border border-emerald-200/80 bg-emerald-50/50 p-3.5 text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-medium text-emerald-950">Estimated CO₂e savings</span>
                <span className="font-mono text-base font-semibold text-emerald-800 tabular-nums">
                  {preview.estimatedCo2Kg.toFixed(2)} kg CO₂e
                </span>
              </div>
              <p className="font-mono text-[11px] text-emerald-900/90 tabular-nums">
                Formula: {preview.formulaNote}
              </p>
              <p className="text-[11px] text-slate-600">
                Active factor: <span className="font-mono tabular-nums">{activeFactor.toFixed(3)} {activePreset.factorUnitLabel}</span>
                {' · '}
                {activePreset.assumptionDetail}
              </p>
            </div>

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#0F766E] px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-[#115E59]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Record Sustainable Action
            </button>
          </form>
        </section>

        {/* Right: 7-Day Bar Chart & Log Table */}
        <div className="space-y-6 lg:col-span-7">
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  7-Day Estimated Emissions Avoided
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Daily totals in kg CO₂e (estimated from your recorded actions)
                </p>
              </div>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                7-day total: <strong className="text-slate-900">{weekCo2.toFixed(2)} kg</strong>
              </span>
            </div>

            <div className="grid grid-cols-7 gap-3 pt-2 items-end h-44 border-b border-slate-100 pb-2">
              {series7d.map((day) => {
                const heightPct =
                  day.co2Kg > 0 ? Math.max(8, Math.round((day.co2Kg / maxDayCo2) * 100)) : 0;
                return (
                  <div
                    key={day.date}
                    className="flex h-full flex-col items-center justify-end gap-1.5"
                  >
                    <span className="font-mono text-[11px] text-slate-600 tabular-nums">
                      {day.co2Kg > 0 ? day.co2Kg.toFixed(1) : '0'}
                    </span>
                    <div className="flex w-full max-w-[44px] flex-1 items-end rounded-t bg-slate-100/80">
                      <div
                        className="w-full rounded-t bg-[#0F766E] transition-all"
                        style={{ height: `${heightPct}%` }}
                        title={`${day.date}: ${day.co2Kg.toFixed(2)} kg CO₂e estimated`}
                      />
                    </div>
                    <span
                      className={`text-xs ${
                        day.shortDay === 'Today' ? 'font-semibold text-slate-900' : 'text-slate-500'
                      }`}
                    >
                      {day.shortDay}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Action History Table */}
          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-semibold text-slate-900">Recorded Actions</h3>

              <div
                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1"
                role="group"
                aria-label="Filter impact log by timeframe"
              >
                {(
                  [
                    ['today', 'Today'],
                    ['week', 'Last 7 Days'],
                    ['all', 'All Time'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setDateFilter(key)}
                    className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                      dateFilter === key
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {visibleLogs.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <Leaf className="mx-auto h-7 w-7 text-slate-300" aria-hidden="true" />
                <p className="mt-3 text-sm font-medium text-slate-900">
                  No sustainable actions recorded for this period yet.
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Record an action using the calculator on the left, or export your PDF report at any time (zero actions will be reported transparently).
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="px-5 py-3">Date</th>
                      <th className="px-5 py-3">Action</th>
                      <th className="px-5 py-3 text-right">Input &amp; Factor</th>
                      <th className="px-5 py-3 text-right">Est. CO₂e</th>
                      <th className="px-4 py-3 text-right">
                        <span className="sr-only">Delete</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/60">
                        <td className="whitespace-nowrap px-5 py-3 font-mono text-xs text-slate-600 tabular-nums">
                          {log.date}
                        </td>
                        <td className="px-5 py-3">
                          <p className="font-medium text-slate-900">{log.label}</p>
                          <p className="text-xs text-slate-500">
                            {log.category}
                            {log.notes ? ` · ${log.notes}` : ''}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-5 py-3 text-right font-mono text-xs text-slate-600 tabular-nums">
                          <div>
                            {log.quantity} {log.unit}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            × {(log.emissionFactorUsed ?? 0).toFixed(3)} kg/unit
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-5 py-3 text-right font-mono text-xs font-semibold text-emerald-800 tabular-nums">
                          {log.estimatedCo2Kg.toFixed(2)} kg
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => onDeleteLog(log.id)}
                            aria-label={`Delete ${log.label} entry`}
                            className="rounded p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
