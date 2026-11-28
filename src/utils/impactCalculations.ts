import type {
  EmissionFactorOverrides,
  ImpactActionLog,
  ImpactActionType,
} from '../types/smogshield';

export interface ImpactActionPreset {
  type: ImpactActionType;
  label: string;
  category: 'Mobility' | 'Energy' | 'Household';
  unit: string;
  inputKind: 'Distance' | 'Energy' | 'Household';
  defaultQuantity: number;
  min: number;
  max: number;
  step: number;
  co2KgPerUnit: number;
  factorUnitLabel: string;
  factorMin: number;
  factorMax: number;
  factorStep: number;
  sourceLabel: string;
  assumptionDetail: string;
}

/**
 * Transparent, user-configurable emission-avoidance default assumptions.
 * Because real-world emissions vary by vehicle type, occupancy, fuel, and local
 * electricity grid mix, default factors are explicitly labeled as configurable
 * default assumptions rather than audited single-registry measurements.
 * Users can override every factor in Emission Factor Settings.
 * Always presented as ESTIMATES — never verified measurements, and never claiming direct local AQI reduction.
 */
export const IMPACT_ACTION_PRESETS: Record<ImpactActionType, ImpactActionPreset> = {
  transit_switch: {
    type: 'transit_switch',
    label: 'Used public transport instead of a private car',
    category: 'Mobility',
    unit: 'km replaced',
    inputKind: 'Distance',
    defaultQuantity: 12,
    min: 1,
    max: 300,
    step: 1,
    co2KgPerUnit: 0.151,
    factorUnitLabel: 'kg CO₂e / km',
    factorMin: 0.02,
    factorMax: 0.5,
    factorStep: 0.005,
    sourceLabel: 'Configurable default assumption',
    assumptionDetail:
      'Configurable default assumes a petrol car baseline (0.192 kg CO₂e/km) replaced by urban metro/bus (0.041 kg CO₂e/km). Customize to match local vehicle and transit factors.',
  },
  carpool: {
    type: 'carpool',
    label: 'Carpooled instead of solo driving',
    category: 'Mobility',
    unit: 'km shared',
    inputKind: 'Distance',
    defaultQuantity: 15,
    min: 1,
    max: 300,
    step: 1,
    co2KgPerUnit: 0.096,
    factorUnitLabel: 'kg CO₂e / km',
    factorMin: 0.02,
    factorMax: 0.4,
    factorStep: 0.005,
    sourceLabel: 'Configurable default assumption',
    assumptionDetail:
      'Configurable default assumes a 2-person carpool splitting solo passenger car tailpipe emissions (0.192 kg CO₂e/km ÷ 2).',
  },
  walk_bike: {
    type: 'walk_bike',
    label: 'Walked or cycled instead of driving',
    category: 'Mobility',
    unit: 'km replaced',
    inputKind: 'Distance',
    defaultQuantity: 4,
    min: 0.5,
    max: 60,
    step: 0.5,
    co2KgPerUnit: 0.192,
    factorUnitLabel: 'kg CO₂e / km',
    factorMin: 0.05,
    factorMax: 0.5,
    factorStep: 0.005,
    sourceLabel: 'Configurable default assumption',
    assumptionDetail:
      'Configurable default assumes a short urban petrol car trip (0.192 kg CO₂e/km) replaced by zero-tailpipe walking or cycling.',
  },
  avoided_trip: {
    type: 'avoided_trip',
    label: 'Reduced unnecessary vehicle trips',
    category: 'Mobility',
    unit: 'km avoided',
    inputKind: 'Distance',
    defaultQuantity: 10,
    min: 1,
    max: 250,
    step: 1,
    co2KgPerUnit: 0.192,
    factorUnitLabel: 'kg CO₂e / km',
    factorMin: 0.05,
    factorMax: 0.5,
    factorStep: 0.005,
    sourceLabel: 'Configurable default assumption',
    assumptionDetail:
      'Configurable default assumes avoided passenger car round-trip distance at 0.192 kg CO₂e/km (e.g., trip chaining or remote errands).',
  },
  electricity_reduction: {
    type: 'electricity_reduction',
    label: 'Reduced household electricity consumption',
    category: 'Energy',
    unit: 'kWh saved',
    inputKind: 'Energy',
    defaultQuantity: 5,
    min: 0.5,
    max: 200,
    step: 0.5,
    co2KgPerUnit: 0.45,
    factorUnitLabel: 'kg CO₂e / kWh',
    factorMin: 0.05,
    factorMax: 1.2,
    factorStep: 0.01,
    sourceLabel: 'Configurable default assumption',
    assumptionDetail:
      'Configurable mixed-grid default (0.45 kg CO₂e/kWh); adjust in Emission Factor Settings to match your regional electricity grid factor.',
  },
  indoor_workout_no_drive: {
    type: 'indoor_workout_no_drive',
    label: 'Completed indoor exercise instead of driving to gym',
    category: 'Mobility',
    unit: 'round-trip km saved',
    inputKind: 'Distance',
    defaultQuantity: 8,
    min: 1,
    max: 80,
    step: 1,
    co2KgPerUnit: 0.192,
    factorUnitLabel: 'kg CO₂e / km',
    factorMin: 0.05,
    factorMax: 0.5,
    factorStep: 0.005,
    sourceLabel: 'Configurable default assumption',
    assumptionDetail:
      'Configurable default assumes avoided round-trip passenger car drive (0.192 kg CO₂e/km) while limiting outdoor exertion during elevated AQI.',
  },
  heating_reduction: {
    type: 'heating_reduction',
    label: 'Lowered heating setback / draft-sealed rooms',
    category: 'Energy',
    unit: 'hours reduced',
    inputKind: 'Energy',
    defaultQuantity: 4,
    min: 1,
    max: 24,
    step: 1,
    co2KgPerUnit: 0.35,
    factorUnitLabel: 'kg CO₂e / hr',
    factorMin: 0.05,
    factorMax: 1.5,
    factorStep: 0.05,
    sourceLabel: 'Configurable default assumption',
    assumptionDetail:
      'Configurable default assuming ~0.8 kWh/hr heating energy reduction across mixed residential electric/gas heating.',
  },
  clean_cooking: {
    type: 'clean_cooking',
    label: 'Low-smoke covered / electric cooking session',
    category: 'Household',
    unit: 'meals prepared',
    inputKind: 'Household',
    defaultQuantity: 2,
    min: 1,
    max: 10,
    step: 1,
    co2KgPerUnit: 0.28,
    factorUnitLabel: 'kg CO₂e / meal',
    factorMin: 0.05,
    factorMax: 1.0,
    factorStep: 0.02,
    sourceLabel: 'Configurable default assumption',
    assumptionDetail:
      'Configurable default estimating fuel-efficiency savings vs. open-pan high-heat gas cooking while limiting indoor PM2.5.',
  },
  no_waste_burn: {
    type: 'no_waste_burn',
    label: 'Composted / recycled yard waste instead of burning',
    category: 'Household',
    unit: 'kg waste diverted',
    inputKind: 'Household',
    defaultQuantity: 5,
    min: 1,
    max: 100,
    step: 1,
    co2KgPerUnit: 0.45,
    factorUnitLabel: 'kg CO₂e / kg',
    factorMin: 0.1,
    factorMax: 1.5,
    factorStep: 0.05,
    sourceLabel: 'Configurable default assumption',
    assumptionDetail:
      'Configurable default estimating avoided methane and short-lived climate pollutant equivalent from open biomass burning.',
  },
};

