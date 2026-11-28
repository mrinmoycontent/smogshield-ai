import { useState } from 'react';
import {
  BedDouble,
  CheckSquare,
  Flame,
  Info,
  ShieldCheck,
  Sparkles,
  Square,
  Wind,
} from 'lucide-react';
import type { AirQualityData, FamilyProfile, LocationInfo } from '../types/smogshield';
import {
  formatLocationLabel,
  getAqiSeverityMeta,
  summarizeHourlyForecast,
} from '../utils/airQuality';

interface IndoorAirOptimizerProps {
  location: LocationInfo | null;
  airQuality: AirQualityData | null;
  profile: FamilyProfile;
}

interface IndoorGuideSection {
  id: string;
  title: string;
  category: string;
  icon: typeof Wind;
  summary: string;
  steps: Array<{ id: string; text: string; rationale: string }>;
}

const STORAGE_KEY = 'smogshield_indoor_checklist_v1';

function loadChecklist(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function IndoorAirOptimizer({
  location,
  airQuality,
  profile,
}: IndoorAirOptimizerProps) {
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>(() => loadChecklist());

  const toggleItem = (id: string) => {
    setCheckedItems((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  const aqi = airQuality?.current.usAqi ?? null;
  const severity = getAqiSeverityMeta(aqi);
  const hourlySummary = airQuality ? summarizeHourlyForecast(airQuality.hourly) : null;
  const bestWindow = hourlySummary?.bestWindowLabel;
  const bestAvg = hourlySummary?.bestWindowAvgAqi;

  let ventilationDirective = 'Live outdoor AQI is unavailable — check local conditions before opening windows.';
  let ventilationStatus = 'Check local readings';
  let ventilationTone = 'text-slate-800';

  if (aqi !== null) {
    if (aqi <= 50) {
      ventilationStatus = 'Natural cross-ventilation safe now';
      ventilationTone = 'text-emerald-800';
      ventilationDirective =
        'Outdoor air is currently Good (AQI ≤ 50). Open opposite windows for 15–25 minutes to flush accumulated indoor CO₂, cooking vapors, and VOCs.';
    } else if (aqi <= 100) {
      ventilationStatus = 'Brief targeted ventilation acceptable';
      ventilationTone = 'text-amber-800';
      ventilationDirective = `Outdoor air is Moderate (AQI ${Math.round(aqi)}). Prefer brief 10–15 minute cross-ventilation during the cleanest window (${bestWindow || 'midday'}${bestAvg !== null && bestAvg !== undefined ? `, est. AQI ${bestAvg}` : ''}), away from rush-hour traffic.`;
    } else if (aqi <= 150) {
      ventilationStatus = 'Restrict ventilation to cleanest window only';
      ventilationTone = 'text-orange-800';
      ventilationDirective = `Outdoor air is Unhealthy for Sensitive Groups (AQI ${Math.round(aqi)}). Keep windows closed during morning and evening peaks. Only open briefly (5–10 min) during ${bestWindow || 'early afternoon'} if indoor air feels stuffy, then run HEPA filtration.`;
    } else {
      ventilationStatus = 'Keep windows & exterior doors sealed';
      ventilationTone = 'text-red-800';
      ventilationDirective = `Outdoor air is ${severity.level} (AQI ${Math.round(aqi)}). Opening windows draws high PM2.5 directly indoors. Keep windows shut, seal drafts with weatherstripping, and rely on True HEPA filtration${bestWindow && bestAvg !== null && bestAvg !== undefined && bestAvg < 130 ? ` (brief refresh only if AQI drops near ${bestAvg} around ${bestWindow})` : ''}.`;
    }
  }

  const sections: IndoorGuideSection[] = [
    {
      id: 'ventilation',
      title: 'Appropriate Ventilation Timing',
      category: 'Outdoor–Indoor Exchange',
      icon: Wind,
      summary:
        'Sync window opening strictly with outdoor AQI and winter boundary-layer dispersion rather than fixed habits.',
      steps: [
        {
          id: 'vent-1',
          text: 'Avoid opening windows between 20:00 and 10:00 during winter smog episodes.',
          rationale: 'Nocturnal temperature inversions trap cold smog close to street level until midday warming.',
        },
        {
          id: 'vent-2',
          text: 'Seal window frames and exterior door sweeps with inexpensive foam weatherstripping.',
          rationale: 'Reduces passive PM2.5 infiltration by 30–50% while lowering winter heating loss.',
        },
      ],
    },
    {
      id: 'cooking',
      title: 'Reducing Cooking Emissions',
      category: 'Kitchen PM2.5 & NO₂ Control',
      icon: Flame,
      summary:
        'Unvented gas cooking and high-heat frying can spike indoor PM2.5 above severe outdoor smog levels within minutes.',
      steps: [
        {
          id: 'cook-1',
          text: 'Run an externally vented range hood before lighting the stove and for 10 minutes after finishing.',
          rationale: 'Captures combustion NO₂ and oil aerosol particulates before they disperse into bedrooms.',
        },
        {
          id: 'cook-2',
          text: 'Use back burners, cover pots with lids, and prefer induction/electric kettles or pressure cookers.',
          rationale: 'Back burners sit directly under exhaust hoods; lids and electric appliances cut both PM2.5 and NO₂.',
        },
      ],
    },
    {
      id: 'combustion',
      title: 'Zero Indoor Smoking, Incense & Candles',
      category: 'Indoor Combustion Elimination',
      icon: ShieldCheck,
      summary:
        'Eliminating intentional indoor smoke sources is the fastest zero-cost way to protect children and seniors.',
      steps: [
        {
          id: 'comb-1',
          text: 'Maintain a strict no-smoking and no-vaping rule everywhere inside the home.',
          rationale: 'Secondhand smoke persists as ultrafine PM2.5 for hours even when rooms appear visually clear.',
        },
        {
          id: 'comb-2',
          text: 'Pause incense sticks, dhoop, mosquito coils, and paraffin candles during winter smog days.',
          rationale: 'A single burning incense stick can raise bedroom PM2.5 above 150 µg/m³ in poorly ventilated rooms.',
        },
      ],
    },
    {
      id: 'hepa',
      title: 'HEPA Air Purifier Usage & Sizing',
      category: 'Mechanical Filtration',
      icon: Sparkles,
      summary: `Current household setup: ${profile.airPurifier || 'Not specified in Household Profile'}. Proper placement and continuous operation matter more than occasional high-speed bursts.`,
      steps: [
        {
          id: 'hepa-1',
          text: 'Run True HEPA (H13/H14) purifiers continuously on low-to-medium speed with room doors closed.',
          rationale: 'Continuous air exchange keeps PM2.5 steadily low at quiet decibel levels; open doors dilute CADR effectiveness.',
        },
        {
          id: 'hepa-2',
          text: 'Disable ionizer or ozone-generating modes and vacuum washable pre-filters every 2 weeks.',
          rationale: 'Ionizers can produce indoor ozone (a lung irritant), while clean pre-filters preserve airflow and True HEPA lifespan.',
        },
      ],
    },
    {
      id: 'cleaning',
      title: 'Low-Dust Cleaning Practices',
      category: 'Resuspension Prevention',
      icon: CheckSquare,
      summary:
        'Dry brooms and feather dusters kick settled PM10 and allergens back into breathing zones.',
      steps: [
        {
          id: 'clean-1',
          text: 'Replace dry sweeping with damp microfiber mopping and wet-cloth surface wiping.',
          rationale: 'Moisture traps fine settled particles instead of resuspending them into indoor air.',
        },
        {
          id: 'clean-2',
          text: 'Leave outdoor shoes at the entry door and use a HEPA-filtered vacuum for rugs.',
          rationale: 'Prevents road soot, heavy metals, and coarse winter dust from being tracked into living spaces.',
        },
      ],
    },
    {
      id: 'bedroom',
      title: 'Bedroom Clean-Air Sanctuary',
      category: 'Overnight Recovery (8 Hours)',
      icon: BedDouble,
      summary:
        'Families spend roughly a third of every day asleep—prioritizing the bedroom yields the largest drop in cumulative exposure.',
      steps: [
        {
          id: 'bed-1',
          text: 'Close bedroom doors and run filtration 60–90 minutes before bedtime.',
          rationale: 'Brings sleeping-room particulate counts down before household members lie down for 7–9 hours.',
        },
        {
          id: 'bed-2',
          text: 'Keep indoor humidity near 40–50% and wash pillowcases weekly in warm water.',
          rationale: 'Balanced humidity prevents airway dryness without encouraging mold or dust mite growth.',
        },
      ],
    },
  ];

  const allStepIds = sections.flatMap((s) => s.steps.map((st) => st.id));
  const completedCount = allStepIds.filter((id) => checkedItems[id]).length;

  return (
    <div className="space-y-6">
      {/* Live Ventilation Timing Advisor */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-6 py-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-teal-800">
              Dynamic Ventilation Advisor ·{' '}
              {location ? formatLocationLabel(location) : profile.city}
            </p>
            <h2 className="mt-0.5 text-lg font-semibold text-slate-900">
              Indoor Air Quality Optimizer
            </h2>
          </div>
          <div className="text-xs text-slate-500 font-mono tabular-nums">
            Checklist progress: <strong className="text-slate-900">{completedCount}/{allStepIds.length}</strong> practices active
          </div>
        </div>

        <div className="grid divide-y divide-slate-200 lg:grid-cols-12 lg:divide-x lg:divide-y-0">
          <div className="p-6 lg:col-span-8">
            <p className="text-xs font-medium text-slate-500">Current Ventilation Guidance</p>
            <h3 className={`mt-1 text-xl font-semibold ${ventilationTone}`}>
              {ventilationStatus}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">
              {ventilationDirective}
            </p>
          </div>

          <div className="bg-slate-50/60 p-6 lg:col-span-4 flex flex-col justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-slate-500">24-Hour Cleanest Forecast Window</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[#0B192C] tabular-nums">
                {bestWindow || 'Unavailable'}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {bestAvg !== null && bestAvg !== undefined
                  ? `Lowest forecasted 2-hour average: US AQI ${bestAvg}`
                  : 'Hourly forecast required to calculate optimal window'}
              </p>
            </div>
            <p className="border-t border-slate-200 pt-3 text-xs text-slate-500">
              Current outdoor US AQI:{' '}
              <strong className="font-mono text-slate-900 tabular-nums">
                {aqi !== null ? Math.round(aqi) : 'Unavailable'}
              </strong>{' '}
              ({severity.shortLabel})
            </p>
          </div>
        </div>
      </section>

      {/* Scientific Clarification on Houseplants (Required by Project Brief) */}
      <section
        aria-label="Evidence note on indoor plants and air purification"
        className="rounded-xl border border-slate-200 bg-[#0B192C] p-6 text-slate-100"
      >
        <div className="flex items-start gap-3.5">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-teal-400" aria-hidden="true" />
          <div className="space-y-1.5">
            <h3 className="text-sm font-semibold text-white">
              Evidence Note: Indoor Plants Alone Cannot Purify Household Smog
            </h3>
            <p className="text-sm leading-relaxed text-slate-300">
              While potted plants add comfort and visual calm, peer-reviewed indoor air research shows that typical household plants remove negligible amounts of fine particulate matter (PM2.5) and urban gases—matching a single True HEPA air purifier would require hundreds of plants per square meter. Rely on source control (no indoor smoke, vented cooking), draft sealing, and mechanical True HEPA filtration during winter smog.
            </p>
          </div>
        </div>
      </section>

      {/* 6-Domain Interactive Indoor Optimization Checklist */}
      <section className="grid gap-6 lg:grid-cols-2">
        {sections.map((section) => {
          const Icon = section.icon;
          return (
            <article
              key={section.id}
              className="flex flex-col rounded-xl border border-slate-200 bg-white"
            >
              <div className="border-b border-slate-200 px-6 py-4">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Icon className="h-4 w-4 text-teal-700" aria-hidden="true" />
                  <span className="font-medium text-teal-800">{section.category}</span>
                </div>
                <h3 className="mt-1 text-base font-semibold text-slate-900">
                  {section.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {section.summary}
                </p>
              </div>

              <div className="divide-y divide-slate-100 px-6 py-2">
                {section.steps.map((step) => {
                  const isDone = Boolean(checkedItems[step.id]);
                  return (
                    <button
                      key={step.id}
                      type="button"
                      onClick={() => toggleItem(step.id)}
                      aria-pressed={isDone}
                      className="flex w-full items-start gap-3 py-3.5 text-left transition-colors hover:bg-slate-50/70"
                    >
                      {isDone ? (
                        <CheckSquare
                          className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700"
                          aria-hidden="true"
                        />
                      ) : (
                        <Square
                          className="mt-0.5 h-4 w-4 shrink-0 text-slate-400"
                          aria-hidden="true"
                        />
                      )}
                      <div>
                        <p
                          className={`text-sm font-medium leading-snug ${
                            isDone ? 'text-slate-500 line-through' : 'text-slate-900'
                          }`}
                        >
                          {step.text}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-500">
                          {step.rationale}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
}
