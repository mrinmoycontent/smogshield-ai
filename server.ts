import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const GEMINI_MODEL = 'gemini-4-hydrogen';
const GEMINI_FALLBACK_MODEL = 'gemini-3.1-flash-lite';
const SERVER_BOOT_TIME_MS = Date.now();

type ReadingClassification = 'historical' | 'observed' | 'forecast';

interface FamilyProfilePayload {
  isConfigured: boolean;
  city: string;
  householdSize: number | null;
  vulnerableGroups: string[];
  outdoorActivity: string;
  commuteMethod: string;
  airPurifier: string;
  lifestylePreferences: string;
}

interface HourlyPoint {
  time: string;
  usAqi: number | null;
  europeanAqi: number | null;
  pm25: number | null;
  pm10: number | null;
  ozone: number | null;
  nitrogenDioxide: number | null;
  sulphurDioxide: number | null;
  carbonMonoxide: number | null;
  classification: ReadingClassification;
  kind: ReadingClassification;
}

interface RawHourlyArrays {
  time: string[];
  us_aqi: Array<number | null>;
  european_aqi: Array<number | null>;
  pm2_5: Array<number | null>;
  pm10: Array<number | null>;
  ozone: Array<number | null>;
  nitrogen_dioxide: Array<number | null>;
  sulphur_dioxide: Array<number | null>;
  carbon_monoxide: Array<number | null>;
}

interface HistoricalDailySummary {
  date: string;
  avgUsAqi: number | null;
  minUsAqi: number | null;
  maxUsAqi: number | null;
  avgPm25: number | null;
  avgPm10: number | null;
  validHours: number;
}

interface CalculatedAirQualitySummary {
  dailyDate: string | null;
  dailyAverageUsAqi: number | null;
  validDailyAqiCount: number;
  overallAverageUsAqi: number | null;
  minUsAqi: number | null;
  minUsAqiTime: string | null;
  maxUsAqi: number | null;
  maxUsAqiTime: string | null;
  avgPm25: number | null;
  avgPm10: number | null;
  aqiTrend: 'rising' | 'falling' | 'stable' | 'insufficient_data';
  pm25Trend: 'rising' | 'falling' | 'stable' | 'insufficient_data';
  pm10Trend: 'rising' | 'falling' | 'stable' | 'insufficient_data';
  historicalCount: number;
  observedCount: number;
  forecastCount: number;
  missingCurrentFields: string[];
}

interface AirQualitySnapshotPayload {
  locationName: string;
  latitude: number;
  longitude: number;
  timezone?: string;
  fetchedAt: string;
  isDemo?: boolean;
  selectedRange?: string;
  current: {
    usAqi: number | null;
    europeanAqi: number | null;
    pm25: number | null;
    pm10: number | null;
    nitrogenDioxide: number | null;
    ozone: number | null;
    sulphurDioxide: number | null;
    carbonMonoxide: number | null;
    time: string | null;
  };
  calculatedSummary?: CalculatedAirQualitySummary | null;
  hourlySummary?: {
    minAqi: number | null;
    maxAqi: number | null;
    bestWindowLabel: string | null;
    morningAqi: number | null;
    afternoonAqi: number | null;
    eveningAqi: number | null;
  };
  rawHourlyArrays?: RawHourlyArrays | null;
  hourlyRecords?: HourlyPoint[];
}

interface ChatHistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

type SecretSource = 'process.env' | '.env.local' | '.env' | 'none';

interface ResolvedGeminiSecret {
  apiKey: string | null;
  source: SecretSource;
  hadPlaceholder: boolean;
}

const PLACEHOLDER_API_KEYS = new Set([
  'MY_GEMINI_API_KEY',
  'YOUR_GEMINI_API_KEY',
  'GEMINI_API_KEY',
  'CHANGEME',
  'REPLACE_ME',
]);

function normalizeApiKeyValue(raw: string | undefined): { key: string | null; isPlaceholder: boolean } {
  if (typeof raw !== 'string') {
    return { key: null, isPlaceholder: false };
  }
  let cleaned = raw.trim();
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  if (!cleaned) {
    return { key: null, isPlaceholder: false };
  }
  if (PLACEHOLDER_API_KEYS.has(cleaned.toUpperCase())) {
    return { key: null, isPlaceholder: true };
  }
  return { key: cleaned, isPlaceholder: false };
}

function readSecretFromEnvFile(
  filename: '.env.local' | '.env'
): { key: string | null; isPlaceholder: boolean; mtimeMs: number } | null {
  try {
    const filePath = path.resolve(process.cwd(), filename);
    if (!fs.existsSync(filePath)) return null;
    const stat = fs.statSync(filePath);
    const parsed = dotenv.parse(fs.readFileSync(filePath, 'utf8'));
    if (!Object.prototype.hasOwnProperty.call(parsed, 'GEMINI_API_KEY')) {
      return null;
    }
    const normalized = normalizeApiKeyValue(parsed.GEMINI_API_KEY);
    return { ...normalized, mtimeMs: stat.mtimeMs };
  } catch {
    return null;
  }
}

/**
 * Resolves the latest GEMINI_API_KEY dynamically per request so updated secrets
 * are picked up without caching a stale client instance.
 */
function resolveGeminiApiKey(): ResolvedGeminiSecret {
  const envCandidate = normalizeApiKeyValue(process.env.GEMINI_API_KEY);
  const envLocalCandidate = readSecretFromEnvFile('.env.local');
  const dotEnvCandidate = readSecretFromEnvFile('.env');

  // If a local .env.local or .env file was updated on disk after server boot with a valid key,
  // prefer the fresher file value so edits take effect immediately.
  for (const [source, candidate] of [
    ['.env.local', envLocalCandidate],
    ['.env', dotEnvCandidate],
  ] as const) {
    if (candidate?.key && candidate.mtimeMs > SERVER_BOOT_TIME_MS) {
      return { apiKey: candidate.key, source, hadPlaceholder: false };
    }
  }

  // Standard AI Studio / Cloud Run runtime secret injected into process.env.GEMINI_API_KEY
  if (envCandidate.key) {
    return { apiKey: envCandidate.key, source: 'process.env', hadPlaceholder: false };
  }

  if (envLocalCandidate?.key) {
    return { apiKey: envLocalCandidate.key, source: '.env.local', hadPlaceholder: false };
  }

  if (dotEnvCandidate?.key) {
    return { apiKey: dotEnvCandidate.key, source: '.env', hadPlaceholder: false };
  }

  return {
    apiKey: null,
    source: 'none',
    hadPlaceholder: Boolean(
      envCandidate.isPlaceholder || envLocalCandidate?.isPlaceholder || dotEnvCandidate?.isPlaceholder
    ),
  };
}

function getGeminiClient(): { client: GoogleGenAI | null; secret: ResolvedGeminiSecret } {
  const secret = resolveGeminiApiKey();
  if (!secret.apiKey) {
    return { client: null, secret };
  }
  return {
    client: new GoogleGenAI({
      apiKey: secret.apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    }),
    secret,
  };
}

function sanitizeString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLen);
}

