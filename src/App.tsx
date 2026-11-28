import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Activity,
  BarChart3,
  CalendarCheck2,
  Home,
  LineChart,
  Lock,
  Menu,
  MessageSquareHeart,
  Shield,
  X,
} from 'lucide-react';
import type {
  ActiveModule,
  AirQualityData,
  AnalyticsTimeRange,
  AssistantMessage,
  DailyBriefData,
  EmissionFactorOverrides,
  FamilyProfile,
  ImpactActionLog,
  ImpactActionType,
  LocationInfo,
} from './types/smogshield';
import {
  buildDemoWinterSmogData,
  formatLocationLabel,
  getAqiSeverityMeta,
  PRESET_CITIES,
} from './utils/airQuality';
import {
  calculateEstimatedCo2,
  getTodayDateString,
  IMPACT_ACTION_PRESETS,
} from './utils/impactCalculations';
import { generateEnvironmentalImpactPdf } from './utils/exportImpactReport';
import { fetchAirQuality, fetchDailyBrief, reverseGeocode } from './services/api';
import { AirQualityDashboard } from './components/AirQualityDashboard';
import { AirQualityAnalytics } from './components/AirQualityAnalytics';
import { FamilySafetyAssistant } from './components/FamilySafetyAssistant';
import { RoutinePlanner } from './components/RoutinePlanner';
import { IndoorAirOptimizer } from './components/IndoorAirOptimizer';
import { ImpactTracker } from './components/ImpactTracker';
import { PrivacyModal } from './components/PrivacyModal';

const PROFILE_STORAGE_KEY = 'smogshield_family_profile_v2';
const IMPACT_STORAGE_KEY = 'smogshield_impact_logs_v1';
const FACTORS_STORAGE_KEY = 'smogshield_emission_factors_v1';

/**
 * Unconfigured empty profile — never fabricates household members,
 * vulnerable groups, commute method, or purifier setup prior to user input.
 */
const EMPTY_PROFILE: FamilyProfile = {
  isConfigured: false,
  city: '',
  householdSize: null,
  vulnerableGroups: [],
  outdoorActivity: '',
  commuteMethod: '',
  airPurifier: '',
  lifestylePreferences: '',
};

function loadSavedProfile(): FamilyProfile {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return EMPTY_PROFILE;
    const parsed = JSON.parse(raw) as Partial<FamilyProfile>;
    return {
      ...EMPTY_PROFILE,
      ...parsed,
      isConfigured: Boolean(parsed.isConfigured),
      householdSize:
        typeof parsed.householdSize === 'number' && Number.isFinite(parsed.householdSize)
          ? parsed.householdSize
          : null,
      vulnerableGroups: Array.isArray(parsed.vulnerableGroups) ? parsed.vulnerableGroups : [],
    };
  } catch {
    return EMPTY_PROFILE;
  }
}

function loadSavedImpactLogs(): ImpactActionLog[] {
  try {
    const raw = localStorage.getItem(IMPACT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item: Partial<ImpactActionLog>) => {
      const type =
        item.type && item.type in IMPACT_ACTION_PRESETS
          ? (item.type as ImpactActionType)
          : 'transit_switch';
      const fallbackFactor = IMPACT_ACTION_PRESETS[type].co2KgPerUnit;
      return {
        id: item.id || `log-${Math.random().toString(36).slice(2, 8)}`,
        date: item.date || getTodayDateString(),
        createdAt: item.createdAt || new Date().toISOString(),
        type,
        label: item.label || IMPACT_ACTION_PRESETS[type].label,
        category: item.category || IMPACT_ACTION_PRESETS[type].category,
        quantity: typeof item.quantity === 'number' ? item.quantity : 1,
        unit: item.unit || IMPACT_ACTION_PRESETS[type].unit,
        emissionFactorUsed:
          typeof item.emissionFactorUsed === 'number' ? item.emissionFactorUsed : fallbackFactor,
        estimatedCo2Kg: typeof item.estimatedCo2Kg === 'number' ? item.estimatedCo2Kg : 0,
        formulaNote: item.formulaNote || '',
        notes: item.notes,
      };
    });
  } catch {
    return [];
  }
}

function loadSavedEmissionFactors(): EmissionFactorOverrides {
  try {
    const raw = localStorage.getItem(FACTORS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as EmissionFactorOverrides) : {};
  } catch {
    return {};
  }
}

