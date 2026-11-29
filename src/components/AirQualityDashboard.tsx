import { useState, useEffect, useRef } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Compass,
  MapPin,
  RefreshCw,
  Search,
  ShieldAlert,
  Sun,
  Sunrise,
  Sunset,
  Wind,
} from 'lucide-react';
import type {
  ActiveModule,
  AirQualityData,
  DailyBriefData,
  LocationInfo,
} from '../types/smogshield';
import {
  formatLocationLabel,
  getAqiSeverityMeta,
  isDataStale,
  POLLUTANT_REFERENCES,
  PRESET_CITIES,
  summarizeHourlyForecast,
} from '../utils/airQuality';
import { searchCities, type GeocodeResult } from '../services/api';
import { HourlyForecastChart } from './HourlyForecastChart';

interface AirQualityDashboardProps {
  location: LocationInfo | null;
  airQuality: AirQualityData | null;
  isLoadingAq: boolean;
  aqError: string | null;
  geoError: string | null;
  isLocating: boolean;
  isDemoMode: boolean;
  dailyBrief: DailyBriefData | null;
  briefStatus: 'idle' | 'loading' | 'ready';
  onSelectLocation: (loc: LocationInfo) => void;
  onDetectLocation: () => void;
  onRefreshAq: () => void;
  onToggleDemoMode: (enable: boolean) => void;
  onRefreshBrief: () => void;
  onNavigate: (module: ActiveModule) => void;
}