function sanitizeProfile(raw: unknown): FamilyProfilePayload {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const isConfigured = Boolean(obj.isConfigured);
  const rawSize = obj.householdSize;
  const parsedSize =
    rawSize === null || rawSize === undefined || rawSize === '' ? null : Number(rawSize);
  const householdSize =
    parsedSize !== null && Number.isFinite(parsedSize) && parsedSize >= 1
      ? Math.min(20, Math.round(parsedSize))
      : null;

  const rawGroups = Array.isArray(obj.vulnerableGroups) ? obj.vulnerableGroups : [];
  const vulnerableGroups = rawGroups
    .filter((g): g is string => typeof g === 'string')
    .map((g) => sanitizeString(g, 60))
    .filter(Boolean)
    .slice(0, 8);

  return {
    isConfigured,
    city: sanitizeString(obj.city, 100),
    householdSize,
    vulnerableGroups,
    outdoorActivity: sanitizeString(obj.outdoorActivity, 140),
    commuteMethod: sanitizeString(obj.commuteMethod, 100),
    airPurifier: sanitizeString(obj.airPurifier, 100),
    lifestylePreferences: sanitizeString(obj.lifestylePreferences, 240),
  };
}

function sanitizeRawHourlyForAi(snapshot: AirQualitySnapshotPayload | null) {
  if (!snapshot) return null;

  const numOrNull = (v: unknown): number | null =>
    typeof v === 'number' && Number.isFinite(v) ? v : null;

  const validRecords = Array.isArray(snapshot.hourlyRecords)
    ? snapshot.hourlyRecords.slice(-72).map((pt) => ({
        time: sanitizeString(pt.time, 32),
        classification:
          pt.classification === 'historical' ||
          pt.classification === 'observed' ||
          pt.classification === 'forecast'
            ? pt.classification
            : 'forecast',
        us_aqi: numOrNull(pt.usAqi),
        european_aqi: numOrNull(pt.europeanAqi),
        pm2_5: numOrNull(pt.pm25),
        pm10: numOrNull(pt.pm10),
        ozone: numOrNull(pt.ozone),
        nitrogen_dioxide: numOrNull(pt.nitrogenDioxide),
        sulphur_dioxide: numOrNull(pt.sulphurDioxide),
        carbon_monoxide: numOrNull(pt.carbonMonoxide),
      }))
    : [];

  const rawArrays = snapshot.rawHourlyArrays
    ? {
        time: Array.isArray(snapshot.rawHourlyArrays.time)
          ? snapshot.rawHourlyArrays.time.slice(-72).map((t) => sanitizeString(t, 32))
          : [],
        us_aqi: Array.isArray(snapshot.rawHourlyArrays.us_aqi)
          ? snapshot.rawHourlyArrays.us_aqi.slice(-72).map(numOrNull)
          : [],
        european_aqi: Array.isArray(snapshot.rawHourlyArrays.european_aqi)
          ? snapshot.rawHourlyArrays.european_aqi.slice(-72).map(numOrNull)
          : [],
        pm2_5: Array.isArray(snapshot.rawHourlyArrays.pm2_5)
          ? snapshot.rawHourlyArrays.pm2_5.slice(-72).map(numOrNull)
          : [],
        pm10: Array.isArray(snapshot.rawHourlyArrays.pm10)
          ? snapshot.rawHourlyArrays.pm10.slice(-72).map(numOrNull)
          : [],
        ozone: Array.isArray(snapshot.rawHourlyArrays.ozone)
          ? snapshot.rawHourlyArrays.ozone.slice(-72).map(numOrNull)
          : [],
        nitrogen_dioxide: Array.isArray(snapshot.rawHourlyArrays.nitrogen_dioxide)
          ? snapshot.rawHourlyArrays.nitrogen_dioxide.slice(-72).map(numOrNull)
          : [],
        sulphur_dioxide: Array.isArray(snapshot.rawHourlyArrays.sulphur_dioxide)
          ? snapshot.rawHourlyArrays.sulphur_dioxide.slice(-72).map(numOrNull)
          : [],
        carbon_monoxide: Array.isArray(snapshot.rawHourlyArrays.carbon_monoxide)
          ? snapshot.rawHourlyArrays.carbon_monoxide.slice(-72).map(numOrNull)
          : [],
      }
    : null;

  return {
    location: sanitizeString(snapshot.locationName, 120),
    coordinates: { lat: snapshot.latitude, lon: snapshot.longitude },
    timezone: sanitizeString(snapshot.timezone ?? 'Asia/Kolkata', 60),
    mode: snapshot.isDemo ? 'DEMO_SAMPLE_SCENARIO' : 'LIVE_OPEN_METEO',
    fetchedAt: sanitizeString(snapshot.fetchedAt, 40),
    selectedRange: sanitizeString(snapshot.selectedRange ?? '24h', 20),
    currentReadings: snapshot.current,
    calculatedSummary: snapshot.calculatedSummary ?? null,
    hourlySummary: snapshot.hourlySummary ?? null,
    rawHourlyArrays: rawArrays,
    classifiedHourlyRecords: validRecords,
  };
}

interface GeminiErrorDiagnosis {
  category:
    | 'auth_invalid'
    | 'auth_forbidden'
    | 'quota_exceeded'
    | 'model_not_found'
    | 'bad_request'
    | 'upstream_error';
  httpStatus: number | null;
  errorCode: string | null;
  redactedMessage: string;
  userMessage: string;
}

function redactSensitiveText(input: string, activeSecret?: string | null): string {
  let text = input;
  if (activeSecret) {
    text = text.split(activeSecret).join('[REDACTED_KEY]');
  }
  return text
    .replace(/AIza[0-9A-Za-z_-]{10,}/g, '[REDACTED_KEY]')
    .replace(/([?&](?:key|api_key)=)[^&\s"']+/gi, '$1[REDACTED_KEY]')
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]+/gi, '$1[REDACTED_TOKEN]');
}