export function getEffectiveEmissionFactor(
  type: ImpactActionType,
  overrides?: EmissionFactorOverrides
): number {
  const preset = IMPACT_ACTION_PRESETS[type];
  const custom = overrides?.[type];
  if (typeof custom === 'number' && Number.isFinite(custom)) {
    return Math.max(preset.factorMin, Math.min(preset.factorMax, custom));
  }
  return preset.co2KgPerUnit;
}

export function calculateEstimatedCo2(
  type: ImpactActionType,
  quantity: number,
  overrides?: EmissionFactorOverrides
): {
  estimatedCo2Kg: number;
  emissionFactorUsed: number;
  formulaNote: string;
} {
  const preset = IMPACT_ACTION_PRESETS[type];
  const safeQty = Number.isFinite(quantity)
    ? Math.max(preset.min, Math.min(preset.max, quantity))
    : preset.defaultQuantity;
  const factor = getEffectiveEmissionFactor(type, overrides);
  const estimatedCo2Kg = Math.round(safeQty * factor * 100) / 100;
  return {
    estimatedCo2Kg,
    emissionFactorUsed: factor,
    formulaNote: `${safeQty} ${preset.unit} × ${factor.toFixed(3)} ${preset.factorUnitLabel} = ${estimatedCo2Kg.toFixed(2)} kg CO₂e (est.)`,
  };
}

export function getTodayDateString(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getLast7DaysSeries(logs: ImpactActionLog[]): Array<{
  date: string;
  shortDay: string;
  co2Kg: number;
  count: number;
}> {
  const days: Array<{ date: string; shortDay: string; co2Kg: number; count: number }> = [];
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const now = new Date();

  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const key = `${yyyy}-${mm}-${dd}`;
    const matching = logs.filter((l) => l.date === key);
    const co2Kg = Math.round(matching.reduce((s, l) => s + l.estimatedCo2Kg, 0) * 100) / 100;
    days.push({
      date: key,
      shortDay: i === 0 ? 'Today' : dayNames[d.getDay()],
      co2Kg,
      count: matching.length,
    });
  }

  return days;
}
