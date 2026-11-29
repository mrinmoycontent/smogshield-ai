import type {
  AirQualityData,
  AnalyticsTimeRange,
  HourlyAirQualityPoint,
  LocationInfo,
  RawHourlyArrays,
} from '../types/smogshield';

export interface AqiSeverityMeta {
  level: string;
  shortLabel: string;
  textColor: string;
  accentBar: string;
  surfaceTint: string;
  borderTint: string;
  generalGuidance: string;
  sensitiveGuidance: string;
}

export const PRESET_CITIES: LocationInfo[] = [
  {
    name: 'Bengaluru',
    admin1: 'Karnataka',
    country: 'India',
    country_code: 'IN',
    latitude: 12.9716,
    longitude: 77.5946,
    source: 'preset',
  },
  {
    name: 'Delhi',
    admin1: 'Delhi',
    country: 'India',
    country_code: 'IN',
    latitude: 28.6139,
    longitude: 77.209,
    source: 'preset',
  },
  {
    name: 'Mumbai',
    admin1: 'Maharashtra',
    country: 'India',
    country_code: 'IN',
    latitude: 19.076,
    longitude: 72.8777,
    source: 'preset',
  },
  {
    name: 'Chennai',
    admin1: 'Tamil Nadu',
    country: 'India',
    country_code: 'IN',
    latitude: 13.0827,
    longitude: 80.2707,
    source: 'preset',
  },
  {
    name: 'Kolkata',
    admin1: 'West Bengal',
    country: 'India',
    country_code: 'IN',
    latitude: 22.5726,
    longitude: 88.3639,
    source: 'preset',
  },
  {
    name: 'Hyderabad',
    admin1: 'Telangana',
    country: 'India',
    country_code: 'IN',
    latitude: 17.385,
    longitude: 78.4867,
    source: 'preset',
  },
  {
    name: 'Pune',
    admin1: 'Maharashtra',
    country: 'India',
    country_code: 'IN',
    latitude: 18.5204,
    longitude: 73.8567,
    source: 'preset',
  },
];

export const ANALYTICS_TIME_RANGES: Array<{
  id: AnalyticsTimeRange;
  label: string;
  targetHours: number;
}> = [
  { id: '6h', label: '6 Hours', targetHours: 6 },
  { id: '12h', label: '12 Hours', targetHours: 12 },
  { id: '24h', label: '24 Hours', targetHours: 24 },
  { id: '48h', label: '48 Hours', targetHours: 48 },
  { id: '7d', label: '7 Days', targetHours: 168 },
];

export function getRangeLabel(range: AnalyticsTimeRange): string {
  return ANALYTICS_TIME_RANGES.find((r) => r.id === range)?.label ?? '24 Hours';
}

export function filterHourlyRecordsByRange(
  airQuality: AirQualityData | null,
  range: AnalyticsTimeRange
): HourlyAirQualityPoint[] {
  if (!airQuality) return [];
  const all = airQuality.hourlyRecords?.length > 0 ? airQuality.hourlyRecords : airQuality.hourly;
  if (all.length === 0) return [];

  const targetHours = ANALYTICS_TIME_RANGES.find((r) => r.id === range)?.targetHours ?? 24;
  if (all.length <= targetHours) {
    return all;
  }

  const currentHourBoundary = airQuality.current.time
    ? `${airQuality.current.time.slice(0, 13)}:00`
    : null;
  let currentIdx = currentHourBoundary
    ? all.findIndex((pt) => pt.time === currentHourBoundary)
    : -1;
  if (currentIdx < 0 && currentHourBoundary) {
    for (let i = all.length - 1; i >= 0; i--) {
      if (all[i].time <= currentHourBoundary) {
        currentIdx = i;
        break;
      }
    }
  }
  if (currentIdx < 0) {
    currentIdx = Math.floor(all.length / 2);
  }

  if (range === '48h' || range === '7d') {
    // Take the latest contiguous chronological window ending at the last available forecast record
    return all.slice(Math.max(0, all.length - targetHours));
  }

  // Center 6h, 12h, and 24h windows around the actual current hour so observed & forecast are both visible
  const futureSlots = Math.floor(targetHours / 2);
  const endIdx = Math.min(all.length, currentIdx + futureSlots);
  const startIdx = Math.max(0, endIdx - targetHours);
  return all.slice(startIdx, endIdx);
}