function classifyGeminiError(err: unknown, activeSecret?: string | null): GeminiErrorDiagnosis {
  const errObj = err && typeof err === 'object' ? (err as Record<string, unknown>) : {};
  const nestedError =
    errObj.error && typeof errObj.error === 'object'
      ? (errObj.error as Record<string, unknown>)
      : null;

  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof errObj.message === 'string'
        ? errObj.message
        : String(err);
  const redactedMessage = redactSensitiveText(rawMessage, activeSecret).slice(0, 320);
  const lower = redactedMessage.toLowerCase();

  let httpStatus: number | null = null;
  for (const candidate of [errObj.status, errObj.statusCode, nestedError?.code]) {
    if (typeof candidate === 'number' && Number.isFinite(candidate)) {
      httpStatus = candidate;
      break;
    }
  }
  if (httpStatus === null) {
    const codeMatch = redactedMessage.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
    if (codeMatch) {
      httpStatus = Number(codeMatch[1]);
    }
  }

  let errorCode: string | null = null;
  if (typeof nestedError?.status === 'string') {
    errorCode = nestedError.status;
  } else if (typeof errObj.code === 'string') {
    errorCode = errObj.code;
  } else {
    const rpcMatch = redactedMessage.match(
      /\b(API_KEY_INVALID|UNAUTHENTICATED|PERMISSION_DENIED|RESOURCE_EXHAUSTED|NOT_FOUND|INVALID_ARGUMENT|FAILED_PRECONDITION)\b/
    );
    if (rpcMatch) {
      errorCode = rpcMatch[1];
    }
  }

  const isInvalidKey =
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('invalid api key') ||
    lower.includes('api key expired') ||
    lower.includes('unauthenticated') ||
    httpStatus === 401;

  if (isInvalidKey) {
    return {
      category: 'auth_invalid',
      httpStatus: httpStatus ?? 401,
      errorCode: errorCode ?? 'API_KEY_INVALID',
      redactedMessage,
      userMessage:
        'Gemini API authentication failed (invalid or expired key). Verify GEMINI_API_KEY in Settings > Secrets and restart the server.',
    };
  }

  const isForbidden =
    lower.includes('permission_denied') ||
    lower.includes('api_key_http_referrer_blocked') ||
    lower.includes('api_key_service_blocked') ||
    httpStatus === 403;

  if (isForbidden) {
    return {
      category: 'auth_forbidden',
      httpStatus: httpStatus ?? 403,
      errorCode: errorCode ?? 'PERMISSION_DENIED',
      redactedMessage,
      userMessage:
        'Gemini API rejected access for this key (permission denied or restricted). Verify GEMINI_API_KEY permissions in Settings > Secrets.',
    };
  }

  if (lower.includes('resource_exhausted') || httpStatus === 429 || lower.includes('quota')) {
    return {
      category: 'quota_exceeded',
      httpStatus: httpStatus ?? 429,
      errorCode: errorCode ?? 'RESOURCE_EXHAUSTED',
      redactedMessage,
      userMessage:
        'Gemini API quota reached for the configured key. Wait briefly or verify your GEMINI_API_KEY quota tier in Settings > Secrets.',
    };
  }

  if (lower.includes('not_found') || httpStatus === 404) {
    return {
      category: 'model_not_found',
      httpStatus: httpStatus ?? 404,
      errorCode: errorCode ?? 'NOT_FOUND',
      redactedMessage,
      userMessage: `Configured Gemini model (${GEMINI_MODEL}) was not found or is unavailable for this key. Showing evidence-based fallback guidance below.`,
    };
  }

  if (httpStatus === 400 || lower.includes('invalid_argument')) {
    return {
      category: 'bad_request',
      httpStatus: httpStatus ?? 400,
      errorCode: errorCode ?? 'INVALID_ARGUMENT',
      redactedMessage,
      userMessage:
        'Gemini API rejected the request format. Showing evidence-based fallback guidance grounded in your air quality data.',
    };
  }

  return {
    category: 'upstream_error',
    httpStatus,
    errorCode,
    redactedMessage,
    userMessage:
      'Could not reach the Gemini AI service right now. Showing evidence-based fallback guidance grounded in your air quality data.',
  };
}

function logGeminiFailure(
  route: string,
  model: string,
  secret: ResolvedGeminiSecret,
  diagnosis: GeminiErrorDiagnosis
): void {
  console.error(
    JSON.stringify({
      level: 'error',
      event: 'gemini_request_failed',
      timestamp: new Date().toISOString(),
      route,
      model,
      keyConfigured: Boolean(secret.apiKey),
      keySource: secret.source,
      keyLength: secret.apiKey ? secret.apiKey.length : 0,
      hadPlaceholder: secret.hadPlaceholder,
      category: diagnosis.category,
      httpStatus: diagnosis.httpStatus,
      errorCode: diagnosis.errorCode,
      message: diagnosis.redactedMessage,
    })
  );
}

async function callWithRetry<T>(fn: () => Promise<T>, maxRetries = 1): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      const errStatus =
        err && typeof err === 'object' && typeof (err as { status?: unknown }).status === 'number'
          ? (err as { status: number }).status
          : null;
      const isNonRetryable =
        errStatus === 400 ||
        errStatus === 401 ||
        errStatus === 403 ||
        errStatus === 404 ||
        errStatus === 429 ||
        msg.includes('api_key_invalid') ||
        msg.includes('api key not valid') ||
        msg.includes('invalid api key') ||
        msg.includes('api key expired') ||
        msg.includes('unauthenticated') ||
        msg.includes('permission_denied') ||
        msg.includes('resource_exhausted') ||
        msg.includes('quota') ||
        msg.includes('400') ||
        msg.includes('401') ||
        msg.includes('403') ||
        msg.includes('404') ||
        msg.includes('429');
      if (isNonRetryable || attempt === maxRetries) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 450 * Math.pow(2, attempt)));
    }
  }
  throw lastError;
}

function getAqiSeverityLabel(aqi: number | null): string {
  if (aqi === null || !Number.isFinite(aqi)) return 'Unavailable';
  if (aqi <= 50) return 'Good';
  if (aqi <= 100) return 'Moderate';
  if (aqi <= 150) return 'Unhealthy for Sensitive Groups';
  if (aqi <= 200) return 'Unhealthy';
  if (aqi <= 300) return 'Very Unhealthy';
  return 'Hazardous';
}

function computeTrendDirection(values: Array<number | null>): 'rising' | 'falling' | 'stable' | 'insufficient_data' {
  const valid = values.filter((v): v is number => v !== null && Number.isFinite(v));
  if (valid.length < 4) return 'insufficient_data';
  const split = Math.floor(valid.length / 2);
  const firstHalf = valid.slice(0, split);
  const secondHalf = valid.slice(split);
  const avg1 = firstHalf.reduce((s, v) => s + v, 0) / firstHalf.length;
  const avg2 = secondHalf.reduce((s, v) => s + v, 0) / secondHalf.length;
  const diff = avg2 - avg1;
  const threshold = Math.max(3, avg1 * 0.08);
  if (diff > threshold) return 'rising';
  if (diff < -threshold) return 'falling';
  return 'stable';
}

function buildCalculatedSummary(
  allHourly: HourlyPoint[],
  currentTime: string | null,
  currentReadings: Record<string, number | null>
): CalculatedAirQualitySummary {
  const dailyDate = currentTime ? currentTime.slice(0, 10) : null;
  const dailyAqiValues = dailyDate
    ? allHourly
        .filter((pt) => pt.time.startsWith(dailyDate) && pt.usAqi !== null)
        .map((pt) => pt.usAqi as number)
    : [];

  const allValidAqi = allHourly.filter((pt) => pt.usAqi !== null);
  const allValidPm25 = allHourly
    .map((pt) => pt.pm25)
    .filter((v): v is number => v !== null);
  const allValidPm10 = allHourly
    .map((pt) => pt.pm10)
    .filter((v): v is number => v !== null);

  let minPoint: HourlyPoint | null = null;
  let maxPoint: HourlyPoint | null = null;
  for (const pt of allValidAqi) {
    const val = pt.usAqi as number;
    if (minPoint === null || val < (minPoint.usAqi as number)) minPoint = pt;
    if (maxPoint === null || val > (maxPoint.usAqi as number)) maxPoint = pt;
  }

  const missingCurrentFields = Object.entries(currentReadings)
    .filter(([, value]) => value === null)
    .map(([key]) => key);

  return {
    dailyDate,
    dailyAverageUsAqi:
      dailyAqiValues.length > 0
        ? Math.round((dailyAqiValues.reduce((s, n) => s + n, 0) / dailyAqiValues.length) * 10) / 10
        : null,
    validDailyAqiCount: dailyAqiValues.length,
    overallAverageUsAqi:
      allValidAqi.length > 0
        ? Math.round(
            (allValidAqi.reduce((s, pt) => s + (pt.usAqi as number), 0) / allValidAqi.length) * 10
          ) / 10
        : null,
    minUsAqi: minPoint && minPoint.usAqi !== null ? Math.round(minPoint.usAqi) : null,
    minUsAqiTime: minPoint ? minPoint.time : null,
    maxUsAqi: maxPoint && maxPoint.usAqi !== null ? Math.round(maxPoint.usAqi) : null,
    maxUsAqiTime: maxPoint ? maxPoint.time : null,
    avgPm25:
      allValidPm25.length > 0
        ? Math.round((allValidPm25.reduce((s, n) => s + n, 0) / allValidPm25.length) * 10) / 10
        : null,
    avgPm10:
      allValidPm10.length > 0
        ? Math.round((allValidPm10.reduce((s, n) => s + n, 0) / allValidPm10.length) * 10) / 10
        : null,
    aqiTrend: computeTrendDirection(allHourly.map((pt) => pt.usAqi)),
    pm25Trend: computeTrendDirection(allHourly.map((pt) => pt.pm25)),
    pm10Trend: computeTrendDirection(allHourly.map((pt) => pt.pm10)),
    historicalCount: allHourly.filter((pt) => pt.classification === 'historical').length,
    observedCount: allHourly.filter((pt) => pt.classification === 'observed').length,
    forecastCount: allHourly.filter((pt) => pt.classification === 'forecast').length,
    missingCurrentFields,
  };
}

