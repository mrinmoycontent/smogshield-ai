import { useMemo, useState } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Clock,
  Download,
  Loader2,
  MapPin,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import type {
  AirQualityData,
  AnalyticsTimeRange,
  LocationInfo,
  ReadingClassification,
} from '../types/smogshield';
import {
  ANALYTICS_TIME_RANGES,
  computeRangeTrendSummary,
  filterHourlyRecordsByRange,
  formatFullDateTimeIST,
  formatHourLabel,
  formatLocationLabel,
  formatShortDate,
  formatShortDateTime,
  getAqiSeverityMeta,
  getRangeLabel,
} from '../utils/airQuality';

interface AirQualityAnalyticsProps {
  location: LocationInfo | null;
  airQuality: AirQualityData | null;
  isLoading: boolean;
  isLoadingRange: boolean;
  error: string | null;
  isDemoMode: boolean;
  selectedRange: AnalyticsTimeRange;
  onSelectRange: (range: AnalyticsTimeRange) => void;
  onRefresh: () => void;
  onExportReport: () => void;
}

type ChartView = 'all' | 'hourly-aqi' | 'pm-comparison' | 'pollutant-comparison' | 'historical-vs-forecast';
type ComparisonMode = 'timeline' | 'daily-archive';

interface TimelineChartRow {
  time: string;
  label: string;
  fullTimestampIST: string;
  classification: ReadingClassification;
  classificationLabel: string;
  usAqi: number | null;
  europeanAqi: number | null;
  historicalAqi: number | null;
  observedAqi: number | null;
  forecastAqi: number | null;
  pm25: number | null;
  pm10: number | null;
  nitrogenDioxide: number | null;
  ozone: number | null;
  sulphurDioxide: number | null;
  carbonMonoxide: number | null;
}

interface PollutantComparisonRow {
  key: string;
  name: string;
  fullName: string;
  rangeMean: number | null;
  currentValue: number | null;
  whoGuideline: number | null;
  unit: string;
  color: string;
  validHours: number;
  totalHours: number;
}

interface DailyArchiveRow {
  date: string;
  label: string;
  avgUsAqi: number | null;
  minUsAqi: number | null;
  maxUsAqi: number | null;
  validHours: number;
}

function formatMetricValue(val: number | null | undefined, unit = '', decimals = 1): string {
  if (val === null || val === undefined || !Number.isFinite(val)) {
    return 'Missing';
  }
  const formatted = decimals === 0 ? String(Math.round(val)) : val.toFixed(decimals).replace(/\.0$/, '');
  return unit ? `${formatted} ${unit}` : formatted;
}

