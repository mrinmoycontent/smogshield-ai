import { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Plus,
  RefreshCw,
} from 'lucide-react';
import type {
  AirQualityData,
  DailyBriefData,
  FamilyProfile,
  ImpactActionType,
  LocationInfo,
} from '../types/smogshield';
import { formatLocationLabel, getAqiSeverityMeta } from '../utils/airQuality';
import { IMPACT_ACTION_PRESETS } from '../utils/impactCalculations';

interface RoutinePlannerProps {
  profile: FamilyProfile;
  location: LocationInfo | null;
  airQuality: AirQualityData | null;
  dailyBrief: DailyBriefData | null;
  briefStatus: 'idle' | 'loading' | 'ready';
  onRefreshBrief: () => void;
  onQuickLogAction: (type: ImpactActionType) => void;
}

const CATEGORIES = [
  'All Categories',
  'Commuting Alternatives',
  'Public Transport & Shared Mobility',
  'Indoor Exercise',
  'Energy-Efficient Household',
  'Sustainable Daily Activities',
] as const;

export function RoutinePlanner({
  profile,
  location,
  airQuality,
  dailyBrief,
  briefStatus,
  onRefreshBrief,
  onQuickLogAction,
}: RoutinePlannerProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('All Categories');
  const [loggedIds, setLoggedIds] = useState<Record<string, boolean>>({});

  const routines = dailyBrief?.routines ?? [];
  const filteredRoutines =
    selectedCategory === 'All Categories'
      ? routines
      : routines.filter((r) =>
          r.category.toLowerCase().includes(selectedCategory.toLowerCase().split(' ')[0])
        );

  const severity = getAqiSeverityMeta(airQuality?.current.usAqi ?? null);

  const handleLog = (idx: number, actionType: ImpactActionType) => {
    const validType: ImpactActionType =
      actionType in IMPACT_ACTION_PRESETS ? actionType : 'transit_switch';
    onQuickLogAction(validType);
    const key = `${idx}-${validType}`;
    setLoggedIds((prev) => ({ ...prev, [key]: true }));
    setTimeout(() => {
      setLoggedIds((prev) => ({ ...prev, [key]: false }));
    }, 2500);
  };

  return (
    <div className="space-y-6">
      {/* Header & Context Summary */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
              <span className="font-medium text-teal-800">Low-Emission Daily Routine Planner</span>
              <span aria-hidden="true">·</span>
              <span>
                {briefStatus === 'loading'
                  ? 'Updating routine...'
                  : 'Grounded in Open-Meteo readings & household profile'}
              </span>
            </div>
            <h2 className="mt-1 text-xl font-semibold text-slate-900">
              Protect Your Household While Cutting Local Winter Emissions
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              Grounded in{' '}
              <strong className="font-medium text-slate-900">
              {location ? formatLocationLabel(location) : profile.city || 'Selected location'}
              </strong>{' '}
              (US AQI{' '}
              <span className="font-mono font-semibold tabular-nums text-slate-900">
                {airQuality?.current.usAqi !== null && airQuality?.current.usAqi !== undefined
                  ? Math.round(airQuality.current.usAqi)
                  : 'N/A'}
              </span>
              , {severity.shortLabel})
              {profile.householdSize !== null && (
                <>
                  {' · '}Household of{' '}
                  <span className="font-mono tabular-nums">{profile.householdSize}</span>
                </>
              )}
              {profile.commuteMethod ? ` · Commute: ${profile.commuteMethod}` : ''}
            </p>
          </div>

          <button
            type="button"
            onClick={onRefreshBrief}
            disabled={briefStatus === 'loading'}
            className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-[#0F766E] px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-[#115E59] disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${briefStatus === 'loading' ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            {briefStatus === 'loading' ? 'Updating Routine...' : 'Refresh Routine'}
          </button>
        </div>

        {/* Interactive Category Filter Controls */}
        <div
          className="mt-5 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-4"
          role="group"
          aria-label="Filter routine recommendations by category"
        >
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`whitespace-nowrap shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[#0B192C] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </section>

      {/* Routine List */}
      <section className="rounded-xl border border-slate-200 bg-white">
        {briefStatus === 'loading' && routines.length === 0 ? (
          <div className="divide-y divide-slate-200">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="p-6 animate-pulse space-y-2.5">
                <div className="h-3.5 w-40 rounded bg-slate-200" />
                <div className="h-5 w-2/3 rounded bg-slate-200" />
                <div className="h-10 w-full rounded bg-slate-100" />
              </div>
            ))}
          </div>
        ) : filteredRoutines.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-900">
              No routine recommendations match this category yet.
            </p>
            <button
              type="button"
              onClick={() => setSelectedCategory('All Categories')}
              className="mt-3 rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Show All Categories
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {filteredRoutines.map((item, idx) => {
              const actionKey: ImpactActionType =
                item.suggestedImpactAction in IMPACT_ACTION_PRESETS
                  ? item.suggestedImpactAction
                  : 'transit_switch';
              const preset = IMPACT_ACTION_PRESETS[actionKey];
              const isLogged = Boolean(loggedIds[`${idx}-${actionKey}`]);

              return (
                <article
                  key={`${item.category}-${idx}`}
                  className="flex flex-col gap-4 p-6 lg:flex-row lg:items-start lg:justify-between"
                >
                  <div className="max-w-3xl space-y-2">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                      <span className="font-semibold text-teal-800">{item.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                        {item.bestTimeWindow}
                      </span>
                    </div>

                    <h3 className="text-base font-semibold text-slate-900">
                      {String(idx + 1).padStart(2, '0')}. {item.title}
                    </h3>

                    <p className="text-sm leading-relaxed text-slate-700">{item.action}</p>

                    <p className="pt-1 text-xs leading-relaxed text-slate-500">
                      <strong className="font-medium text-slate-700">Reasoning: </strong>
                      {item.reasoning}
                    </p>
                  </div>

                  <div className="flex flex-col items-start gap-2 lg:items-end shrink-0">
                    <button
                      type="button"
                      onClick={() => handleLog(idx, actionKey)}
                      className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors ${
                        isLogged
                          ? 'bg-emerald-700 text-white'
                          : 'border border-slate-200 bg-white text-slate-800 hover:border-teal-600/50 hover:bg-teal-50/50'
                      }`}
                    >
                      {isLogged ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Logged to Impact Tracker
                        </>
                      ) : (
                        <>
                          <Plus className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                          Log Action ({preset.defaultQuantity} {preset.unit})
                        </>
                      )}
                    </button>
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                      Est. ~{(preset.defaultQuantity * preset.co2KgPerUnit).toFixed(2)} kg CO₂e avoided
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