function buildFallbackAssistantResponse(
  message: string,
  profile: FamilyProfilePayload,
  airQuality: AirQualitySnapshotPayload | null
) {
  const aqi = airQuality?.current.usAqi ?? null;
  const pm25 = airQuality?.current.pm25 ?? null;
  const severity = getAqiSeverityLabel(aqi);
  const locationLabel = airQuality?.locationName || profile.city || 'your selected location';
  const hasVulnerable = profile.vulnerableGroups.length > 0;
  const hasPurifier =
    Boolean(profile.airPurifier) && profile.airPurifier.toLowerCase() !== 'none';

  const dailyAvgText =
    airQuality?.calculatedSummary?.dailyAverageUsAqi !== null &&
    airQuality?.calculatedSummary?.dailyAverageUsAqi !== undefined
      ? ` Daily valid hourly mean US AQI is ${airQuality.calculatedSummary.dailyAverageUsAqi} (range ${
          airQuality.calculatedSummary.minUsAqi ?? 'N/A'
        }–${airQuality.calculatedSummary.maxUsAqi ?? 'N/A'}).`
      : '';

  const aqiContext =
    aqi !== null
      ? `Current observed US AQI in ${locationLabel} is ${Math.round(aqi)} (${severity})${
          pm25 !== null ? ` with PM2.5 at ${pm25.toFixed(1)} µg/m³` : ''
        }.${dailyAvgText}`
      : `Live air quality readings are currently unavailable for ${locationLabel}, so these precautions apply standard urban air-quality safeguards until live data reconnects.`;

  const isSevere = aqi !== null && aqi > 150;
  const isModerate = aqi !== null && aqi > 50 && aqi <= 150;
  const activityPhrase = profile.outdoorActivity || 'routine outdoor activities';
  const householdPhrase =
    profile.householdSize !== null
      ? `your ${profile.householdSize}-person household`
      : 'your household';

  const recommendations = [
    {
      title: isSevere ? 'Shift outdoor activity indoors' : 'Time outdoor exposure carefully',
      action: isSevere
        ? `Pause vigorous outdoor routines (${activityPhrase}) and switch to low-dust indoor exercise. For essential outdoor travel, wear a well-fitted N95/KN95/FFP2 respirator.`
        : isModerate
          ? `Schedule ${activityPhrase} during the lowest-pollution window (${
              airQuality?.hourlySummary?.bestWindowLabel || 'midday'
            }) and avoid busy traffic corridors.`
          : `Outdoor air quality is currently favorable for ${activityPhrase}; continue checking hourly updates as conditions evolve.`,
      reasoning:
        'Fine particulate matter (PM2.5) penetrates deep into the lungs and bloodstream; elevated breathing rates during exertion multiply inhaled particle doses.',
      priority: isSevere ? 'High' : isModerate ? 'Medium' : 'Low',
    },
    {
      title: 'Protect indoor air quality',
      action: hasPurifier
        ? `Keep windows closed during pollution peaks and run your HEPA air purifier (${profile.airPurifier}) continuously on a steady low-to-medium setting, especially in sleeping areas. Use an externally vented hood while cooking.`
        : 'Keep exterior doors and windows closed during peak pollution hours, seal drafts, avoid burning incense or candles, and run a vented kitchen exhaust hood during cooking. A certified True HEPA purifier is the most effective mechanical option for bedrooms.',
      reasoning:
        'Indoor PM2.5 rises rapidly from outdoor leakage and indoor combustion sources such as frying, gas stoves, or incense. Houseplants alone cannot meaningfully reduce fine particulate levels.',
      priority: isSevere ? 'High' : 'Medium',
    },
    {
      title: 'Lower-emission commuting adjustment',
      action:
        profile.commuteMethod &&
        (profile.commuteMethod.toLowerCase().includes('car') ||
          profile.commuteMethod.toLowerCase().includes('motorbike'))
          ? 'Where practical, consolidate errands, carpool, or switch to public transit. Inside vehicles during elevated pollution, enable cabin air recirculation.'
          : 'Prioritize public transit, carpooling, or zero-emission trips during cleaner hours, avoid idling roadside stops, and wear particulate protection near heavy traffic when AQI exceeds 150.',
      reasoning:
        'Tailpipe nitrogen dioxide and brake/tire particulates concentrate right at street level while contributing to cumulative regional emissions over time.',
      priority: 'Medium',
    },
  ];

  const vulnerableGuidance = hasVulnerable
    ? `Priority protection for ${profile.vulnerableGroups.join(', ')}: ${
        isSevere
          ? 'Keep vulnerable household members indoors in the cleanest filtered room, ensure rescue medications or inhalers are immediately accessible, and watch for coughing, wheezing, or shortness of breath.'
          : 'Reduce prolonged outdoor exertion near roadways and prioritize clean indoor bedroom air overnight.'
      }`
    : 'If your household includes children, older adults, pregnant individuals, or anyone with asthma or heart conditions, update your Household Profile on the left for more specific guidance.';

  return {
    reply: `${aqiContext} Based on your question ("${message.slice(
      0,
      120
    )}") and ${householdPhrase}, here is a structured plan grounded in the validated hourly telemetry.`,
    recommendations,
    vulnerableGuidance,
    disclaimer:
      'Informational environmental guidance only — not a medical diagnosis. Consult a qualified clinician or seek urgent care for breathing difficulty, chest tightness, or worsening respiratory symptoms.',
  };
}

function classifyWindowTimeOfDay(windowLabel: string | null): {
  periodLabel: string;
  isAfternoon: boolean;
} {
  if (!windowLabel) return { periodLabel: 'unspecified period', isAfternoon: false };
  const match = windowLabel.match(/^(\d{2}):/);
  if (!match) return { periodLabel: 'unspecified period', isAfternoon: false };
  const startHour = Number(match[1]);
  if (startHour >= 12 && startHour <= 17) {
    return { periodLabel: 'afternoon', isAfternoon: true };
  }
  if (startHour >= 6 && startHour <= 11) {
    return { periodLabel: 'morning', isAfternoon: false };
  }
  if (startHour >= 18 && startHour <= 23) {
    return { periodLabel: 'evening / night', isAfternoon: false };
  }
  return { periodLabel: 'overnight / early morning', isAfternoon: false };
}