export function AirQualityDashboard({
  location,
  airQuality,
  isLoadingAq,
  aqError,
  geoError,
  isLocating,
  isDemoMode,
  dailyBrief,
  briefStatus,
  onSelectLocation,
  onDetectLocation,
  onRefreshAq,
  onToggleDemoMode,
  onRefreshBrief,
  onNavigate,
}: AirQualityDashboardProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<GeocodeResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      setSearchError(null);
      setHasSearched(false);
      return;
    }

    let cancelled = false;
    setHasSearched(false);

    const timer = setTimeout(async () => {
      setIsSearching(true);
      setSearchError(null);
      try {
        const results = await searchCities(trimmed);
        if (cancelled) return;
        const indianResults = results.filter((item) => item.country_code === 'IN');
        setSearchResults(indianResults);
        setHasSearched(true);
        setDropdownOpen(true);
      } catch (err) {
        if (cancelled) return;
        setSearchResults([]);
        setHasSearched(false);
        setSearchError(err instanceof Error ? err.message : 'City search failed.');
      } finally {
        if (!cancelled) {
          setIsSearching(false);
        }
      }
    }, 320);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery]);

  const severity = getAqiSeverityMeta(airQuality?.current.usAqi ?? null);
  const hourlySummary = airQuality ? summarizeHourlyForecast(airQuality.hourly) : null;
  const stale = airQuality ? isDataStale(airQuality.fetchedAt, 30) : false;

  const formattedUpdatedAt = airQuality
    ? new Date(airQuality.fetchedAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  const periodIcon = (period: string) => {
    const lower = period.toLowerCase();
    if (lower.includes('morning')) return <Sunrise className="h-4 w-4 text-teal-700" aria-hidden="true" />;
    if (lower.includes('afternoon')) return <Sun className="h-4 w-4 text-amber-600" aria-hidden="true" />;
    return <Sunset className="h-4 w-4 text-slate-700" aria-hidden="true" />;
  };

  return (
    <div className="space-y-6">
      {/* Location Control & City Search Bar */}
      <section
        aria-label="Location selection and live data controls"
        className="rounded-xl border border-slate-200 bg-white p-5"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div ref={searchContainerRef} className="relative flex-1 max-w-xl">
            <label htmlFor="city-search-input" className="sr-only">
              Search city for live air quality
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="city-search-input"
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setDropdownOpen(true);
                }}
                onFocus={() => {
                  if (
                    searchResults.length > 0 ||
                    (hasSearched && searchQuery.trim().length >= 2)
                  ) {
                    setDropdownOpen(true);
                  }
                }}
                placeholder="Search an Indian city (e.g., Bengaluru, Delhi, Mumbai, Chennai, Pune)..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none"
              />
            </div>

            {dropdownOpen &&
              (searchResults.length > 0 ||
                isSearching ||
                searchError ||
                (hasSearched && searchQuery.trim().length >= 2)) && (
                <div className="absolute left-0 right-0 z-30 mt-1.5 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
                  {isSearching && (
                    <div className="px-4 py-3 text-xs text-slate-500">Searching Indian cities via Open-Meteo...</div>
                  )}
                  {searchError && (
                    <div className="px-4 py-3 text-xs text-red-700">{searchError}</div>
                  )}
                  {!isSearching && !searchError && hasSearched && searchResults.length === 0 && (
                    <div role="status" className="px-4 py-3 text-xs font-medium text-amber-800 bg-amber-50/60">
                      Please search for a city in India.
                    </div>
                  )}
                  {!isSearching && !searchError && searchResults.length > 0 && (
                    <ul className="divide-y divide-slate-100" role="listbox">
                      {searchResults
                        .filter((city) => city.country_code === 'IN')
                        .map((city) => (
                          <li key={city.id}>
                            <button
                              type="button"
                              onClick={() => {
                                onSelectLocation({
                                  name: city.name,
                                  admin1: city.admin1,
                                  country: city.country,
                                  country_code: city.country_code,
                                  latitude: city.latitude,
                                  longitude: city.longitude,
                                  source: 'search',
                                });
                                setSearchQuery('');
                                setHasSearched(false);
                                setDropdownOpen(false);
                              }}
                              className="flex w-full items-center justify-between px-4 py-2.5 text-left text-sm transition-colors hover:bg-slate-50"
                            >
                              <span className="font-medium text-slate-900">
                                {city.name}
                                {city.admin1 ? `, ${city.admin1}` : ''}
                                {city.country ? `, ${city.country}` : ''}
                              </span>
                              <span className="font-mono text-xs text-slate-400 tabular-nums">
                                {city.latitude.toFixed(2)}, {city.longitude.toFixed(2)}
                              </span>
                            </button>
                          </li>
                        ))}
                    </ul>
                  )}
                </div>
              )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onDetectLocation}
              disabled={isLocating}
              className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60"
            >
              <Compass className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
              {isLocating ? 'Locating...' : 'Use My Location'}
            </button>

            <button
              type="button"
              onClick={onRefreshAq}
              disabled={isLoadingAq || isDemoMode}
              className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-slate-600 ${isLoadingAq ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Refresh Readings
            </button>

            <button
              type="button"
              onClick={() => onToggleDemoMode(!isDemoMode)}
              className={`whitespace-nowrap shrink-0 rounded-lg px-4 py-2 text-xs font-medium transition-colors ${
                isDemoMode
                  ? 'bg-[#0B192C] text-white hover:bg-[#132945]'
                  : 'border border-teal-700/30 bg-teal-50 text-teal-900 hover:bg-teal-100/70'
              }`}
            >
              {isDemoMode ? 'Exit Demo Mode' : 'Try Winter Smog Demo'}
            </button>
          </div>
        </div>

        {/* Preset Cities Quick Switcher */}
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-100 pt-3.5 text-xs">
          <span className="font-medium text-slate-500">Quick cities:</span>
          {PRESET_CITIES.filter((city) => city.country_code === 'IN').map((city) => {
            const isSelected =
              !isDemoMode &&
              location &&
              Math.abs(location.latitude - city.latitude) < 0.05 &&
              Math.abs(location.longitude - city.longitude) < 0.05;
            return (
              <button
                key={city.name}
                type="button"
                onClick={() => onSelectLocation(city)}
                className={`whitespace-nowrap shrink-0 transition-colors ${
                  isSelected
                    ? 'font-semibold text-teal-800 underline decoration-teal-600 underline-offset-4'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {city.name}
              </button>
            );
          })}
        </div>

        {geoError && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <span>{geoError}</span>
          </div>
        )}
      </section>

      {/* API Error State (Never Fabricates AQI) */}
      {aqError && !isDemoMode && (
        <section
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50/70 p-6"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
              <div>
                <h2 className="text-base font-semibold text-red-950">
                  Live Air Quality Readings Unavailable
                </h2>
                <p className="mt-1 text-sm text-red-900/90">
                  {aqError} SmogShield AI does not fabricate or estimate live AQI readings when the Open-Meteo feed is unreachable.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onRefreshAq}
                className="whitespace-nowrap rounded-lg bg-red-800 px-4 py-2 text-xs font-medium text-white hover:bg-red-900"
              >
                Retry Live Feed
              </button>
              <button
                type="button"
                onClick={() => onToggleDemoMode(true)}
                className="whitespace-nowrap rounded-lg border border-red-300 bg-white px-4 py-2 text-xs font-medium text-red-900 hover:bg-red-50"
              >
                Open Demo Scenario
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Loading Skeleton */}
      {isLoadingAq && !airQuality && (
        <section aria-busy="true" className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="animate-pulse space-y-6">
            <div className="flex items-center justify-between">
              <div className="h-5 w-48 rounded bg-slate-200" />
              <div className="h-4 w-36 rounded bg-slate-100" />
            </div>
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="lg:col-span-5 space-y-3">
                <div className="h-16 w-32 rounded bg-slate-200" />
                <div className="h-4 w-full rounded bg-slate-100" />
                <div className="h-4 w-4/5 rounded bg-slate-100" />
              </div>
              <div className="lg:col-span-7 grid grid-cols-2 gap-4">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-24 rounded bg-slate-100" />
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Primary AQI Hero & Pollutant Telemetry Panel */}
      {airQuality && (
        <section className="rounded-xl border border-slate-200 bg-white">
          {/* Header Metadata Line (Unboxed, zero static pills) */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm">
              <MapPin className="h-4 w-4 text-teal-700 shrink-0" aria-hidden="true" />
              <h2 className="font-semibold text-slate-900">
                {location ? formatLocationLabel(location) : 'Selected Location'}
              </h2>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                {airQuality.latitude.toFixed(3)}°, {airQuality.longitude.toFixed(3)}°
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
              <span>{airQuality.source}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                Updated {formattedUpdatedAt}
                {airQuality.timezoneAbbreviation ? ` (${airQuality.timezoneAbbreviation})` : ''}
              </span>
              {stale && !airQuality.isDemo && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-amber-700">Data may be stale — refresh recommended</span>
                </>
              )}
            </div>
          </div>

          {/* Focal AQI Readout + Pollutant Telemetry Split */}
          <div className="grid divide-y divide-slate-200 lg:grid-cols-12 lg:divide-x lg:divide-y-0">
            {/* Left Focal Anchor: Current AQI + Severity + Health Guidance */}
            <div className="p-6 lg:col-span-5 flex flex-col justify-between gap-5">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  {airQuality.isDemo ? 'Sample Winter Smog US AQI' : 'Current US Air Quality Index'}
                </p>

                <div className="mt-2 flex items-baseline gap-4">
                  <span className="font-mono text-6xl font-semibold tracking-tight text-[#0B192C] tabular-nums">
                    {airQuality.current.usAqi !== null
                      ? Math.round(airQuality.current.usAqi)
                      : 'N/A'}
                  </span>
                  <div>
                    <p className={`text-lg font-semibold ${severity.textColor}`}>
                      {severity.level}
                    </p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums">
                      European AQI:{' '}
                      {airQuality.current.europeanAqi !== null
                        ? Math.round(airQuality.current.europeanAqi)
                        : 'Unavailable'}
                    </p>
                  </div>
                </div>

                {/* EPA Scale Progress Indicator */}
                <div className="mt-5" aria-hidden="true">
                  <div className="grid grid-cols-6 gap-1 h-1.5 w-full overflow-hidden rounded-full">
                    <div className="bg-emerald-600" />
                    <div className="bg-amber-400" />
                    <div className="bg-orange-500" />
                    <div className="bg-red-600" />
                    <div className="bg-purple-700" />
                    <div className="bg-rose-900" />
                  </div>
                  <div className="mt-1.5 flex justify-between font-mono text-[10px] text-slate-400 tabular-nums">
                    <span>0 Good</span>
                    <span>100</span>
                    <span>200</span>
                    <span>300+ Hazardous</span>
                  </div>
                </div>

                <div className={`mt-5 rounded-lg border p-4 ${severity.surfaceTint} ${severity.borderTint}`}>
                  <p className="text-sm font-medium text-slate-900">Health Guidance</p>
                  <p className="mt-1 text-sm leading-relaxed text-slate-700">
                    {severity.generalGuidance}
                  </p>
                  <p className="mt-2.5 border-t border-slate-200/70 pt-2.5 text-xs leading-relaxed text-slate-700">
                    <strong className="font-semibold text-slate-900">Vulnerable groups: </strong>
                    {severity.sensitiveGuidance}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('assistant')}
                  className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-[#0F766E] px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-[#115E59]"
                >
                  Ask Family Safety Assistant
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('analytics')}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Trend Analytics
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('indoor')}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 text-xs font-medium text-slate-700 hover:text-teal-800"
                >
                  Indoor Ventilation Plan
                </button>
              </div>
            </div>

            {/* Right: 4 Core Pollutant Breakdowns (Flat hairline grid, zero nested cards) */}
            <div className="lg:col-span-7 flex flex-col justify-between">
              <div className="grid grid-cols-1 divide-y divide-slate-200 sm:grid-cols-2 sm:divide-y-0">
                {POLLUTANT_REFERENCES.map((ref, idx) => {
                  const val = airQuality.current[ref.key];
                  const ratio = val !== null ? val / ref.whoGuideline : null;
                  const barPct = ratio !== null ? Math.min(100, Math.round((ratio / 4) * 100)) : 0;
                  const exceeds = ratio !== null && ratio > 1;
                  const borderClasses = [
                    idx >= 2 ? 'sm:border-t sm:border-slate-200' : '',
                    idx % 2 === 1 ? 'sm:border-l sm:border-slate-200' : '',
                  ].join(' ');

                  return (
                    <div key={ref.key} className={`p-5 ${borderClasses}`}>
                      <div className="flex items-baseline justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-slate-900">{ref.formula}</p>
                          <p className="text-xs text-slate-500">{ref.name}</p>
                        </div>
                        <div className="text-right">
                          <span className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                            {val !== null ? val.toFixed(1) : 'N/A'}
                          </span>
                          <span className="ml-1 font-mono text-xs text-slate-500">
                            {val !== null ? ref.unit : ''}
                          </span>
                        </div>
                      </div>

                      <div className="mt-3.5">
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${
                              val === null
                                ? 'bg-slate-200'
                                : ratio !== null && ratio > 3
                                  ? 'bg-red-600'
                                  : exceeds
                                    ? 'bg-amber-500'
                                    : 'bg-emerald-600'
                            }`}
                            style={{ width: `${Math.max(val !== null ? 6 : 0, barPct)}%` }}
                          />
                        </div>
                        <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                          <span>
                            {ref.whoPeriod}: <span className="font-mono tabular-nums">{ref.whoGuideline} {ref.unit}</span>
                          </span>
                          <span className={`font-medium ${exceeds ? 'text-amber-800' : 'text-emerald-700'}`}>
                            {val === null
                              ? 'Unavailable'
                              : exceeds && ratio !== null
                                ? `${ratio.toFixed(1)}× guideline`
                                : 'Within guideline'}
                          </span>
                        </div>
                      </div>

                      <p className="mt-2.5 text-xs leading-relaxed text-slate-500">
                        {ref.sourceNote}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Supplemental Readings Strip (SO2, CO, Actual Daily Average US AQI) */}
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-slate-200 bg-slate-50/60 px-5 py-3 text-xs text-slate-600">
                <div className="flex items-center gap-1.5 font-medium text-slate-700">
                  <Wind className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                  Supplemental Telemetry
                </div>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 font-mono tabular-nums">
                  <span>
                    SO₂:{' '}
                    <strong className="text-slate-900">
                      {airQuality.current.sulphurDioxide !== null
                        ? `${airQuality.current.sulphurDioxide.toFixed(1)} µg/m³`
                        : 'Missing'}
                    </strong>
                  </span>
                  <span>
                    CO:{' '}
                    <strong className="text-slate-900">
                      {airQuality.current.carbonMonoxide !== null
                        ? `${Math.round(airQuality.current.carbonMonoxide)} µg/m³`
                        : 'Missing'}
                    </strong>
                  </span>
                  <span>
                    Daily Avg AQI:{' '}
                    <strong className="text-slate-900">
                      {airQuality.calculatedSummary.dailyAverageUsAqi !== null
                        ? `${airQuality.calculatedSummary.dailyAverageUsAqi.toFixed(1)} (${airQuality.calculatedSummary.validDailyAqiCount}h)`
                        : 'Missing'}
                    </strong>
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 24-Hour Trajectory Chart */}
          <div className="border-t border-slate-200 p-6">
            <HourlyForecastChart
              hourly={airQuality.hourly}
              bestWindowLabel={hourlySummary?.bestWindowLabel ?? null}
              isDemo={airQuality.isDemo}
            />
          </div>
        </section>
      )}

      {/* Module 6: Smart Alerts & Contextual Daily Actions (Morning, Afternoon, Evening) */}
      <section aria-label="Smart Alerts and Daily Actions" className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 px-6 py-5">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
              <span className="font-medium text-teal-800">Smart Alerts &amp; Daily Actions</span>
              <span aria-hidden="true">·</span>
              <span>
                {briefStatus === 'loading'
                  ? 'Updating guidance from Open-Meteo readings...'
                  : 'Grounded in Open-Meteo readings & household profile'}
              </span>
            </div>
            <h2 className="mt-1 text-lg font-semibold text-slate-900">
              {dailyBrief?.alertHeadline || 'Contextual Daily Guidance for Your Household'}
            </h2>
            {dailyBrief?.alertSummary && (
              <p className="mt-1 text-sm text-slate-600">{dailyBrief.alertSummary}</p>
            )}
          </div>

          <button
            type="button"
            onClick={onRefreshBrief}
            disabled={briefStatus === 'loading'}
            className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-teal-700 ${briefStatus === 'loading' ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            {briefStatus === 'loading' ? 'Updating Brief...' : 'Refresh Daily Brief'}
          </button>
        </div>

        {briefStatus === 'loading' && !dailyBrief ? (
          <div className="grid divide-y divide-slate-200 md:grid-cols-3 md:divide-x md:divide-y-0">
            {[1, 2, 3].map((idx) => (
              <div key={idx} className="p-6 animate-pulse space-y-3">
                <div className="h-4 w-28 rounded bg-slate-200" />
                <div className="h-5 w-4/5 rounded bg-slate-200" />
                <div className="h-14 w-full rounded bg-slate-100" />
              </div>
            ))}
          </div>
        ) : dailyBrief && dailyBrief.dailyActions.length > 0 ? (
          <div className="grid divide-y divide-slate-200 md:grid-cols-3 md:divide-x md:divide-y-0">
            {dailyBrief.dailyActions.map((slot) => (
              <article key={slot.period} className="flex flex-col justify-between p-6">
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                      {periodIcon(slot.period)}
                      {slot.period}
                    </span>
                    <span className="font-mono tabular-nums">{slot.timeWindow}</span>
                  </div>
                  <p className="mt-1 font-mono text-xs text-teal-800 tabular-nums">
                    {slot.severityNote}
                  </p>
                  <h3 className="mt-3 text-base font-semibold text-slate-900">
                    {slot.headline}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-700">
                    {slot.action}
                  </p>
                </div>

                <div className="mt-4 border-t border-slate-100 pt-3">
                  <p className="text-xs leading-relaxed text-slate-500">
                    <strong className="font-medium text-slate-700">Why it matters: </strong>
                    {slot.reasoning}
                  </p>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="p-6 text-sm text-slate-500">
            Select a location to load Morning, Afternoon, and Evening smog action cards.
          </div>
        )}
      </section>
    </div>
  );
}