export interface RangeTrendSummary {
  rangeLabel: string;
  totalPoints: number;
  validAqiPoints: number;
  meanUsAqi: number | null;
  dailyAverageUsAqi: number | null;
  validDailyAqiCount: number;
  minUsAqi: number | null;
  minUsAqiTime: string | null;
  maxUsAqi: number | null;
  maxUsAqiTime: string | null;
  meanPm25: number | null;
  meanPm10: number | null;
  meanNo2: number | null;
  meanOzone: number | null;
  meanSo2: number | null;
  meanCo: number | null;
  historicalCount: number;
  observedCount: number;
  forecastCount: number;
  startTime: string | null;
  endTime: string | null;
}

export function computeRangeTrendSummary(
  records: HourlyAirQualityPoint[],
  range: AnalyticsTimeRange,
  currentTime: string | null
): RangeTrendSummary {
  const meanOf = (vals: Array<number | null>): number | null => {
    const valid = vals.filter((v): v is number => v !== null && Number.isFinite(v));
    if (valid.length === 0) return null;
    return Math.round((valid.reduce((s, n) => s + n, 0) / valid.length) * 10) / 10;
  };

  const validAqiRecords = records.filter((pt) => pt.usAqi !== null);
  let minPt: HourlyAirQualityPoint | null = null;
  let maxPt: HourlyAirQualityPoint | null = null;
  for (const pt of validAqiRecords) {
    const val = pt.usAqi as number;
    if (minPt === null || val < (minPt.usAqi as number)) minPt = pt;
    if (maxPt === null || val > (maxPt.usAqi as number)) maxPt = pt;
  }

  const todayDate = currentTime ? currentTime.slice(0, 10) : null;
  const dailyValidAqi = todayDate
    ? records
        .filter((pt) => pt.time.startsWith(todayDate) && pt.usAqi !== null)
        .map((pt) => pt.usAqi as number)
    : [];

  return {
    rangeLabel: getRangeLabel(range),
    totalPoints: records.length,
    validAqiPoints: validAqiRecords.length,
    meanUsAqi: meanOf(records.map((r) => r.usAqi)),
    dailyAverageUsAqi:
      dailyValidAqi.length > 0
        ? Math.round((dailyValidAqi.reduce((s, n) => s + n, 0) / dailyValidAqi.length) * 10) / 10
        : null,
    validDailyAqiCount: dailyValidAqi.length,
    minUsAqi: minPt && minPt.usAqi !== null ? Math.round(minPt.usAqi) : null,
    minUsAqiTime: minPt ? minPt.time : null,
    maxUsAqi: maxPt && maxPt.usAqi !== null ? Math.round(maxPt.usAqi) : null,
    maxUsAqiTime: maxPt ? maxPt.time : null,
    meanPm25: meanOf(records.map((r) => r.pm25)),
    meanPm10: meanOf(records.map((r) => r.pm10)),
    meanNo2: meanOf(records.map((r) => r.nitrogenDioxide)),
    meanOzone: meanOf(records.map((r) => r.ozone)),
    meanSo2: meanOf(records.map((r) => r.sulphurDioxide)),
    meanCo: meanOf(records.map((r) => r.carbonMonoxide)),
    historicalCount: records.filter((r) => r.classification === 'historical').length,
    observedCount: records.filter((r) => r.classification === 'observed').length,
    forecastCount: records.filter((r) => r.classification === 'forecast').length,
    startTime: records[0]?.time ?? null,
    endTime: records[records.length - 1]?.time ?? null,
  };
}

