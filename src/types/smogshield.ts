export type ActiveModule =
  | 'dashboard'
  | 'analytics'
  | 'assistant'
  | 'routine'
  | 'indoor'
  | 'impact';

export type AnalyticsTimeRange = '6h' | '12h' | '24h' | '48h' | '7d';

export type ReadingClassification = 'historical' | 'observed' | 'forecast';

export interface LocationInfo {
  name: string;
  admin1: string;
  country: string;
  country_code?: string;
  latitude: number;
  longitude: number;
  source: 'geolocation' | 'search' | 'preset' | 'demo';
}

export interface CurrentPollutants {
  time: string | null;
  usAqi: number | null;
  europeanAqi: number | null;
  pm25: number | null;
  pm10: number | null;
  nitrogenDioxide: number | null;
  ozone: number | null;
  sulphurDioxide: number | null;
  carbonMonoxide: number | null;
  dust: number | null;
}

export interface HourlyAirQualityPoint {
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
  kind?: ReadingClassification;
}

export interface RawHourlyArrays {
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

export interface HistoricalDailyPoint {
  date: string;
  avgUsAqi: number | null;
  minUsAqi: number | null;
  maxUsAqi: number | null;
  avgPm25: number | null;
  avgPm10: number | null;
  validHours: number;
}

export interface CalculatedAirQualitySummary {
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

export interface AirQualityData {
  requestedLatitude?: number;
  requestedLongitude?: number;
  latitude: number;
  longitude: number;
  timezone: string;
  timezoneAbbreviation: string;
  pastDaysLoaded?: number;
  forecastDaysLoaded?: number;
  source: string;
  fetchedAt: string;
  isDemo: boolean;
  demoScenarioLabel?: string;
  hasHistoricalData: boolean;
  current: CurrentPollutants;
  rawHourlyArrays: RawHourlyArrays;
  hourlyRecords: HourlyAirQualityPoint[];
  calculatedSummary: CalculatedAirQualitySummary;
  hourly: HourlyAirQualityPoint[];
  analytics24h: HourlyAirQualityPoint[];
  historicalHourly: HourlyAirQualityPoint[];
  historicalDaily: HistoricalDailyPoint[];
  forecastHourly: HourlyAirQualityPoint[];
}

export interface FamilyProfile {
  isConfigured: boolean;
  city: string;
  householdSize: number | null;
  vulnerableGroups: string[];
  outdoorActivity: string;
  commuteMethod: string;
  airPurifier: string;
  lifestylePreferences: string;
}

export interface AssistantRecommendation {
  title: string;
  action: string;
  reasoning: string;
  priority: 'High' | 'Medium' | 'Low' | string;
}

export interface AssistantStructuredPayload {
  reply: string;
  recommendations: AssistantRecommendation[];
  vulnerableGuidance: string;
  disclaimer: string;
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  timestamp: string;
  text: string;
  structured?: AssistantStructuredPayload;
  source?: 'gemini' | 'fallback';
  aiError?: string;
}

export interface DailyActionSlot {
  period: 'Morning' | 'Afternoon' | 'Evening' | string;
  timeWindow: string;
  severityNote: string;
  headline: string;
  action: string;
  reasoning: string;
}

export interface RoutineRecommendation {
  category: string;
  title: string;
  action: string;
  reasoning: string;
  bestTimeWindow: string;
  suggestedImpactAction: ImpactActionType;
}

export interface DailyBriefData {
  alertHeadline: string;
  alertSummary: string;
  dailyActions: DailyActionSlot[];
  routines: RoutineRecommendation[];
}

export type ImpactActionType =
  | 'transit_switch'
  | 'carpool'
  | 'walk_bike'
  | 'avoided_trip'
  | 'electricity_reduction'
  | 'indoor_workout_no_drive'
  | 'heating_reduction'
  | 'clean_cooking'
  | 'no_waste_burn';

export type EmissionFactorOverrides = Partial<Record<ImpactActionType, number>>;

export interface ImpactActionLog {
  id: string;
  date: string;
  createdAt: string;
  type: ImpactActionType;
  label: string;
  category: 'Mobility' | 'Energy' | 'Household';
  quantity: number;
  unit: string;
  emissionFactorUsed: number;
  estimatedCo2Kg: number;
  formulaNote: string;
  notes?: string;
}