function buildFallbackDailyBrief(
  profile: FamilyProfilePayload,
  airQuality: AirQualitySnapshotPayload | null
) {
  const aqi = airQuality?.current.usAqi ?? null;
  const severity = getAqiSeverityLabel(aqi);
  const locationLabel = airQuality?.locationName || profile.city || 'selected location';
  const isSevere = aqi !== null && aqi > 150;
  const isModerate = aqi !== null && aqi > 50 && aqi <= 150;
  const bestWindow = airQuality?.hourlySummary?.bestWindowLabel ?? null;
  const bestWindowMeta = classifyWindowTimeOfDay(bestWindow);
  const morningAqi = airQuality?.hourlySummary?.morningAqi ?? aqi;
  const afternoonAqi = airQuality?.hourlySummary?.afternoonAqi ?? aqi;
  const eveningAqi = airQuality?.hourlySummary?.eveningAqi ?? aqi;
  const householdContext =
    profile.householdSize !== null
      ? `Tailored for your ${profile.householdSize}-person household.`
      : 'Add your household profile in the AI Assistant tab to further personalize guidance.';

  const alertHeadline =
    aqi === null
      ? 'Live air quality feed pending — standard urban air precautions active'
      : isSevere
        ? `${severity} air quality (AQI ${Math.round(aqi)}) — minimize outdoor exposure and filter indoor air`
        : isModerate
          ? `${severity} air quality (AQI ${Math.round(aqi)}) — sensitive individuals should pace outdoor activity`
          : `Good air quality (AQI ${Math.round(aqi)}) — favorable conditions for outdoor activity and ventilation`;

  const afternoonAction =
    afternoonAqi !== null && afternoonAqi <= 120
      ? bestWindow && bestWindowMeta.isAfternoon
        ? `Afternoon hourly readings reach their lowest window around ${bestWindow}; open opposite windows briefly for 10–15 minutes to flush indoor CO₂, then close before evening traffic builds.`
        : `Afternoon hourly mean AQI is ~${Math.round(
            afternoonAqi
          )} (12:00–17:00). Pace prolonged roadside exertion and monitor hourly updates before ventilating indoors; note that the lowest-AQI window in the hourly dataset (${
            bestWindow ? `${bestWindow}, ${bestWindowMeta.periodLabel}` : 'outside midday'
          }) occurs outside afternoon hours.`
      : 'Outdoor pollution remains elevated during afternoon hours (12:00–17:00); keep windows closed, run HEPA purification if available, and complete daily movement indoors.';

  const afternoonHeadline =
    afternoonAqi !== null && afternoonAqi <= 120
      ? bestWindow && bestWindowMeta.isAfternoon
        ? `Brief afternoon cross-ventilation window (${bestWindow})`
        : 'Manage afternoon outdoor exposure using 12:00–17:00 readings'
      : 'Maintain filtered indoor air and shift exercise indoors';

  const afternoonReasoning =
    afternoonAqi !== null && afternoonAqi <= 120
      ? bestWindow && bestWindowMeta.isAfternoon
        ? 'Actual hourly data shows the lowest AQI dip occurring during afternoon hours, making brief cross-ventilation safer when outdoor readings remain moderate.'
        : 'Afternoon air quality reflects daytime traffic and photochemical activity rather than automatically representing the lowest-AQI window of the day; guidance stays anchored strictly to actual 12:00–17:00 hourly readings.'
      : 'Elevated afternoon particulate or ozone levels increase respiratory load during exertion; keeping indoor air filtered lowers cumulative exposure.';

  const dailyActions = [
    {
      period: 'Morning',
      timeWindow: '06:00 – 11:00',
      severityNote:
        morningAqi !== null ? `Hourly mean AQI ~${Math.round(morningAqi)}` : 'Hourly data unavailable',
      headline: isSevere
        ? 'Keep windows sealed during morning inversion'
        : 'Check street-level air quality before commuting',
      action: isSevere
        ? 'Avoid early-morning outdoor walks or roadside idling; keep bedroom doors closed with HEPA filtration running and use N95/FFP2 masks for unavoidable commutes.'
        : 'Prefer public transit or shared rides, avoid lingering along arterial roads during rush hour, and run kitchen exhaust while preparing breakfast.',
      reasoning:
        'Cooler overnight and morning boundary layers often trap vehicle and heating emissions closer to ground level until daytime warming disperses them.',
    },
    {
      period: 'Afternoon',
      timeWindow: '12:00 – 17:00',
      severityNote:
        afternoonAqi !== null
          ? `Hourly mean AQI ~${Math.round(afternoonAqi)}`
          : 'Hourly data unavailable',
      headline: afternoonHeadline,
      action: afternoonAction,
      reasoning: afternoonReasoning,
    },
    {
      period: 'Evening',
      timeWindow: '18:00 – 23:00',
      severityNote:
        eveningAqi !== null ? `Hourly mean AQI ~${Math.round(eveningAqi)}` : 'Hourly data unavailable',
      headline: 'Prepare clean bedroom air before overnight hours',
      action:
        'Ventilate cooking fumes directly outdoors, skip incense or candles, damp-wipe dusty surfaces, and pre-run bedroom filtration 1–2 hours before sleep.',
      reasoning:
        'Evening cooking spikes indoor PM2.5 right as cooler air traps outdoor smog near ground level; clean bedroom air lowers 8 hours of overnight lung exposure.',
    },
  ];

  const routines = [
    {
      category: 'Commuting Alternatives',
      title: 'Eliminate unnecessary short vehicle trips and combine errands',
      action:
        'Consolidate local errands into a single trip and replace short solo car trips under 3 km with walking or cycling when local AQI is under 100.',
      reasoning:
        'Cold-start short combustion trips emit disproportionately high NO₂ and CO₂ per kilometer; reducing trip frequency lowers cumulative emissions.',
      bestTimeWindow: bestWindow
        ? `${bestWindow} (${bestWindowMeta.periodLabel}, lowest AQI)`
        : 'Lower-AQI daylight hours',
      suggestedImpactAction: 'avoided_trip',
    },
    {
      category: 'Public Transport & Shared Mobility',
      title: 'Shift routine commutes to public transit or carpooling',
      action:
        profile.commuteMethod && profile.commuteMethod.toLowerCase().includes('car')
          ? 'Coordinate a 2–3 person carpool or use metro/bus on workdays, and turn off engines instead of idling at drop-offs.'
          : 'Continue prioritizing metro, bus, or shared mobility; wait back from curb traffic lanes and use cabin recirculation in shared rides during high smog.',
      reasoning:
        'Shifting solo car commutes to rail, bus, or carpooling substantially lowers per-passenger tailpipe CO₂e under typical passenger-transport assumptions.',
      bestTimeWindow: 'Peak commute hours',
      suggestedImpactAction: 'transit_switch',
    },
    {
      category: 'Indoor Exercise',
      title: isSevere
        ? 'Move full workout routine indoors today'
        : 'Keep high-intensity cardio away from congested roads',
      action: isSevere
        ? 'Swap outdoor running or cycling for a 30-minute indoor bodyweight, yoga, or mobility session in a low-dust room.'
        : 'Exercise in parks away from busy roads during lower-AQI daytime hours, or shift indoors immediately if AQI climbs past 150.',
      reasoning:
        'Vigorous breathing increases inhaled air volume 4–8×, drawing fine PM2.5 deeper into lung tissue during polluted conditions.',
      bestTimeWindow: isSevere ? 'Anytime indoors' : 'Lower-AQI daytime hours',
      suggestedImpactAction: 'indoor_workout_no_drive',
    },
    {
      category: 'Energy-Efficient Household',
      title: 'Reduce household electricity waste and draft losses',
      action:
        'Unplug idle standby loads, shift heavy appliances off peak, seal window drafts with weatherstripping, and avoid unnecessary electric space-heater or AC runtime.',
      reasoning:
        'Cutting avoidable household kWh lowers indirect grid electricity emissions while weatherstripping simultaneously blocks outdoor particulate infiltration.',
      bestTimeWindow: 'Evening & overnight',
      suggestedImpactAction: 'electricity_reduction',
    },
    {
      category: 'Sustainable Daily Activities',
      title: 'Adopt low-smoke covered cooking and zero-burn yard habits',
      action:
        'Use covered pots and electric/induction kettles with exhaust ventilation to reduce fuel use and cooking smoke, and compost garden waste instead of burning.',
      reasoning:
        'Covered low-smoke cooking curbs both indoor PM2.5 spikes and fuel demand, while avoiding open biomass burning prevents dense localized smoke plumes.',
      bestTimeWindow: 'Meal preparation hours',
      suggestedImpactAction: 'clean_cooking',
    },
  ];

  return {
    alertHeadline,
    alertSummary:
      aqi !== null
        ? `Grounded in ${locationLabel} readings (US AQI ${Math.round(aqi)}, ${severity}). ${householdContext}`
        : `Live readings unavailable for ${locationLabel}; showing conservative precautions until Open-Meteo data loads.`,
    dailyActions,
    routines,
  };
}