export function getAqiSeverityMeta(usAqi: number | null): AqiSeverityMeta {
  if (usAqi === null || !Number.isFinite(usAqi)) {
    return {
      level: 'Data Unavailable',
      shortLabel: 'Unavailable',
      textColor: 'text-slate-700',
      accentBar: 'bg-slate-400',
      surfaceTint: 'bg-slate-50',
      borderTint: 'border-slate-200',
      generalGuidance:
        'Live AQI reading is currently unavailable. Retry fetching data or check a nearby city.',
      sensitiveGuidance:
        'Take standard urban air-quality precautions until verified readings resume.',
    };
  }
  if (usAqi <= 50) {
    return {
      level: 'Good',
      shortLabel: 'Good',
      textColor: 'text-emerald-800',
      accentBar: 'bg-emerald-600',
      surfaceTint: 'bg-emerald-50/70',
      borderTint: 'border-emerald-200',
      generalGuidance:
        'Air quality poses minimal health risk. Suitable for outdoor activities and natural cross-ventilation.',
      sensitiveGuidance: 'Safe for children, older adults, and people with respiratory conditions.',
    };
  }
  if (usAqi <= 100) {
    return {
      level: 'Moderate',
      shortLabel: 'Moderate',
      textColor: 'text-amber-800',
      accentBar: 'bg-amber-500',
      surfaceTint: 'bg-amber-50/70',
      borderTint: 'border-amber-200',
      generalGuidance:
        'Acceptable for most people, though fine particles near traffic corridors may cause mild irritation.',
      sensitiveGuidance:
        'Unusually sensitive individuals and people with asthma should shorten prolonged roadside exertion.',
    };
  }
  if (usAqi <= 150) {
    return {
      level: 'Unhealthy for Sensitive Groups',
      shortLabel: 'Sensitive Alert',
      textColor: 'text-orange-800',
      accentBar: 'bg-orange-600',
      surfaceTint: 'bg-orange-50/70',
      borderTint: 'border-orange-200',
      generalGuidance:
        'General public is less likely to be affected, but reducing heavy outdoor exercise is advisable.',
      sensitiveGuidance:
        'Children, older adults, and people with asthma or heart disease should limit outdoor exertion and keep rescue inhalers handy.',
    };
  }
  if (usAqi <= 200) {
    return {
      level: 'Unhealthy',
      shortLabel: 'Unhealthy',
      textColor: 'text-red-800',
      accentBar: 'bg-red-600',
      surfaceTint: 'bg-red-50/70',
      borderTint: 'border-red-200',
      generalGuidance:
        'Everyone may begin experiencing airway irritation. Move strenuous workouts indoors and keep windows closed.',
      sensitiveGuidance:
        'Vulnerable family members should stay indoors in filtered air and wear well-fitted N95/FFP2 masks for essential trips.',
    };
  }
  if (usAqi <= 300) {
    return {
      level: 'Very Unhealthy',
      shortLabel: 'Very Unhealthy',
      textColor: 'text-purple-900',
      accentBar: 'bg-purple-700',
      surfaceTint: 'bg-purple-50/70',
      borderTint: 'border-purple-200',
      generalGuidance:
        'Health alert: significant winter smog accumulation. Avoid outdoor exertion, seal drafts, and run True HEPA air purification.',
      sensitiveGuidance:
        'Children, seniors, and anyone with respiratory or cardiac conditions should remain indoors with continuous HEPA filtration.',
    };
  }
  return {
    level: 'Hazardous',
    shortLabel: 'Hazardous',
    textColor: 'text-rose-950',
    accentBar: 'bg-rose-800',
    surfaceTint: 'bg-rose-50',
    borderTint: 'border-rose-300',
    generalGuidance:
      'Emergency pollution conditions. Avoid all outdoor exposure, keep windows sealed, and create a HEPA-filtered clean room.',
    sensitiveGuidance:
      'Strict indoor shelter advised; contact a clinician immediately if coughing, wheezing, or shortness of breath develops.',
  };
}

export interface PollutantReference {
  key: 'pm25' | 'pm10' | 'nitrogenDioxide' | 'ozone';
  name: string;
  formula: string;
  unit: string;
  whoGuideline: number;
  whoPeriod: string;
  sourceNote: string;
}

export const POLLUTANT_REFERENCES: PollutantReference[] = [
  {
    key: 'pm25',
    name: 'Fine Particulates',
    formula: 'PM2.5',
    unit: 'µg/m³',
    whoGuideline: 15,
    whoPeriod: 'WHO 24-hr guideline',
    sourceNote: 'Combustion, winter heating, vehicle exhaust & secondary smog aerosols',
  },
  {
    key: 'pm10',
    name: 'Coarse Particulates',
    formula: 'PM10',
    unit: 'µg/m³',
    whoGuideline: 45,
    whoPeriod: 'WHO 24-hr guideline',
    sourceNote: 'Road dust, construction debris, brake wear & industrial emissions',
  },
  {
    key: 'nitrogenDioxide',
    name: 'Nitrogen Dioxide',
    formula: 'NO₂',
    unit: 'µg/m³',
    whoGuideline: 25,
    whoPeriod: 'WHO 24-hr guideline',
    sourceNote: 'Diesel/petrol traffic exhaust and indoor unvented gas appliances',
  },
  {
    key: 'ozone',
    name: 'Ground-Level Ozone',
    formula: 'O₃',
    unit: 'µg/m³',
    whoGuideline: 100,
    whoPeriod: 'WHO 8-hr peak',
    sourceNote: 'Photochemical reaction of NOx and VOCs in sunlight',
  },
];

export function formatHourLabel(isoString: string): string {
  const match = isoString.match(/T(\d{2}):(\d{2})/);
  if (!match) return isoString;
  return `${match[1]}:${match[2]}`;
}