const NAV_ITEMS: Array<{
  id: ActiveModule;
  label: string;
  shortTitle: string;
  icon: typeof Activity;
}> = [
  {
    id: 'dashboard',
    label: 'Air Quality & Alerts',
    shortTitle: 'Air Quality Dashboard',
    icon: Activity,
  },
  {
    id: 'analytics',
    label: 'Trend Analytics',
    shortTitle: 'Air Quality Trend Analytics',
    icon: LineChart,
  },
  {
    id: 'assistant',
    label: 'Family AI Assistant',
    shortTitle: 'AI Family Safety Assistant',
    icon: MessageSquareHeart,
  },
  {
    id: 'routine',
    label: 'Low-Emission Routine',
    shortTitle: 'Low-Emission Daily Routine',
    icon: CalendarCheck2,
  },
  {
    id: 'indoor',
    label: 'Indoor Air Optimizer',
    shortTitle: 'Indoor Air Quality Optimizer',
    icon: Home,
  },
  {
    id: 'impact',
    label: 'Impact Tracker',
    shortTitle: 'Environmental Impact Tracker',
    icon: BarChart3,
  },
];

export default function App() {
  const [activeModule, setActiveModule] = useState<ActiveModule>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);

  const [isDemoMode, setIsDemoMode] = useState(false);
  // Default to Bengaluru (exact coordinates 12.9716, 77.5946) — never substituting New Delhi
  const [location, setLocation] = useState<LocationInfo>(PRESET_CITIES[0]);
  const [lastLiveLocation, setLastLiveLocation] = useState<LocationInfo>(PRESET_CITIES[0]);

  const [airQuality, setAirQuality] = useState<AirQualityData | null>(null);
  const [isLoadingAq, setIsLoadingAq] = useState<boolean>(false);
  const [isLoadingRange, setIsLoadingRange] = useState<boolean>(false);
  const [analyticsRange, setAnalyticsRange] = useState<AnalyticsTimeRange>('24h');
  const [aqError, setAqError] = useState<string | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState<boolean>(false);

  const [profile, setProfile] = useState<FamilyProfile>(() => loadSavedProfile());
  const [assistantMessages, setAssistantMessages] = useState<AssistantMessage[]>([]);

  const [dailyBrief, setDailyBrief] = useState<DailyBriefData | null>(null);
  const [briefStatus, setBriefStatus] = useState<'idle' | 'loading' | 'ready'>('idle');

  const [impactLogs, setImpactLogs] = useState<ImpactActionLog[]>(() => loadSavedImpactLogs());
  const [emissionFactorOverrides, setEmissionFactorOverrides] = useState<EmissionFactorOverrides>(
    () => loadSavedEmissionFactors()
  );

  // AbortController & request sequence guard prevent stale city responses from overwriting newly selected cities
  const aqAbortRef = useRef<AbortController | null>(null);
  const aqSeqRef = useRef<number>(0);

  const loadLiveAirQuality = useCallback(
    async (
      loc: LocationInfo,
      options?: { pastDays?: number; forecastDays?: number; preserveCurrent?: boolean }
    ) => {
      aqAbortRef.current?.abort();
      const controller = new AbortController();
      aqAbortRef.current = controller;
      const reqId = ++aqSeqRef.current;

      const pastDays = options?.pastDays ?? 1;
      const forecastDays = options?.forecastDays ?? 1;
      const preserveCurrent = Boolean(options?.preserveCurrent);

      if (preserveCurrent) {
        setIsLoadingRange(true);
      } else {
        setIsLoadingAq(true);
        setAirQuality(null);
      }
      setAqError(null);

      try {
        const data = await fetchAirQuality(loc.latitude, loc.longitude, {
          pastDays,
          forecastDays,
          timezone: 'Asia/Kolkata',
          signal: controller.signal,
        });
        if (reqId !== aqSeqRef.current) return;
        setAirQuality(data);
      } catch (err) {
        if (controller.signal.aborted || reqId !== aqSeqRef.current) return;
        if (!preserveCurrent) {
          setAirQuality(null);
        }
        setAqError(
          err instanceof Error
            ? err.message
            : 'Could not load live readings from Open-Meteo Air Quality API.'
        );
      } finally {
        if (reqId === aqSeqRef.current) {
          setIsLoadingAq(false);
          setIsLoadingRange(false);
        }
      }
    },
    []
  );

  const loadDailyBrief = useCallback(
    async (
      currentProfile: FamilyProfile,
      currentLocation: LocationInfo | null,
      currentAq: AirQualityData | null,
      selectedRange: AnalyticsTimeRange = '24h'
    ) => {
      setBriefStatus('loading');
      try {
        const result = await fetchDailyBrief({
          profile: currentProfile,
          location: currentLocation,
          airQuality: currentAq,
          selectedRange,
        });
        setDailyBrief(result.data);
        setBriefStatus('ready');
      } catch {
        setBriefStatus('ready');
      }
    },
    []
  );

  useEffect(() => {
    void loadLiveAirQuality(PRESET_CITIES[0], { pastDays: 1, forecastDays: 1 });
    return () => {
      aqAbortRef.current?.abort();
    };
  }, [loadLiveAirQuality]);

  useEffect(() => {
    if (!airQuality) return;
    void loadDailyBrief(profile, location, airQuality, analyticsRange);
  }, [airQuality, location, profile, loadDailyBrief]);

  const handleSelectLocation = (loc: LocationInfo) => {
    setIsDemoMode(false);
    setGeoError(null);
    setLocation(loc);
    setLastLiveLocation(loc);
    void loadLiveAirQuality(loc, {
      pastDays: analyticsRange === '7d' ? 7 : 1,
      forecastDays: 1,
    });
  };

  const handleSelectAnalyticsRange = (range: AnalyticsTimeRange) => {
    if (isDemoMode && (range === '48h' || range === '7d')) {
      return;
    }
    setAnalyticsRange(range);
    if (!isDemoMode && range === '7d' && (airQuality?.pastDaysLoaded ?? 1) < 7) {
      void loadLiveAirQuality(location, {
        pastDays: 7,
        forecastDays: 1,
        preserveCurrent: true,
      });
    }
  };

  const handleDetectLocation = () => {
    setGeoError(null);
    if (!('geolocation' in navigator)) {
      setGeoError(
        'Browser geolocation is not supported on this device. Please search for your city manually.'
      );
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        try {
          const resolved = await reverseGeocode(latitude, longitude);
          const detectedLoc: LocationInfo = {
            name: resolved.name,
            admin1: resolved.admin1,
            country: resolved.country,
            latitude,
            longitude,
            source: 'geolocation',
          };
          handleSelectLocation(detectedLoc);
        } catch {
          handleSelectLocation({
            name: 'Current Location',
            admin1: '',
            country: '',
            latitude,
            longitude,
            source: 'geolocation',
          });
        } finally {
          setIsLocating(false);
        }
      },
      (err) => {
        setIsLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGeoError(
            'Location permission was denied. Your privacy is respected — search any city manually or pick a preset city above.'
          );
        } else if (err.code === err.TIMEOUT) {
          setGeoError('Location detection timed out. Please search for your city manually.');
        } else {
          setGeoError('Unable to determine your current coordinates. Please select a city manually.');
        }
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
    );
  };

  const handleToggleDemoMode = (enable: boolean) => {
    setGeoError(null);
    if (enable) {
      aqAbortRef.current?.abort();
      aqSeqRef.current++;
      const demo = buildDemoWinterSmogData();
      setIsDemoMode(true);
      setAqError(null);
      setIsLoadingAq(false);
      setIsLoadingRange(false);
      if (analyticsRange === '48h' || analyticsRange === '7d') {
        setAnalyticsRange('24h');
      }
      setLocation(demo.location);
      setAirQuality(demo.data);
    } else {
      setIsDemoMode(false);
      setLocation(lastLiveLocation);
      void loadLiveAirQuality(lastLiveLocation, {
        pastDays: analyticsRange === '7d' ? 7 : 1,
        forecastDays: 1,
      });
    }
  };

  const handleUpdateProfile = (nextProfile: FamilyProfile) => {
    setProfile(nextProfile);
    try {
      localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(nextProfile));
    } catch {
      // ignore storage errors
    }
  };

  const handleUpdateEmissionFactor = (type: ImpactActionType, value: number) => {
    const preset = IMPACT_ACTION_PRESETS[type];
    const clamped = Math.max(preset.factorMin, Math.min(preset.factorMax, value));
    setEmissionFactorOverrides((prev) => {
      const next = { ...prev, [type]: clamped };
      try {
        localStorage.setItem(FACTORS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleResetEmissionFactors = () => {
    setEmissionFactorOverrides({});
    try {
      localStorage.removeItem(FACTORS_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const handleAddImpactLog = (entry: Omit<ImpactActionLog, 'id' | 'createdAt'>) => {
    const nextLog: ImpactActionLog = {
      ...entry,
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    setImpactLogs((prev) => {
      const updated = [nextLog, ...prev];
      try {
        localStorage.setItem(IMPACT_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });
  };

  const handleQuickLogFromRoutine = (type: ImpactActionType) => {
    const preset = IMPACT_ACTION_PRESETS[type];
    const calc = calculateEstimatedCo2(type, preset.defaultQuantity, emissionFactorOverrides);
    handleAddImpactLog({
      date: getTodayDateString(),
      type,
      label: preset.label,
      category: preset.category,
      quantity: preset.defaultQuantity,
      unit: preset.unit,
      emissionFactorUsed: calc.emissionFactorUsed,
      estimatedCo2Kg: calc.estimatedCo2Kg,
      formulaNote: calc.formulaNote,
      notes: 'Logged from Low-Emission Daily Routine Planner',
    });
  };

  const handleDeleteImpactLog = (id: string) => {
    setImpactLogs((prev) => {
      const updated = prev.filter((item) => item.id !== id);
      try {
        localStorage.setItem(IMPACT_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });
  };

  const handleExportImpactReport = () => {
    generateEnvironmentalImpactPdf({
      location,
      airQuality,
      profile,
      logs: impactLogs,
      emissionFactorOverrides,
      dailyBrief,
      selectedRange: analyticsRange,
    });
  };

  const activeNavMeta = NAV_ITEMS.find((item) => item.id === activeModule) ?? NAV_ITEMS[0];
  const severity = getAqiSeverityMeta(airQuality?.current.usAqi ?? null);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col lg:flex-row">
      {/* Desktop Dark Navy Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col bg-[#0B192C] text-slate-200 border-r border-slate-800">
        <div className="flex h-16 items-center gap-2.5 px-6 border-b border-white/10">
          <Shield className="h-5 w-5 text-teal-400 shrink-0" aria-hidden="true" />
          <span className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap">
            SmogShield AI
          </span>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-5" aria-label="Primary modules">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeModule === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveModule(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex w-full items-center gap-3 whitespace-nowrap rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-teal-600/20 text-white'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${active ? 'text-teal-400' : 'text-slate-400'}`}
                  aria-hidden="true"
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Active Location Compact Summary in Sidebar */}
        <div className="border-t border-white/10 px-5 py-4 text-xs">
          <p className="text-slate-400">Monitored location</p>
          <p className="mt-1 truncate font-medium text-white">
            {formatLocationLabel(location)}
          </p>
          <p className="mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums">
            {location.latitude.toFixed(4)}°, {location.longitude.toFixed(4)}°
          </p>
          <p className="mt-1 font-mono text-slate-300 tabular-nums">
            US AQI:{' '}
            <strong className="text-teal-300">
              {airQuality?.current.usAqi !== null && airQuality?.current.usAqi !== undefined
                ? Math.round(airQuality.current.usAqi)
                : 'N/A'}
            </strong>{' '}
            · {severity.shortLabel}
          </p>
        </div>

        <div className="border-t border-white/10 px-5 py-3.5">
          <button
            type="button"
            onClick={() => setPrivacyOpen(true)}
            className="inline-flex items-center gap-2 text-xs text-slate-400 transition-colors hover:text-white whitespace-nowrap"
          >
            <Lock className="h-3.5 w-3.5 text-teal-400" aria-hidden="true" />
            Privacy &amp; Data Sources
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[82vw] flex-col bg-[#0B192C] text-slate-200">
            <div className="flex h-14 items-center justify-between border-b border-white/10 px-5">
              <div className="flex items-center gap-2">
                <Shield className="h-5 w-5 text-teal-400" aria-hidden="true" />
                <span className="font-display text-base font-bold text-white">
                  SmogShield AI
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Mobile modules">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeModule === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveModule(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 whitespace-nowrap rounded-lg px-3.5 py-3 text-sm font-medium transition-colors ${
                      active
                        ? 'bg-teal-600/20 text-white'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${active ? 'text-teal-400' : 'text-slate-400'}`}
                      aria-hidden="true"
                    />
                    {item.label}
                  </button>
                );
              })}
            </nav>

            <div className="border-t border-white/10 p-4">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setPrivacyOpen(true);
                }}
                className="inline-flex items-center gap-2 text-xs text-slate-300 hover:text-white"
              >
                <Lock className="h-3.5 w-3.5 text-teal-400" aria-hidden="true" />
                Privacy &amp; Data Sources
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Workspace Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 lg:h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 lg:px-8 backdrop-blur-xs">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            <div className="min-w-0 flex items-center gap-2 text-sm">
              <span className="hidden sm:inline text-slate-400 whitespace-nowrap">
                SmogShield AI
              </span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">/</span>
              <h1 className="truncate font-display text-sm sm:text-base font-semibold text-slate-900">
                {activeNavMeta.shortTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setActiveModule('assistant')}
              className="whitespace-nowrap shrink-0 rounded-lg bg-[#0F766E] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#115E59]"
            >
              Ask Safety AI
            </button>
          </div>
        </header>

        {/* Explicit Demo Mode Disclosure Banner (when active) */}
        {isDemoMode && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-950 lg:px-8"
          >
            <span>
              <strong>Demo Mode Active:</strong> Displaying a realistic sample winter thermal inversion scenario (not live Open-Meteo telemetry; 7-day historical archives are not fabricated in Demo Mode).
            </span>
            <button
              type="button"
              onClick={() => handleToggleDemoMode(false)}
              className="whitespace-nowrap shrink-0 font-semibold text-amber-950 underline underline-offset-4 hover:text-amber-800"
            >
              Switch Back to Live Open-Meteo Data
            </button>
          </div>
        )}

        {/* Active Module Viewport */}
        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 lg:px-8 lg:py-8">
          {activeModule === 'dashboard' && (
            <AirQualityDashboard
              location={location}
              airQuality={airQuality}
              isLoadingAq={isLoadingAq}
              aqError={aqError}
              geoError={geoError}
              isLocating={isLocating}
              isDemoMode={isDemoMode}
              dailyBrief={dailyBrief}
              briefStatus={briefStatus}
              onSelectLocation={handleSelectLocation}
              onDetectLocation={handleDetectLocation}
              onRefreshAq={() =>
                void loadLiveAirQuality(location, {
                  pastDays: analyticsRange === '7d' ? 7 : 1,
                  forecastDays: 1,
                })
              }
              onToggleDemoMode={handleToggleDemoMode}
              onRefreshBrief={() => void loadDailyBrief(profile, location, airQuality, analyticsRange)}
              onNavigate={setActiveModule}
            />
          )}

          {activeModule === 'analytics' && (
            <AirQualityAnalytics
              location={location}
              airQuality={airQuality}
              isLoading={isLoadingAq}
              isLoadingRange={isLoadingRange}
              error={aqError}
              isDemoMode={isDemoMode}
              selectedRange={analyticsRange}
              onSelectRange={handleSelectAnalyticsRange}
              onRefresh={() =>
                void loadLiveAirQuality(location, {
                  pastDays: analyticsRange === '7d' ? 7 : 1,
                  forecastDays: 1,
                })
              }
              onExportReport={handleExportImpactReport}
            />
          )}

          {activeModule === 'assistant' && (
            <FamilySafetyAssistant
              profile={profile}
              location={location}
              airQuality={airQuality}
              selectedRange={analyticsRange}
              messages={assistantMessages}
              onUpdateProfile={handleUpdateProfile}
              onAddMessage={(msg) => setAssistantMessages((prev) => [...prev, msg])}
              onClearChat={() => setAssistantMessages([])}
            />
          )}

          {activeModule === 'routine' && (
            <RoutinePlanner
              profile={profile}
              location={location}
              airQuality={airQuality}
              dailyBrief={dailyBrief}
              briefStatus={briefStatus}
              onRefreshBrief={() => void loadDailyBrief(profile, location, airQuality, analyticsRange)}
              onQuickLogAction={handleQuickLogFromRoutine}
            />
          )}

          {activeModule === 'indoor' && (
            <IndoorAirOptimizer
              location={location}
              airQuality={airQuality}
              profile={profile}
            />
          )}

          {activeModule === 'impact' && (
            <ImpactTracker
              logs={impactLogs}
              emissionFactorOverrides={emissionFactorOverrides}
              onUpdateEmissionFactor={handleUpdateEmissionFactor}
              onResetEmissionFactors={handleResetEmissionFactors}
              onAddLog={handleAddImpactLog}
              onDeleteLog={handleDeleteImpactLog}
              onExportReport={handleExportImpactReport}
            />
          )}
        </main>

        {/* Quiet Footer */}
        <footer className="border-t border-slate-200 bg-white px-4 py-4 text-xs text-slate-500 lg:px-8">
          <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-2">
            <span>
              SmogShield AI · Air quality telemetry via Open-Meteo Air Quality API · Environmental guidance only (not medical advice)
            </span>
            <button
              type="button"
              onClick={() => setPrivacyOpen(true)}
              className="font-medium text-slate-600 hover:text-slate-900"
            >
              Privacy &amp; Data Transparency
            </button>
          </div>
        </footer>
      </div>

      <PrivacyModal open={privacyOpen} onClose={() => setPrivacyOpen(false)} />
    </div>
  );
}