function DarkNavyTimelineTooltip({
  active,
  payload,
  cityName,
  isDemo,
}: {
  active?: boolean;
  payload?: Array<{ payload?: TimelineChartRow }>;
  cityName: string;
  isDemo: boolean;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  const badgeTone =
    row.classification === 'forecast'
      ? 'text-teal-300'
      : row.classification === 'observed'
        ? 'text-emerald-300'
        : 'text-slate-300';

  return (
    <div className="min-w-[238px] max-w-[285px] rounded-xl border border-teal-500/40 bg-[#0B192C] px-3.5 py-3 text-xs text-slate-100 shadow-xl">
      <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-2">
        <div className="min-w-0">
          <p className="truncate font-semibold text-white">{cityName}</p>
          <p className="mt-0.5 font-mono text-[11px] text-slate-300 tabular-nums">
            {row.fullTimestampIST}
          </p>
        </div>
        <span className={`shrink-0 font-mono text-[10px] font-semibold uppercase tracking-wide ${badgeTone}`}>
          {isDemo ? 'Demo' : row.classificationLabel}
        </span>
      </div>

      <div className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1.5 font-mono tabular-nums">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-sans text-slate-400">US AQI</span>
          <span className={row.usAqi !== null ? 'font-semibold text-teal-300' : 'text-slate-500'}>
            {formatMetricValue(row.usAqi, '', 0)}
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-sans text-slate-400">EU AQI</span>
          <span className={row.europeanAqi !== null ? 'font-semibold text-white' : 'text-slate-500'}>
            {formatMetricValue(row.europeanAqi, '', 0)}
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-sans text-slate-400">PM2.5</span>
          <span className={row.pm25 !== null ? 'font-semibold text-white' : 'text-slate-500'}>
            {formatMetricValue(row.pm25, 'µg/m³')}
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-sans text-slate-400">PM10</span>
          <span className={row.pm10 !== null ? 'font-semibold text-amber-300' : 'text-slate-500'}>
            {formatMetricValue(row.pm10, 'µg/m³')}
          </span>
        </div>
      </div>

      <div className="mt-2 border-t border-white/10 pt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] font-mono tabular-nums">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-sans text-slate-400">NO₂</span>
          <span className={row.nitrogenDioxide !== null ? 'text-slate-200' : 'text-slate-500'}>
            {formatMetricValue(row.nitrogenDioxide, 'µg/m³')}
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-sans text-slate-400">O₃</span>
          <span className={row.ozone !== null ? 'text-slate-200' : 'text-slate-500'}>
            {formatMetricValue(row.ozone, 'µg/m³')}
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-sans text-slate-400">SO₂</span>
          <span className={row.sulphurDioxide !== null ? 'text-slate-200' : 'text-slate-500'}>
            {formatMetricValue(row.sulphurDioxide, 'µg/m³')}
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-sans text-slate-400">CO</span>
          <span className={row.carbonMonoxide !== null ? 'text-slate-200' : 'text-slate-500'}>
            {formatMetricValue(row.carbonMonoxide, 'µg/m³', 0)}
          </span>
        </div>
      </div>
    </div>
  );
}

function DarkNavyPollutantTooltip({
  active,
  payload,
  cityName,
  rangeLabel,
}: {
  active?: boolean;
  payload?: Array<{ payload?: PollutantComparisonRow }>;
  cityName: string;
  rangeLabel: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="min-w-[220px] max-w-[270px] rounded-xl border border-teal-500/40 bg-[#0B192C] px-3.5 py-3 text-xs text-slate-100 shadow-xl">
      <div className="border-b border-white/10 pb-2">
        <p className="font-semibold text-white">{row.fullName}</p>
        <p className="mt-0.5 text-[11px] text-slate-300">
          {cityName} · {rangeLabel} Window
        </p>
      </div>
      <div className="mt-2 space-y-1.5 font-mono tabular-nums">
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-sans text-slate-400">Range Mean</span>
          <span className="font-semibold text-teal-300">
            {formatMetricValue(row.rangeMean, row.unit)}
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-sans text-slate-400">Latest Observed</span>
          <span className="text-white">{formatMetricValue(row.currentValue, row.unit)}</span>
        </div>
        {row.whoGuideline !== null && (
          <div className="flex items-baseline justify-between gap-3">
            <span className="font-sans text-slate-400">WHO Guideline</span>
            <span className="text-slate-300">
              {row.whoGuideline} {row.unit}
            </span>
          </div>
        )}
      </div>
      <p className="mt-2 border-t border-white/10 pt-1.5 font-mono text-[10px] text-slate-400 tabular-nums">
        Valid hourly records: {row.validHours}/{row.totalHours} (missing excluded)
      </p>
    </div>
  );
}

function DarkNavyDailyTooltip({
  active,
  payload,
  cityName,
}: {
  active?: boolean;
  payload?: Array<{ payload?: DailyArchiveRow }>;
  cityName: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="min-w-[215px] rounded-xl border border-teal-500/40 bg-[#0B192C] px-3.5 py-3 text-xs text-slate-100 shadow-xl">
      <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-2">
        <div>
          <p className="font-semibold text-white">{cityName}</p>
          <p className="mt-0.5 font-mono text-[11px] text-slate-300 tabular-nums">{row.date} (IST)</p>
        </div>
        <span className="font-mono text-[10px] font-semibold uppercase text-slate-300">
          Historical
        </span>
      </div>
      <div className="mt-2 space-y-1.5 font-mono tabular-nums">
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-sans text-slate-400">Daily Mean US AQI</span>
          <span className="font-semibold text-teal-300">{formatMetricValue(row.avgUsAqi, '', 1)}</span>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-sans text-slate-400">Daily Peak US AQI</span>
          <span className="text-amber-300">{formatMetricValue(row.maxUsAqi, '', 0)}</span>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-sans text-slate-400">Daily Low US AQI</span>
          <span className="text-emerald-300">{formatMetricValue(row.minUsAqi, '', 0)}</span>
        </div>
      </div>
      <p className="mt-2 border-t border-white/10 pt-1.5 font-mono text-[10px] text-slate-400 tabular-nums">
        Calculated from {row.validHours} valid historical hourly records
      </p>
    </div>
  );
}

const CHART_VIEW_OPTIONS: Array<{ id: ChartView; label: string }> = [
  { id: 'all', label: 'All Charts' },
  { id: 'hourly-aqi', label: 'Hourly US AQI' },
  { id: 'pm-comparison', label: 'PM2.5 vs PM10' },
  { id: 'pollutant-comparison', label: 'Pollutant Comparison' },
  { id: 'historical-vs-forecast', label: 'Historical vs Forecast' },
];

export function AirQualityAnalytics({
  location,
  airQuality,
  isLoading,
  isLoadingRange,
  error,
  isDemoMode,
  selectedRange,
  onSelectRange,
  onRefresh,
  onExportReport,
}: AirQualityAnalyticsProps) {
  const [chartView, setChartView] = useState<ChartView>('all');
  const [comparisonMode, setComparisonMode] = useState<ComparisonMode>('timeline');

  const cityName = location ? formatLocationLabel(location) : 'Selected Location';
  const rangeLabel = getRangeLabel(selectedRange);

  const filteredRecords = useMemo(
    () => filterHourlyRecordsByRange(airQuality, selectedRange),
    [airQuality, selectedRange]
  );

  const rangeSummary = useMemo(
    () =>
      computeRangeTrendSummary(
        filteredRecords,
        selectedRange,
        airQuality?.current.time ?? null
      ),
    [filteredRecords, selectedRange, airQuality?.current.time]
  );

  const { timelineData, nowTickLabel } = useMemo(() => {
    if (!airQuality || filteredRecords.length === 0) {
      return { timelineData: [] as TimelineChartRow[], nowTickLabel: null as string | null };
    }

    const currentHourPrefix = airQuality.current.time
      ? airQuality.current.time.slice(0, 13)
      : null;
    let foundNowLabel: string | null = null;
    const includeDateInAxis = selectedRange === '48h' || selectedRange === '7d';

    const rows: TimelineChartRow[] = filteredRecords.map((pt, idx) => {
      const label = includeDateInAxis
        ? formatShortDateTime(pt.time)
        : formatHourLabel(pt.time);
      const isNow = Boolean(currentHourPrefix && pt.time.startsWith(currentHourPrefix));
      if (isNow) foundNowLabel = label;

      const classification: ReadingClassification =
        pt.classification ?? pt.kind ?? 'forecast';
      const nextPt = filteredRecords[idx + 1];
      const nextClass: ReadingClassification | null = nextPt
        ? nextPt.classification ?? nextPt.kind ?? 'forecast'
        : null;

      // Bridge adjacent segments cleanly without changing underlying classification metadata
      const bridgeHistToObs =
        classification === 'historical' && nextClass === 'observed';
      const bridgeObsToForecast =
        (classification === 'observed' || classification === 'historical') &&
        nextClass === 'forecast';

      const classificationLabel =
        classification === 'historical'
          ? 'Historical'
          : classification === 'observed'
            ? 'Observed'
            : 'Forecast';

      return {
        time: pt.time,
        label,
        fullTimestampIST: formatFullDateTimeIST(pt.time),
        classification,
        classificationLabel,
        usAqi: pt.usAqi,
        europeanAqi: pt.europeanAqi,
        historicalAqi: classification === 'historical' ? pt.usAqi : null,
        observedAqi:
          classification === 'observed' || bridgeHistToObs ? pt.usAqi : null,
        forecastAqi:
          classification === 'forecast' || bridgeObsToForecast ? pt.usAqi : null,
        pm25: pt.pm25,
        pm10: pt.pm10,
        nitrogenDioxide: pt.nitrogenDioxide,
        ozone: pt.ozone,
        sulphurDioxide: pt.sulphurDioxide,
        carbonMonoxide: pt.carbonMonoxide,
      };
    });

    return { timelineData: rows, nowTickLabel: foundNowLabel };
  }, [airQuality, filteredRecords, selectedRange]);

  const pollutantComparisonRows = useMemo<PollutantComparisonRow[]>(() => {
    if (!airQuality) return [];
    const total = filteredRecords.length;
    const countValid = (getter: (r: (typeof filteredRecords)[number]) => number | null) =>
      filteredRecords.filter((r) => getter(r) !== null).length;

    return [
      {
        key: 'pm25',
        name: 'PM2.5',
        fullName: 'Fine Particulates (PM2.5)',
        rangeMean: rangeSummary.meanPm25,
        currentValue: airQuality.current.pm25,
        whoGuideline: 15,
        unit: 'µg/m³',
        color: '#0F766E',
        validHours: countValid((r) => r.pm25),
        totalHours: total,
      },
      {
        key: 'pm10',
        name: 'PM10',
        fullName: 'Coarse Particulates (PM10)',
        rangeMean: rangeSummary.meanPm10,
        currentValue: airQuality.current.pm10,
        whoGuideline: 45,
        unit: 'µg/m³',
        color: '#D97706',
        validHours: countValid((r) => r.pm10),
        totalHours: total,
      },
      {
        key: 'no2',
        name: 'NO₂',
        fullName: 'Nitrogen Dioxide (NO₂)',
        rangeMean: rangeSummary.meanNo2,
        currentValue: airQuality.current.nitrogenDioxide,
        whoGuideline: 25,
        unit: 'µg/m³',
        color: '#0B192C',
        validHours: countValid((r) => r.nitrogenDioxide),
        totalHours: total,
      },
      {
        key: 'o3',
        name: 'O₃',
        fullName: 'Ground-Level Ozone (O₃)',
        rangeMean: rangeSummary.meanOzone,
        currentValue: airQuality.current.ozone,
        whoGuideline: 100,
        unit: 'µg/m³',
        color: '#0284C7',
        validHours: countValid((r) => r.ozone),
        totalHours: total,
      },
      {
        key: 'so2',
        name: 'SO₂',
        fullName: 'Sulphur Dioxide (SO₂)',
        rangeMean: rangeSummary.meanSo2,
        currentValue: airQuality.current.sulphurDioxide,
        whoGuideline: 40,
        unit: 'µg/m³',
        color: '#475569',
        validHours: countValid((r) => r.sulphurDioxide),
        totalHours: total,
      },
    ];
  }, [airQuality, filteredRecords, rangeSummary]);

  const availablePollutantBars = useMemo(
    () => pollutantComparisonRows.filter((row) => row.rangeMean !== null),
    [pollutantComparisonRows]
  );

  const dailyArchiveRows = useMemo<DailyArchiveRow[]>(() => {
    if (!airQuality || !airQuality.hasHistoricalData || airQuality.historicalDaily.length === 0) {
      return [];
    }
    return airQuality.historicalDaily.map((d) => ({
      date: d.date,
      label: formatShortDate(d.date),
      avgUsAqi: d.avgUsAqi,
      minUsAqi: d.minUsAqi,
      maxUsAqi: d.maxUsAqi,
      validHours: d.validHours,
    }));
  }, [airQuality]);

  const canShowDailyArchive =
    !isDemoMode && selectedRange === '7d' && dailyArchiveRows.length > 1;
  const activeComparisonMode: ComparisonMode =
    comparisonMode === 'daily-archive' && canShowDailyArchive ? 'daily-archive' : 'timeline';

  const actualDailyAvg =
    airQuality?.calculatedSummary.dailyAverageUsAqi ?? rangeSummary.dailyAverageUsAqi;
  const actualDailyCount =
    airQuality?.calculatedSummary.validDailyAqiCount ?? rangeSummary.validDailyAqiCount;

  const showHourlyAqi = chartView === 'all' || chartView === 'hourly-aqi';
  const showPmComparison = chartView === 'all' || chartView === 'pm-comparison';
  const showPollutantComparison = chartView === 'all' || chartView === 'pollutant-comparison';
  const showHistoricalVsForecast = chartView === 'all' || chartView === 'historical-vs-forecast';

  const severity = getAqiSeverityMeta(airQuality?.current.usAqi ?? null);
  const xTickGap = selectedRange === '7d' ? 44 : selectedRange === '48h' ? 30 : 18;

  const rangeInsufficientNotice = useMemo(() => {
    if (!airQuality) return null;
    if (isDemoMode) {
      return 'Demo Mode includes 24 sample hours only. 48 Hours and 7 Days are disabled so historical archives are never fabricated.';
    }
    if (selectedRange === '7d' && !isLoadingRange && (airQuality.pastDaysLoaded ?? 1) < 7) {
      return '7-day historical records were not returned by Open-Meteo for these coordinates; showing available validated hours only.';
    }
    const targetHours =
      ANALYTICS_TIME_RANGES.find((r) => r.id === selectedRange)?.targetHours ?? 24;
    if (!isLoadingRange && filteredRecords.length > 0 && filteredRecords.length < targetHours) {
      return `Showing ${filteredRecords.length} validated Open-Meteo hourly records available for the ${rangeLabel} window (missing hours are never fabricated).`;
    }
    return null;
  }, [airQuality, isDemoMode, isLoadingRange, selectedRange, filteredRecords.length, rangeLabel]);

  return (
    <div className="space-y-6">
      {/* Analytics Header, Location Metadata, Time-Range & Chart View Controls */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
              <MapPin className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
              <span className="font-medium text-slate-900">{cityName}</span>
              {airQuality && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {(airQuality.requestedLatitude ?? airQuality.latitude).toFixed(4)}°,{' '}
                    {(airQuality.requestedLongitude ?? airQuality.longitude).toFixed(4)}°
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                    <Clock className="h-3 w-3 text-slate-400" aria-hidden="true" />
                    Timezone: {airQuality.timezone} ({airQuality.timezoneAbbreviation || 'IST'})
                  </span>
                </>
              )}
            </div>

            <h2 className="mt-1.5 text-xl font-semibold text-slate-900">
              Air Quality Trend Analytics
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {airQuality
                ? `${airQuality.source} · Current US AQI ${
                    airQuality.current.usAqi !== null ? Math.round(airQuality.current.usAqi) : 'Missing'
                  } (${severity.shortLabel}) · Hover or tap any point for full multi-pollutant IST telemetry.`
                : 'Select a city or refresh live telemetry to explore hourly, pollutant, and historical vs. forecast trends.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading || isLoadingRange || isDemoMode}
              className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoading || isLoadingRange ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Refresh Data
            </button>

            <button
              type="button"
              onClick={onExportReport}
              className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#115E59]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export Impact Report (PDF)
            </button>
          </div>
        </div>

        {/* 5 Interactive Time-Range Controls */}
        <div className="mt-5 flex flex-col gap-3 border-t border-slate-100 pt-4 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-600">Time range:</span>
            <div
              className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
              role="group"
              aria-label="Select analytics time range"
            >
              {ANALYTICS_TIME_RANGES.map((opt) => {
                const isSelected = selectedRange === opt.id;
                const isDisabled = isDemoMode && (opt.id === '48h' || opt.id === '7d');
                const showSpinner = isLoadingRange && isSelected;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => onSelectRange(opt.id)}
                    title={
                      isDisabled
                        ? 'Unavailable in Demo Mode (24 sample hours only — historical records are never fabricated)'
                        : `View ${opt.label} air quality telemetry`
                    }
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                      isSelected
                        ? 'bg-[#0B192C] text-white shadow-xs'
                        : 'text-slate-700 hover:bg-white/80 hover:text-slate-900'
                    }`}
                  >
                    {showSpinner && <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />}
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Chart Focus Switcher */}
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filter visible charts"
          >
            {CHART_VIEW_OPTIONS.map((opt) => {
              const active = chartView === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setChartView(opt.id)}
                  className={`whitespace-nowrap shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-teal-50 text-teal-900 border border-teal-600/30'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {rangeInsufficientNotice && (
          <p className="mt-3 text-xs text-slate-500">{rangeInsufficientNotice}</p>
        )}
      </section>

      {/* Synchronized Trend Summary Strip (Matches Selected Range + Exported PDF) */}
      {airQuality && filteredRecords.length > 0 && (
        <section
          aria-label="Synchronized hourly trend summary"
          className="rounded-xl border border-slate-200 bg-white"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3 text-xs text-slate-600">
            <span className="font-semibold text-slate-900">
              Synchronized Trend Summary · {rangeLabel} ({filteredRecords.length} hourly records)
            </span>
            <span className="font-mono tabular-nums text-slate-500">
              {rangeSummary.startTime ? formatFullDateTimeIST(rangeSummary.startTime) : '—'} →{' '}
              {rangeSummary.endTime ? formatFullDateTimeIST(rangeSummary.endTime) : '—'}
            </span>
          </div>

          <div className="grid grid-cols-2 divide-y divide-slate-100 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="p-4">
              <p className="text-[11px] font-medium text-slate-500">
                Daily Avg US AQI ({airQuality.calculatedSummary.dailyDate ?? 'Today'})
              </p>
              <p className="mt-1 font-mono text-2xl font-semibold text-[#0B192C] tabular-nums">
                {formatMetricValue(actualDailyAvg, '', 1)}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 font-mono tabular-nums">
                From {actualDailyCount} valid hourly readings
              </p>
            </div>

            <div className="p-4">
              <p className="text-[11px] font-medium text-slate-500">
                {rangeLabel} Min / Max US AQI
              </p>
              <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {formatMetricValue(rangeSummary.minUsAqi, '', 0)}{' '}
                <span className="text-sm font-normal text-slate-400">/</span>{' '}
                {formatMetricValue(rangeSummary.maxUsAqi, '', 0)}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-slate-500 font-mono tabular-nums">
                Range mean: {formatMetricValue(rangeSummary.meanUsAqi, '', 1)}
              </p>
            </div>

            <div className="p-4">
              <p className="text-[11px] font-medium text-slate-500">
                {rangeLabel} Mean PM2.5 / PM10
              </p>
              <p className="mt-1 font-mono text-2xl font-semibold text-teal-800 tabular-nums">
                {formatMetricValue(rangeSummary.meanPm25, '', 1)}{' '}
                <span className="text-sm font-normal text-slate-400">/</span>{' '}
                {formatMetricValue(rangeSummary.meanPm10, '', 1)}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                µg/m³ · Valid records only (null excluded)
              </p>
            </div>

            <div className="p-4">
              <p className="text-[11px] font-medium text-slate-500">Record Classification</p>
              <p className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                {rangeSummary.historicalCount} Hist · {rangeSummary.observedCount} Obs ·{' '}
                {rangeSummary.forecastCount} Fcst
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Forecast values are never labeled observed
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Error State */}
      {error && !isDemoMode && (
        <section role="alert" className="rounded-xl border border-red-200 bg-red-50/70 p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
              <div>
                <h3 className="text-sm font-semibold text-red-950">
                  Analytics Data Unavailable
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-red-900">
                  {error} Charts require validated Open-Meteo hourly arrays and will not plot fabricated series.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onRefresh}
              className="whitespace-nowrap shrink-0 rounded-lg bg-red-800 px-4 py-2 text-xs font-medium text-white hover:bg-red-900"
            >
              Retry Live Feed
            </button>
          </div>
        </section>
      )}

      {/* Initial Loading State */}
      {isLoading && !airQuality && (
        <div className="grid gap-6 lg:grid-cols-2" aria-busy="true">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="rounded-xl border border-slate-200 bg-white p-6 animate-pulse">
              <div className="h-4 w-44 rounded bg-slate-200" />
              <div className="mt-2 h-3 w-64 rounded bg-slate-100" />
              <div className="mt-5 h-64 w-full rounded bg-slate-100" />
            </div>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !airQuality && !error && (
        <section className="rounded-xl border border-slate-200 bg-white p-12 text-center">
          <p className="text-sm font-medium text-slate-900">No air quality telemetry loaded yet.</p>
          <p className="mt-1 text-xs text-slate-500">
            Select a city from the Dashboard or click Refresh Data to retrieve Open-Meteo hourly arrays.
          </p>
        </section>
      )}

      {/* 4 Synchronized Recharts Analytics Charts */}
      {airQuality && (
        <div className={`grid gap-6 ${chartView === 'all' ? 'lg:grid-cols-2' : 'grid-cols-1'}`}>
          {/* CHART 1: Hourly US AQI Line Chart */}
          {showHourlyAqi && (
            <section
              aria-label="Hourly US AQI line chart"
              className="rounded-xl border border-slate-200 bg-white p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-2 pb-4">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    1. Hourly US AQI Trend ({rangeLabel})
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Unit: US AQI · Actual Open-Meteo hourly array · IST ({airQuality.timezone})
                  </p>
                </div>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {location?.name}
                </span>
              </div>

              {timelineData.some((d) => d.usAqi !== null) ? (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={timelineData}
                      margin={{ top: 12, right: 16, left: -8, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: '#64748B' }}
                        minTickGap={xTickGap}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: '#64748B' }}
                        label={{
                          value: 'US AQI',
                          angle: -90,
                          position: 'insideLeft',
                          offset: 18,
                          style: { fontSize: 11, fill: '#64748B' },
                        }}
                      />
                      <Tooltip
                        cursor={{ stroke: '#0F766E', strokeWidth: 1.5, strokeDasharray: '4 3' }}
                        allowEscapeViewBox={{ x: false, y: false }}
                        wrapperStyle={{ zIndex: 30, pointerEvents: 'none' }}
                        content={
                          <DarkNavyTimelineTooltip
                            cityName={cityName}
                            isDemo={airQuality.isDemo}
                          />
                        }
                      />
                      <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                      <ReferenceLine
                        y={150}
                        stroke="#DC2626"
                        strokeDasharray="4 4"
                        label={{
                          value: 'Unhealthy (150)',
                          position: 'insideTopRight',
                          fill: '#B91C1C',
                          fontSize: 10,
                        }}
                      />
                      {nowTickLabel && (
                        <ReferenceLine
                          x={nowTickLabel}
                          stroke="#0B192C"
                          strokeDasharray="3 3"
                          label={{
                            value: 'Now',
                            position: 'top',
                            fill: '#0B192C',
                            fontSize: 10,
                          }}
                        />
                      )}
                      <Line
                        type="monotone"
                        dataKey="usAqi"
                        name="Hourly US AQI"
                        stroke="#0B192C"
                        strokeWidth={2.25}
                        dot={selectedRange === '6h' || selectedRange === '12h' ? { r: 3, fill: '#0B192C' } : false}
                        activeDot={{ r: 6, fill: '#14B8A6', stroke: '#0B192C', strokeWidth: 2 }}
                        connectNulls={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="flex h-64 items-center justify-center text-xs text-slate-500">
                  Hourly US AQI readings are unavailable for this range.
                </div>
              )}
            </section>
          )}

          {/* CHART 2: PM2.5 and PM10 Line Chart */}
          {showPmComparison && (
            <section
              aria-label="PM2.5 and PM10 comparison line chart"
              className="rounded-xl border border-slate-200 bg-white p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-2 pb-4">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    2. PM2.5 &amp; PM10 Trend ({rangeLabel})
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Unit: µg/m³ · WHO 24-hr guidelines: PM2.5 (15), PM10 (45)
                  </p>
                </div>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {location?.name}
                </span>
              </div>

              {timelineData.some((d) => d.pm25 !== null || d.pm10 !== null) ? (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={timelineData}
                      margin={{ top: 12, right: 16, left: -4, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: '#64748B' }}
                        minTickGap={xTickGap}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: '#64748B' }}
                        label={{
                          value: 'µg/m³',
                          angle: -90,
                          position: 'insideLeft',
                          offset: 14,
                          style: { fontSize: 11, fill: '#64748B' },
                        }}
                      />
                      <Tooltip
                        cursor={{ stroke: '#0F766E', strokeWidth: 1.5, strokeDasharray: '4 3' }}
                        allowEscapeViewBox={{ x: false, y: false }}
                        wrapperStyle={{ zIndex: 30, pointerEvents: 'none' }}
                        content={
                          <DarkNavyTimelineTooltip
                            cityName={cityName}
                            isDemo={airQuality.isDemo}
                          />
                        }
                      />
                      <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                      <ReferenceLine
                        y={15}
                        stroke="#15803D"
                        strokeDasharray="3 3"
                        label={{
                          value: 'WHO PM2.5 (15)',
                          position: 'insideTopRight',
                          fill: '#15803D',
                          fontSize: 10,
                        }}
                      />
                      {nowTickLabel && (
                        <ReferenceLine
                          x={nowTickLabel}
                          stroke="#0B192C"
                          strokeDasharray="3 3"
                        />
                      )}
                      <Line
                        type="monotone"
                        dataKey="pm25"
                        name="PM2.5 (µg/m³)"
                        stroke="#0F766E"
                        strokeWidth={2.25}
                        dot={selectedRange === '6h' || selectedRange === '12h' ? { r: 3, fill: '#0F766E' } : false}
                        activeDot={{ r: 6, fill: '#14B8A6', stroke: '#0B192C', strokeWidth: 2 }}
                        connectNulls={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="pm10"
                        name="PM10 (µg/m³)"
                        stroke="#D97706"
                        strokeWidth={2}
                        dot={selectedRange === '6h' || selectedRange === '12h' ? { r: 3, fill: '#D97706' } : false}
                        activeDot={{ r: 6, fill: '#F59E0B', stroke: '#0B192C', strokeWidth: 2 }}
                        connectNulls={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="flex h-64 items-center justify-center text-xs text-slate-500">
                  PM2.5 and PM10 readings are unavailable for this range.
                </div>
              )}
            </section>
          )}

          {/* CHART 3: Pollutant Comparison Bar Chart (Synchronized with Selected Range) */}
          {showPollutantComparison && (
            <section
              aria-label="Pollutant comparison chart"
              className="rounded-xl border border-slate-200 bg-white p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-2 pb-4">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    3. Pollutant Comparison ({rangeLabel} Mean)
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Unit: µg/m³ · Valid hourly averages for selected range · Missing values excluded
                  </p>
                </div>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {availablePollutantBars.length}/{pollutantComparisonRows.length} plotted
                </span>
              </div>

              {availablePollutantBars.length > 0 ? (
                <>
                  <div className="h-60 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={availablePollutantBars}
                        margin={{ top: 12, right: 16, left: -4, bottom: 4 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#334155' }} />
                        <YAxis
                          tick={{ fontSize: 11, fill: '#64748B' }}
                          label={{
                            value: 'µg/m³',
                            angle: -90,
                            position: 'insideLeft',
                            offset: 14,
                            style: { fontSize: 11, fill: '#64748B' },
                          }}
                        />
                        <Tooltip
                          cursor={{ fill: 'rgba(15, 118, 110, 0.08)' }}
                          allowEscapeViewBox={{ x: false, y: false }}
                          wrapperStyle={{ zIndex: 30, pointerEvents: 'none' }}
                          content={
                            <DarkNavyPollutantTooltip
                              cityName={cityName}
                              rangeLabel={rangeLabel}
                            />
                          }
                        />
                        <Bar
                          dataKey="rangeMean"
                          name={`${rangeLabel} Mean (µg/m³)`}
                          radius={[4, 4, 0, 0]}
                          maxBarSize={46}
                        >
                          {availablePollutantBars.map((entry) => (
                            <Cell key={entry.key} fill={entry.color} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  {/* Exact Multi-Pollutant Readout Strip (including CO on separate scale & explicit Missing state) */}
                  <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-slate-100 pt-3 text-xs sm:grid-cols-3">
                    {pollutantComparisonRows.map((row) => (
                      <div key={row.key} className="flex items-baseline justify-between gap-2">
                        <span className="text-slate-600">{row.name}</span>
                        <span className="font-mono font-medium text-slate-900 tabular-nums">
                          {formatMetricValue(row.rangeMean, 'µg/m³')}
                        </span>
                      </div>
                    ))}
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-slate-600">CO (separate scale)</span>
                      <span className="font-mono font-medium text-slate-900 tabular-nums">
                        {formatMetricValue(rangeSummary.meanCo, 'µg/m³', 0)}
                      </span>
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex h-64 items-center justify-center text-xs text-slate-500">
                  No valid pollutant readings were returned for this range.
                </div>
              )}
            </section>
          )}

          {/* CHART 4: Historical / Observed vs. Forecast Chart */}
          {showHistoricalVsForecast && (
            <section
              aria-label="Historical, observed, and forecast air quality chart"
              className="rounded-xl border border-slate-200 bg-white p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    4. Historical &amp; Observed vs. Forecast ({rangeLabel})
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Slate = Historical · Solid Navy = Observed · Dashed Teal = Forecast (boundary at API current hour)
                  </p>
                </div>

                {canShowDailyArchive && (
                  <div
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1"
                    role="group"
                    aria-label="Historical vs forecast display mode"
                  >
                    <button
                      type="button"
                      onClick={() => setComparisonMode('timeline')}
                      className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                        activeComparisonMode === 'timeline'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Hourly Split
                    </button>
                    <button
                      type="button"
                      onClick={() => setComparisonMode('daily-archive')}
                      className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                        activeComparisonMode === 'daily-archive'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      7-Day Archive
                    </button>
                  </div>
                )}
              </div>

              {activeComparisonMode === 'daily-archive' ? (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={dailyArchiveRows}
                      margin={{ top: 12, right: 16, left: -8, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
                      <YAxis
                        tick={{ fontSize: 11, fill: '#64748B' }}
                        label={{
                          value: 'US AQI',
                          angle: -90,
                          position: 'insideLeft',
                          offset: 18,
                          style: { fontSize: 11, fill: '#64748B' },
                        }}
                      />
                      <Tooltip
                        cursor={{ fill: 'rgba(15, 118, 110, 0.08)' }}
                        allowEscapeViewBox={{ x: false, y: false }}
                        wrapperStyle={{ zIndex: 30, pointerEvents: 'none' }}
                        content={<DarkNavyDailyTooltip cityName={cityName} />}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                      <Bar
                        dataKey="maxUsAqi"
                        name="Daily Peak US AQI"
                        fill="#CBD5E1"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={32}
                      />
                      <Line
                        type="monotone"
                        dataKey="avgUsAqi"
                        name="Daily Mean US AQI"
                        stroke="#0F766E"
                        strokeWidth={2.5}
                        dot={{ r: 3.5, fill: '#0F766E' }}
                        activeDot={{ r: 6, fill: '#14B8A6', stroke: '#0B192C', strokeWidth: 2 }}
                        connectNulls={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="minUsAqi"
                        name="Daily Low US AQI"
                        stroke="#15803D"
                        strokeWidth={1.75}
                        strokeDasharray="3 3"
                        dot={false}
                        activeDot={{ r: 5, fill: '#15803D', stroke: '#0B192C', strokeWidth: 2 }}
                        connectNulls={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              ) : timelineData.some((d) => d.usAqi !== null) ? (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={timelineData}
                      margin={{ top: 12, right: 16, left: -8, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: '#64748B' }}
                        minTickGap={xTickGap}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: '#64748B' }}
                        label={{
                          value: 'US AQI',
                          angle: -90,
                          position: 'insideLeft',
                          offset: 18,
                          style: { fontSize: 11, fill: '#64748B' },
                        }}
                      />
                      <Tooltip
                        cursor={{ stroke: '#0F766E', strokeWidth: 1.5, strokeDasharray: '4 3' }}
                        allowEscapeViewBox={{ x: false, y: false }}
                        wrapperStyle={{ zIndex: 30, pointerEvents: 'none' }}
                        content={
                          <DarkNavyTimelineTooltip
                            cityName={cityName}
                            isDemo={airQuality.isDemo}
                          />
                        }
                      />
                      <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                      {nowTickLabel && (
                        <ReferenceLine
                          x={nowTickLabel}
                          stroke="#0B192C"
                          strokeDasharray="3 3"
                          label={{
                            value: 'Forecast Boundary',
                            position: 'top',
                            fill: '#0B192C',
                            fontSize: 10,
                          }}
                        />
                      )}
                      <Area
                        type="monotone"
                        dataKey="historicalAqi"
                        name="Historical US AQI"
                        stroke="#64748B"
                        fill="#64748B"
                        fillOpacity={0.12}
                        strokeWidth={2}
                        dot={false}
                        activeDot={{ r: 5, fill: '#94A3B8', stroke: '#0B192C', strokeWidth: 2 }}
                        connectNulls={false}
                      />
                      <Area
                        type="monotone"
                        dataKey="observedAqi"
                        name="Observed US AQI"
                        stroke="#0B192C"
                        fill="#0B192C"
                        fillOpacity={0.1}
                        strokeWidth={2.5}
                        dot={false}
                        activeDot={{ r: 6, fill: '#14B8A6', stroke: '#0B192C', strokeWidth: 2 }}
                        connectNulls={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="forecastAqi"
                        name="Forecast US AQI"
                        stroke="#0F766E"
                        strokeWidth={2.25}
                        strokeDasharray="5 4"
                        dot={false}
                        activeDot={{ r: 6, fill: '#14B8A6', stroke: '#0B192C', strokeWidth: 2 }}
                        connectNulls={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="flex h-64 flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-6 text-center">
                  <AlertTriangle className="h-5 w-5 text-amber-600" aria-hidden="true" />
                  <p className="mt-2 text-sm font-medium text-slate-900">
                    Historical &amp; Forecast Series Unavailable
                  </p>
                  <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500">
                    Open-Meteo did not return valid hourly US AQI records for these coordinates.
                  </p>
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