function aggregateHistoricalDaily(points: HourlyPoint[]): HistoricalDailySummary[] {
  const byDate = new Map<string, HourlyPoint[]>();
  for (const pt of points) {
    const dateKey = pt.time.slice(0, 10);
    const list = byDate.get(dateKey);
    if (list) {
      list.push(pt);
    } else {
      byDate.set(dateKey, [pt]);
    }
  }

  const summaries: HistoricalDailySummary[] = [];
  for (const [date, pts] of byDate.entries()) {
    const aqis = pts.map((p) => p.usAqi).filter((v): v is number => v !== null);
    const pm25s = pts.map((p) => p.pm25).filter((v): v is number => v !== null);
    const pm10s = pts.map((p) => p.pm10).filter((v): v is number => v !== null);

    const avg = (arr: number[]): number | null =>
      arr.length > 0 ? Math.round((arr.reduce((s, n) => s + n, 0) / arr.length) * 10) / 10 : null;

    summaries.push({
      date,
      avgUsAqi: aqis.length > 0 ? Math.round((aqis.reduce((s, n) => s + n, 0) / aqis.length) * 10) / 10 : null,
      minUsAqi: aqis.length > 0 ? Math.round(Math.min(...aqis)) : null,
      maxUsAqi: aqis.length > 0 ? Math.round(Math.max(...aqis)) : null,
      avgPm25: avg(pm25s),
      avgPm10: avg(pm10s),
      validHours: aqis.length,
    });
  }

  return summaries.sort((a, b) => a.date.localeCompare(b.date));
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    const secret = resolveGeminiApiKey();
    res.json({
      ok: true,
      geminiConfigured: secret.apiKey !== null,
      geminiModel: GEMINI_MODEL,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/geocode', async (req: Request, res: Response) => {
    const query = sanitizeString(req.query.q, 80);
    if (query.length < 2) {
      res.status(400).json({ error: 'Please enter at least 2 characters to search for a city.' });
      return;
    }

    try {
      const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
      url.searchParams.set('name', query);
      url.searchParams.set('count', '6');
      url.searchParams.set('language', 'en');
      url.searchParams.set('format', 'json');
      url.searchParams.set('countryCode', 'IN');

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const upstream = await fetch(url.toString(), { signal: controller.signal });
      clearTimeout(timeout);

      if (!upstream.ok) {
        res.status(502).json({ error: 'Geocoding service temporarily unavailable.' });
        return;
      }

      const data = (await upstream.json()) as {
        results?: Array<{
          id: number;
          name: string;
          admin1?: string;
          country?: string;
          country_code?: string;
          latitude: number;
          longitude: number;
          timezone?: string;
        }>;
      };

      const results = (data.results ?? [])
        .filter((item) => item.country_code === 'IN')
        .map((item) => ({
          id: String(item.id),
          name: item.name,
          admin1: item.admin1 ?? '',
          country: item.country ?? 'India',
          country_code: 'IN',
          latitude: item.latitude,
          longitude: item.longitude,
          timezone: item.timezone ?? 'Asia/Kolkata',
        }));

      res.json({ results });
    } catch {
      res.status(503).json({
        error: 'Could not reach city search service. Please try again or pick a preset city.',
      });
    }
  });

  app.get('/api/reverse-geocode', async (req: Request, res: Response) => {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      lat < -90 ||
      lat > 90 ||
      lon < -180 ||
      lon > 180
    ) {
      res.status(400).json({ error: 'Invalid coordinates.' });
      return;
    }

    try {
      const url = new URL('https://nominatim.openstreetmap.org/reverse');
      url.searchParams.set('format', 'jsonv2');
      url.searchParams.set('lat', lat.toFixed(4));
      url.searchParams.set('lon', lon.toFixed(4));
      url.searchParams.set('zoom', '10');

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const upstream = await fetch(url.toString(), {
        signal: controller.signal,
        headers: {
          'User-Agent': 'SmogShieldAI/1.0 (air-quality-companion)',
          Accept: 'application/json',
        },
      });
      clearTimeout(timeout);

      if (!upstream.ok) {
        res.json({ name: `Location (${lat.toFixed(2)}, ${lon.toFixed(2)})`, admin1: '', country: '' });
        return;
      }

      const payload = (await upstream.json()) as {
        address?: {
          city?: string;
          town?: string;
          village?: string;
          county?: string;
          state?: string;
          country?: string;
        };
      };
      const addr = payload.address ?? {};
      const cityName =
        addr.city ||
        addr.town ||
        addr.village ||
        addr.county ||
        `Location (${lat.toFixed(2)}, ${lon.toFixed(2)})`;
      res.json({
        name: cityName,
        admin1: addr.state ?? '',
        country: addr.country ?? '',
      });
    } catch {
      res.json({ name: `Location (${lat.toFixed(2)}, ${lon.toFixed(2)})`, admin1: '', country: '' });
    }
  });

  // Real-time + hourly + historical Open-Meteo Air Quality API proxy
  // Default parameters: past_days=1, forecast_days=1, timezone=Asia/Kolkata
  // Supports optional past_days (1..7) and forecast_days (1..2) for 7-Day analytics without fabricating history.
  app.get('/api/air-quality', async (req: Request, res: Response) => {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      lat < -90 ||
      lat > 90 ||
      lon < -180 ||
      lon > 180
    ) {
      res.status(400).json({
        error: 'Valid latitude (-90 to 90) and longitude (-180 to 180) are required.',
      });
      return;
    }

    const rawPastDays = Number(req.query.past_days);
    const pastDays = Number.isFinite(rawPastDays)
      ? Math.max(1, Math.min(7, Math.round(rawPastDays)))
      : 1;
    const rawForecastDays = Number(req.query.forecast_days);
    const forecastDays = Number.isFinite(rawForecastDays)
      ? Math.max(1, Math.min(2, Math.round(rawForecastDays)))
      : 1;
    const requestedTz = sanitizeString(req.query.timezone, 50) || 'Asia/Kolkata';

    const VARIABLES =
      'us_aqi,european_aqi,pm2_5,pm10,ozone,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide';

    try {
      const url = new URL('https://air-quality-api.open-meteo.com/v1/air-quality');
      url.searchParams.set('latitude', lat.toFixed(4));
      url.searchParams.set('longitude', lon.toFixed(4));
      url.searchParams.set('current', VARIABLES);
      url.searchParams.set('hourly', VARIABLES);
      url.searchParams.set('past_days', String(pastDays));
      url.searchParams.set('forecast_days', String(forecastDays));
      url.searchParams.set('timezone', requestedTz);

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(url.toString(), { signal: controller.signal });
      clearTimeout(timeout);

      if (!upstream.ok) {
        res.status(502).json({
          error: `Open-Meteo Air Quality API returned status ${upstream.status}. Live readings could not be retrieved.`,
        });
        return;
      }

      const raw = (await upstream.json()) as {
        latitude: number;
        longitude: number;
        timezone?: string;
        timezone_abbreviation?: string;
        current?: Record<string, number | string | null | undefined>;
        hourly?: {
          time?: string[];
          us_aqi?: Array<number | null>;
          european_aqi?: Array<number | null>;
          pm2_5?: Array<number | null>;
          pm10?: Array<number | null>;
          ozone?: Array<number | null>;
          nitrogen_dioxide?: Array<number | null>;
          sulphur_dioxide?: Array<number | null>;
          carbon_monoxide?: Array<number | null>;
        };
      };

      const numOrNull = (v: unknown): number | null =>
        typeof v === 'number' && Number.isFinite(v) ? v : null;

      const currentTime = typeof raw.current?.time === 'string' ? raw.current.time : null;
      const times = Array.isArray(raw.hourly?.time) ? raw.hourly.time : [];

      const rawHourlyArrays: RawHourlyArrays = {
        time: times,
        us_aqi: times.map((_, i) => numOrNull(raw.hourly?.us_aqi?.[i])),
        european_aqi: times.map((_, i) => numOrNull(raw.hourly?.european_aqi?.[i])),
        pm2_5: times.map((_, i) => numOrNull(raw.hourly?.pm2_5?.[i])),
        pm10: times.map((_, i) => numOrNull(raw.hourly?.pm10?.[i])),
        ozone: times.map((_, i) => numOrNull(raw.hourly?.ozone?.[i])),
        nitrogen_dioxide: times.map((_, i) => numOrNull(raw.hourly?.nitrogen_dioxide?.[i])),
        sulphur_dioxide: times.map((_, i) => numOrNull(raw.hourly?.sulphur_dioxide?.[i])),
        carbon_monoxide: times.map((_, i) => numOrNull(raw.hourly?.carbon_monoxide?.[i])),
      };

      const currentHourBoundary = currentTime ? `${currentTime.slice(0, 13)}:00` : null;
      const currentDate = currentTime ? currentTime.slice(0, 10) : null;

      let currentIdx = -1;
      if (currentHourBoundary && times.length > 0) {
        currentIdx = times.findIndex((t) => t === currentHourBoundary);
        if (currentIdx < 0) {
          // Find the latest timestamp <= currentHourBoundary
          for (let i = times.length - 1; i >= 0; i--) {
            if (times[i] <= currentHourBoundary) {
              currentIdx = i;
              break;
            }
          }
        }
      }
      if (currentIdx < 0 && times.length > 0) {
        currentIdx = Math.min(times.length - 1, Math.floor(times.length / 2));
      }

      const hourlyRecords: HourlyPoint[] = times.map((time, i) => {
        let classification: ReadingClassification = 'forecast';
        if (currentHourBoundary && currentDate) {
          if (time.slice(0, 10) < currentDate) {
            classification = 'historical';
          } else if (time <= currentHourBoundary) {
            classification = 'observed';
          } else {
            classification = 'forecast';
          }
        } else if (i < currentIdx) {
          classification = 'historical';
        } else if (i === currentIdx) {
          classification = 'observed';
        } else {
          classification = 'forecast';
        }

        return {
          time,
          usAqi: rawHourlyArrays.us_aqi[i],
          europeanAqi: rawHourlyArrays.european_aqi[i],
          pm25: rawHourlyArrays.pm2_5[i],
          pm10: rawHourlyArrays.pm10[i],
          ozone: rawHourlyArrays.ozone[i],
          nitrogenDioxide: rawHourlyArrays.nitrogen_dioxide[i],
          sulphurDioxide: rawHourlyArrays.sulphur_dioxide[i],
          carbonMonoxide: rawHourlyArrays.carbon_monoxide[i],
          classification,
          kind: classification,
        };
      });

      const currentReadings = {
        usAqi: numOrNull(raw.current?.us_aqi),
        europeanAqi: numOrNull(raw.current?.european_aqi),
        pm25: numOrNull(raw.current?.pm2_5),
        pm10: numOrNull(raw.current?.pm10),
        nitrogenDioxide: numOrNull(raw.current?.nitrogen_dioxide),
        ozone: numOrNull(raw.current?.ozone),
        sulphurDioxide: numOrNull(raw.current?.sulphur_dioxide),
        carbonMonoxide: numOrNull(raw.current?.carbon_monoxide),
        dust: null as number | null,
      };

      // Dashboard 24h window starting from currentIdx (or trailing 24h if near end of forecast_days=1)
      const dashEnd = Math.min(hourlyRecords.length, currentIdx + 24);
      const dashStart = Math.max(0, dashEnd - 24);
      const hourly = hourlyRecords.slice(dashStart, dashEnd);

      // 24h analytics window centered around current hour
      const centeredEnd = Math.min(hourlyRecords.length, currentIdx + 12);
      const centeredStart = Math.max(0, centeredEnd - 24);
      const analytics24h = hourlyRecords.slice(centeredStart, centeredEnd);

      const historicalHourly = hourlyRecords.filter(
        (pt) => pt.classification === 'historical' || pt.classification === 'observed'
      );
      const historicalDaily = aggregateHistoricalDaily(historicalHourly);
      const hasHistoricalData = historicalHourly.some(
        (pt) => pt.usAqi !== null || pt.pm25 !== null || pt.pm10 !== null
      );
      const forecastHourly = hourlyRecords.filter((pt) => pt.classification === 'forecast');

      const calculatedSummary = buildCalculatedSummary(
        hourlyRecords,
        currentTime,
        {
          us_aqi: currentReadings.usAqi,
          european_aqi: currentReadings.europeanAqi,
          pm2_5: currentReadings.pm25,
          pm10: currentReadings.pm10,
          ozone: currentReadings.ozone,
          nitrogen_dioxide: currentReadings.nitrogenDioxide,
          sulphur_dioxide: currentReadings.sulphurDioxide,
          carbon_monoxide: currentReadings.carbonMonoxide,
        }
      );

      res.json({
        requestedLatitude: lat,
        requestedLongitude: lon,
        latitude: raw.latitude ?? lat,
        longitude: raw.longitude ?? lon,
        timezone: raw.timezone ?? requestedTz,
        timezoneAbbreviation: raw.timezone_abbreviation ?? 'IST',
        pastDaysLoaded: pastDays,
        forecastDaysLoaded: forecastDays,
        source: 'Open-Meteo Air Quality API (CAMS / Global Models)',
        fetchedAt: new Date().toISOString(),
        isDemo: false,
        hasHistoricalData,
        current: {
          time: currentTime,
          ...currentReadings,
        },
        rawHourlyArrays,
        hourlyRecords,
        calculatedSummary,
        hourly,
        analytics24h,
        historicalHourly,
        historicalDaily,
        forecastHourly,
      });
    } catch {
      res.status(503).json({
        error:
          'Unable to reach Open-Meteo Air Quality API. Check network connectivity, retry, or explore the clearly labelled Demo Mode.',
      });
    }
  });

  // Gemini AI Family Safety Assistant (receives raw hourly arrays + calculated summaries)
  app.post('/api/ai/assistant', async (req: Request, res: Response) => {
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const message = sanitizeString(body.message, 1200);
    if (!message) {
      res.status(400).json({ error: 'Please enter a question or request.' });
      return;
    }

    const profile = sanitizeProfile(body.profile);
    const airQuality =
      body.airQuality && typeof body.airQuality === 'object'
        ? (body.airQuality as AirQualitySnapshotPayload)
        : null;

    const rawHistory = Array.isArray(body.history) ? body.history : [];
    const history: ChatHistoryTurn[] = rawHistory
      .filter(
        (item): item is ChatHistoryTurn =>
          Boolean(item) &&
          typeof item === 'object' &&
          ((item as ChatHistoryTurn).role === 'user' ||
            (item as ChatHistoryTurn).role === 'assistant') &&
          typeof (item as ChatHistoryTurn).text === 'string'
      )
      .slice(-8)
      .map((item) => ({
        role: item.role,
        text: sanitizeString(item.text, 600),
      }));

    const { client: ai, secret } = getGeminiClient();
    if (!ai) {
      console.warn(
        JSON.stringify({
          level: 'warn',
          event: 'gemini_key_missing',
          timestamp: new Date().toISOString(),
          route: '/api/ai/assistant',
          model: GEMINI_MODEL,
          keyConfigured: false,
          keySource: secret.source,
          hadPlaceholder: secret.hadPlaceholder,
        })
      );
      res.json({
        status: 'fallback',
        aiError: secret.hadPlaceholder
          ? 'GEMINI_API_KEY is still set to a placeholder value. Update GEMINI_API_KEY in Settings > Secrets and restart the server. Showing rule-based fallback guidance.'
          : 'GEMINI_API_KEY is not configured in the server environment (Settings > Secrets). Showing rule-based fallback guidance.',
        data: buildFallbackAssistantResponse(message, profile, airQuality),
      });
      return;
    }

    const systemInstruction = `You are SmogShield AI, an evidence-based environmental health and urban air quality advisor helping families navigate smog and urban air pollution.
Strict rules you MUST follow:
1. Ground every recommendation strictly in the provided current readings, raw hourly Open-Meteo arrays (classified as historical, observed, or forecast), and pre-calculated summaries.
2. NEVER invent, guess, alter, or fabricate AQI readings, pollutant concentrations, timestamps, or household details. If any reading is null or listed in missingCurrentFields, explicitly identify it as missing/unavailable—never treat null as 0.
3. NEVER claim forecast readings are observed measurements; clearly distinguish observed/historical readings from forecast values.
4. NEVER claim medical diagnosis, prescribe medication, or replace clinical care. Always include a concise non-medical disclaimer.
5. Explain WHY each recommendation matters.
6. Always address vulnerable household members explicitly when listed in the profile.
7. NEVER claim that indoor houseplants alone can meaningfully purify indoor household air.
8. NEVER claim that an individual's low-emission action directly reduces their measured local AQI.`;

    const contextBlock = JSON.stringify(
      {
        householdProfile: profile.isConfigured
          ? profile
          : {
              note: 'User has not saved custom household details yet; do not invent family size or vulnerable members.',
              city: profile.city || airQuality?.locationName || 'Not specified',
            },
        airQualityTelemetry: sanitizeRawHourlyForAi(airQuality) ?? 'UNAVAILABLE',
        recentConversation: history,
        userQuestion: message,
      },
      null,
      2
    );

    const assistantSchema = {
      type: Type.OBJECT,
      properties: {
        reply: {
          type: Type.STRING,
          description:
            'Direct, calm, conversational answer grounded strictly in the provided telemetry (2-4 sentences).',
        },
        recommendations: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: 'Short action title (4-8 words).' },
              action: {
                type: Type.STRING,
                description: 'Concrete practical step tailored to the household.',
              },
              reasoning: {
                type: Type.STRING,
                description: 'Clear explanation of why this action matters.',
              },
              priority: { type: Type.STRING, description: 'One of: High, Medium, Low' },
            },
            required: ['title', 'action', 'reasoning', 'priority'],
          },
        },
        vulnerableGuidance: {
          type: Type.STRING,
          description:
            'Specific protective guidance for vulnerable household members (or general note if none specified).',
        },
        disclaimer: {
          type: Type.STRING,
          description:
            'Concise statement clarifying this is environmental guidance, not medical diagnosis.',
        },
      },
      required: ['reply', 'recommendations', 'vulnerableGuidance', 'disclaimer'],
    };

    const promptContents = `Analyze the validated raw Open-Meteo hourly telemetry, calculated summaries, and household context below, then answer the user's question in structured JSON.\n\n${contextBlock}`;

    const candidateModels = [GEMINI_MODEL, GEMINI_FALLBACK_MODEL];
    let lastDiagnosis: GeminiErrorDiagnosis | null = null;

    for (let i = 0; i < candidateModels.length; i++) {
      const modelName = candidateModels[i];
      try {
        const response = await callWithRetry(() =>
          ai.models.generateContent({
            model: modelName,
            contents: promptContents,
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
              responseSchema: assistantSchema,
            },
          })
        );

        const rawText = (response.text ?? '').trim();
        const parsed = JSON.parse(rawText);
        res.json({
          status: 'gemini',
          model: modelName,
          data: parsed,
        });
        return;
      } catch (err) {
        const diagnosis = classifyGeminiError(err, secret.apiKey);
        lastDiagnosis = diagnosis;
        logGeminiFailure('/api/ai/assistant', modelName, secret, diagnosis);

        // Only try the secondary supported model when the primary model is unavailable or quota-limited.
        // Authentication errors (invalid/forbidden key) fail fast without unnecessary extra requests.
        const shouldTryNextModel =
          i === 0 &&
          (diagnosis.category === 'quota_exceeded' || diagnosis.category === 'model_not_found');
        if (!shouldTryNextModel) {
          break;
        }
      }
    }

    res.json({
      status: 'fallback',
      aiError:
        lastDiagnosis?.userMessage ??
        'Could not reach the Gemini AI service right now. Showing evidence-based fallback guidance grounded in your air quality data.',
      data: buildFallbackAssistantResponse(message, profile, airQuality),
    });
  });

  // Evidence-based Daily Brief (completely independent of Gemini; uses actual Open-Meteo readings & household profile)
  app.post('/api/ai/daily-brief', (req: Request, res: Response) => {
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const profile = sanitizeProfile(body.profile);
    const airQuality =
      body.airQuality && typeof body.airQuality === 'object'
        ? (body.airQuality as AirQualitySnapshotPayload)
        : null;

    res.json({
      status: 'deterministic',
      data: buildFallbackDailyBrief(profile, airQuality),
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    const bootSecret = resolveGeminiApiKey();
    console.log(
      JSON.stringify({
        level: 'info',
        event: 'server_started',
        timestamp: new Date().toISOString(),
        url: `http://0.0.0.0:${PORT}`,
        geminiConfigured: Boolean(bootSecret.apiKey),
        keySource: bootSecret.source,
        hadPlaceholder: bootSecret.hadPlaceholder,
        geminiModel: GEMINI_MODEL,
      })
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
