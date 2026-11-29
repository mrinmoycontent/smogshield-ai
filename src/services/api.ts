import type {
  AirQualityData,
  AnalyticsTimeRange,
  AssistantStructuredPayload,
  DailyBriefData,
  FamilyProfile,
  LocationInfo,
} from '../types/smogshield';
import {
  filterHourlyRecordsByRange,
  formatLocationLabel,
  summarizeHourlyForecast,
} from '../utils/airQuality';

export interface GeocodeResult {
  id: string;
  name: string;
  admin1: string;
  country: string;
  country_code: string;
  latitude: number;
  longitude: number;
  timezone: string;
}

export async function searchCities(query: string): Promise<GeocodeResult[]> {
  const res = await fetch(`/api/geocode?q=${encodeURIComponent(query.trim())}`);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to search cities.');
  }
  if (!Array.isArray(data.results)) {
    return [];
  }
  return data.results.filter(
    (item: unknown): item is GeocodeResult =>
      Boolean(item) &&
      typeof item === 'object' &&
      (item as GeocodeResult).country_code === 'IN'
  );
}

export async function reverseGeocode(
  lat: number,
  lon: number
): Promise<{ name: string; admin1: string; country: string }> {
  const res = await fetch(
    `/api/reverse-geocode?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`
  );
  if (!res.ok) {
    return { name: `Location (${lat.toFixed(2)}, ${lon.toFixed(2)})`, admin1: '', country: '' };
  }
  return res.json();
}

export interface FetchAirQualityOptions {
  pastDays?: number;
  forecastDays?: number;
  timezone?: string;
  signal?: AbortSignal;
}

export async function fetchAirQuality(
  lat: number,
  lon: number,
  options: FetchAirQualityOptions = {}
): Promise<AirQualityData> {
  const params = new URLSearchParams({
    lat: String(lat),
    lon: String(lon),
    past_days: String(options.pastDays ?? 1),
    forecast_days: String(options.forecastDays ?? 1),
    timezone: options.timezone ?? 'Asia/Kolkata',
  });
  const res = await fetch(`/api/air-quality?${params.toString()}`, {
    signal: options.signal,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to load air quality data.');
  }
  return data as AirQualityData;
}

function buildAirQualitySnapshot(
  location: LocationInfo | null,
  airQuality: AirQualityData | null,
  selectedRange: AnalyticsTimeRange = '24h'
) {
  if (!airQuality) return null;
  const hourlySummary = summarizeHourlyForecast(airQuality.hourly);
  const rangedRecords = filterHourlyRecordsByRange(airQuality, selectedRange);
  const rawRecordsForAi =
    rangedRecords.length > 0 ? rangedRecords.slice(-72) : airQuality.hourlyRecords.slice(-48);

  return {
    locationName: location ? formatLocationLabel(location) : 'Selected location',
    latitude: airQuality.requestedLatitude ?? airQuality.latitude,
    longitude: airQuality.requestedLongitude ?? airQuality.longitude,
    timezone: airQuality.timezone,
    fetchedAt: airQuality.fetchedAt,
    isDemo: airQuality.isDemo,
    selectedRange,
    current: airQuality.current,
    calculatedSummary: airQuality.calculatedSummary,
    hourlySummary,
    rawHourlyArrays: {
      time: rawRecordsForAi.map((r) => r.time),
      us_aqi: rawRecordsForAi.map((r) => r.usAqi),
      european_aqi: rawRecordsForAi.map((r) => r.europeanAqi),
      pm2_5: rawRecordsForAi.map((r) => r.pm25),
      pm10: rawRecordsForAi.map((r) => r.pm10),
      ozone: rawRecordsForAi.map((r) => r.ozone),
      nitrogen_dioxide: rawRecordsForAi.map((r) => r.nitrogenDioxide),
      sulphur_dioxide: rawRecordsForAi.map((r) => r.sulphurDioxide),
      carbon_monoxide: rawRecordsForAi.map((r) => r.carbonMonoxide),
    },
    hourlyRecords: rawRecordsForAi,
  };
}

export interface AssistantApiResult {
  status: 'gemini' | 'fallback';
  model?: string;
  aiError?: string;
  data: AssistantStructuredPayload;
}

export async function askSafetyAssistant(params: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  profile: FamilyProfile;
  location: LocationInfo | null;
  airQuality: AirQualityData | null;
  selectedRange?: AnalyticsTimeRange;
}): Promise<AssistantApiResult> {
  const res = await fetch('/api/ai/assistant', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: params.message,
      history: params.history,
      profile: params.profile,
      airQuality: buildAirQualitySnapshot(
        params.location,
        params.airQuality,
        params.selectedRange ?? '24h'
      ),
    }),
  });
  const payload = await res.json();
  if (!res.ok) {
    throw new Error(payload.error || 'Assistant request failed.');
  }
  return payload as AssistantApiResult;
}

export interface DailyBriefApiResult {
  status: 'deterministic';
  data: DailyBriefData;
}

export async function fetchDailyBrief(params: {
  profile: FamilyProfile;
  location: LocationInfo | null;
  airQuality: AirQualityData | null;
  selectedRange?: AnalyticsTimeRange;
}): Promise<DailyBriefApiResult> {
  const res = await fetch('/api/ai/daily-brief', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      profile: params.profile,
      airQuality: buildAirQualitySnapshot(
        params.location,
        params.airQuality,
        params.selectedRange ?? '24h'
      ),
    }),
  });
  const payload = await res.json();
  if (!res.ok) {
    throw new Error(payload.error || 'Failed to generate daily brief.');
  }
  return payload as DailyBriefApiResult;
}