export function formatShortDateTime(isoString: string): string {
  const match = isoString.match(/(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!match) return isoString;
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const monthIdx = Number(match[2]) - 1;
  const mon = months[monthIdx] ?? match[2];
  return `${mon} ${Number(match[3])}, ${match[4]}:${match[5]}`;
}

export function formatFullDateTimeIST(isoString: string): string {
  const match = isoString.match(/(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!match) return isoString;
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const mon = months[Number(match[2]) - 1] ?? match[2];
  return `${Number(match[3])} ${mon} ${match[1]}, ${match[4]}:${match[5]} IST`;
}

export function formatShortDate(dateStr: string): string {
  const match = dateStr.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return dateStr;
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const mon = months[Number(match[2]) - 1] ?? match[2];
  return `${mon} ${Number(match[3])}`;
}

export interface HourlySummaryStats {
  minAqi: number | null;
  maxAqi: number | null;
  bestWindowLabel: string | null;
  bestWindowAvgAqi: number | null;
  morningAqi: number | null;
  afternoonAqi: number | null;
  eveningAqi: number | null;
}

export function summarizeHourlyForecast(hourly: HourlyAirQualityPoint[]): HourlySummaryStats {
  const valid = hourly.filter((h) => h.usAqi !== null);
  if (valid.length === 0) {
    return {
      minAqi: null,
      maxAqi: null,
      bestWindowLabel: null,
      bestWindowAvgAqi: null,
      morningAqi: null,
      afternoonAqi: null,
      eveningAqi: null,
    };
  }

  let minAqi = Infinity;
  let maxAqi = -Infinity;
  for (const pt of valid) {
    const val = pt.usAqi as number;
    if (val < minAqi) minAqi = val;
    if (val > maxAqi) maxAqi = val;
  }

  let bestAvg = Infinity;
  let bestIdx = 0;
  for (let i = 0; i < hourly.length - 1; i++) {
    const a = hourly[i].usAqi;
    const b = hourly[i + 1].usAqi;
    if (a !== null && b !== null) {
      const avg = (a + b) / 2;
      if (avg < bestAvg) {
        bestAvg = avg;
        bestIdx = i;
      }
    }
  }

  const bestWindowLabel =
    Number.isFinite(bestAvg) && hourly[bestIdx] && hourly[bestIdx + 1]
      ? `${formatHourLabel(hourly[bestIdx].time)}–${formatHourLabel(hourly[bestIdx + 1].time)}`
      : null;

  const avgForHours = (startH: number, endH: number): number | null => {
    const bucket = hourly.filter((pt) => {
      const match = pt.time.match(/T(\d{2}):/);
      if (!match || pt.usAqi === null) return false;
      const h = Number(match[1]);
      return h >= startH && h <= endH;
    });
    if (bucket.length === 0) return null;
    return bucket.reduce((sum, p) => sum + (p.usAqi as number), 0) / bucket.length;
  };

  return {
    minAqi: Number.isFinite(minAqi) ? Math.round(minAqi) : null,
    maxAqi: Number.isFinite(maxAqi) ? Math.round(maxAqi) : null,
    bestWindowLabel,
    bestWindowAvgAqi: Number.isFinite(bestAvg) ? Math.round(bestAvg) : null,
    morningAqi: avgForHours(6, 11),
    afternoonAqi: avgForHours(12, 17),
    eveningAqi: avgForHours(18, 23),
  };
}

export function isDataStale(fetchedAt: string, thresholdMinutes = 30): boolean {
  const ts = Date.parse(fetchedAt);
  if (Number.isNaN(ts)) return true;
  return Date.now() - ts > thresholdMinutes * 60 * 1000;
}

export function formatLocationLabel(loc: LocationInfo): string {
  const parts = [loc.name, loc.admin1, loc.country].filter((p) => Boolean(p && p.trim()));
  return parts.filter((part, idx) => idx === 0 || part !== parts[idx - 1]).join(', ');
}

/**
 * Realistic, clearly labelled sample winter smog dataset for Demo Mode.
 * Never presented as live Open-Meteo telemetry, and intentionally does NOT
 * fabricate 48-hour or 7-day historical archives.
 */
export function buildDemoWinterSmogData(): { location: LocationInfo; data: AirQualityData } {
  const now = new Date();
  const baseHour = now.getHours();
  const diurnalAqi = [
    264, 272, 278, 282, 286, 290, 294, 288, 274, 248, 218, 196, 182, 174, 168, 172, 188, 214, 242,
    260, 270, 276, 278, 272,
  ];
  const diurnalPm25 = [
    214, 222, 228, 232, 236, 240, 244, 238, 224, 198, 168, 146, 132, 124, 118, 122, 138, 164, 192,
    210, 220, 226, 228, 222,
  ];

  const hourly: HourlyAirQualityPoint[] = Array.from({ length: 24 }, (_, offset) => {
    const dt = new Date(now.getTime() + offset * 3600 * 1000);
    const h = dt.getHours();
    const yyyy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const dd = String(dt.getDate()).padStart(2, '0');
    const hh = String(h).padStart(2, '0');
    const pm25 = diurnalPm25[h];
    const classification = offset === 0 ? 'observed' : 'forecast';
    return {
      time: `${yyyy}-${mm}-${dd}T${hh}:00`,
      usAqi: diurnalAqi[h],
      europeanAqi: Math.round(diurnalAqi[h] * 0.52),
      pm25,
      pm10: Math.round(pm25 * 1.48),
      nitrogenDioxide: Math.round(48 + (h >= 7 && h <= 10 ? 28 : h >= 18 && h <= 22 ? 34 : 8)),
      ozone: Math.round(24 + (h >= 12 && h <= 16 ? 38 : 6)),
      sulphurDioxide: 19.4,
      carbonMonoxide: 1420,
      classification,
      kind: classification,
    };
  });

  const rawHourlyArrays: RawHourlyArrays = {
    time: hourly.map((h) => h.time),
    us_aqi: hourly.map((h) => h.usAqi),
    european_aqi: hourly.map((h) => h.europeanAqi),
    pm2_5: hourly.map((h) => h.pm25),
    pm10: hourly.map((h) => h.pm10),
    ozone: hourly.map((h) => h.ozone),
    nitrogen_dioxide: hourly.map((h) => h.nitrogenDioxide),
    sulphur_dioxide: hourly.map((h) => h.sulphurDioxide),
    carbon_monoxide: hourly.map((h) => h.carbonMonoxide),
  };

  const currentPt = hourly[0];
  const validAqis = hourly.map((h) => h.usAqi as number);
  const avgAqi = Math.round((validAqis.reduce((s, n) => s + n, 0) / validAqis.length) * 10) / 10;

  return {
    location: {
      name: 'Winter Smog Sample Scenario',
      admin1: 'Demo Mode',
      country: 'India (Simulated Telemetry)',
      country_code: 'IN',
      latitude: 28.6139,
      longitude: 77.209,
      source: 'demo',
    },
    data: {
      requestedLatitude: 28.6139,
      requestedLongitude: 77.209,
      latitude: 28.6139,
      longitude: 77.209,
      timezone: 'Asia/Kolkata',
      timezoneAbbreviation: 'IST',
      pastDaysLoaded: 0,
      forecastDaysLoaded: 1,
      source: 'Demo Mode — Realistic Winter Smog Sample (Not Live API Data)',
      fetchedAt: now.toISOString(),
      isDemo: true,
      demoScenarioLabel: 'Severe Winter Thermal Inversion (Sample)',
      hasHistoricalData: false,
      current: {
        time: currentPt.time,
        usAqi: diurnalAqi[baseHour],
        europeanAqi: 138,
        pm25: currentPt.pm25,
        pm10: currentPt.pm10,
        nitrogenDioxide: currentPt.nitrogenDioxide,
        ozone: currentPt.ozone,
        sulphurDioxide: 19.4,
        carbonMonoxide: 1420,
        dust: null,
      },
      rawHourlyArrays,
      hourlyRecords: hourly,
      calculatedSummary: {
        dailyDate: currentPt.time.slice(0, 10),
        dailyAverageUsAqi: avgAqi,
        validDailyAqiCount: hourly.length,
        overallAverageUsAqi: avgAqi,
        minUsAqi: Math.min(...validAqis),
        minUsAqiTime: hourly.reduce((m, p) => ((p.usAqi ?? 999) < (m.usAqi ?? 999) ? p : m)).time,
        maxUsAqi: Math.max(...validAqis),
        maxUsAqiTime: hourly.reduce((m, p) => ((p.usAqi ?? -1) > (m.usAqi ?? -1) ? p : m)).time,
        avgPm25:
          Math.round((hourly.reduce((s, p) => s + (p.pm25 ?? 0), 0) / hourly.length) * 10) / 10,
        avgPm10:
          Math.round((hourly.reduce((s, p) => s + (p.pm10 ?? 0), 0) / hourly.length) * 10) / 10,
        aqiTrend: 'stable',
        pm25Trend: 'stable',
        pm10Trend: 'stable',
        historicalCount: 0,
        observedCount: 1,
        forecastCount: 23,
        missingCurrentFields: [],
      },
      hourly,
      analytics24h: hourly,
      historicalHourly: [],
      historicalDaily: [],
      forecastHourly: hourly.slice(1),
    },
  };
}
