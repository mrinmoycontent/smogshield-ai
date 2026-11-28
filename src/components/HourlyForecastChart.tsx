import { useState } from 'react';
import type { HourlyAirQualityPoint } from '../types/smogshield';
import { formatHourLabel, getAqiSeverityMeta } from '../utils/airQuality';

interface HourlyForecastChartProps {
  hourly: HourlyAirQualityPoint[];
  bestWindowLabel: string | null;
  isDemo: boolean;
}

type ChartMetric = 'usAqi' | 'pm25';

export function HourlyForecastChart({
  hourly,
  bestWindowLabel,
  isDemo,
}: HourlyForecastChartProps) {
  const [metric, setMetric] = useState<ChartMetric>('usAqi');
  const [selectedIndex, setSelectedIndex] = useState<number>(0);

  const validPoints = hourly.filter((pt) => pt[metric] !== null);
  if (hourly.length === 0 || validPoints.length === 0) {
    return (
      <div className="py-10 text-center text-sm text-slate-500">
        Hourly forecast series is unavailable for this location.
      </div>
    );
  }

  const values = hourly.map((pt) => pt[metric]);
  const numericValues = values.filter((v): v is number => v !== null);
  const rawMax = Math.max(...numericValues, metric === 'usAqi' ? 120 : 40);
  const yMax = Math.ceil((rawMax * 1.15) / 10) * 10;

  const width = 760;
  const height = 220;
  const padLeft = 42;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 32;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const xFor = (i: number) =>
    hourly.length === 1 ? padLeft + chartW / 2 : padLeft + (i / (hourly.length - 1)) * chartW;
  const yFor = (val: number) => padTop + chartH - (Math.max(0, val) / yMax) * chartH;

  const pathSegments: string[] = [];
  let inSegment = false;
  hourly.forEach((pt, idx) => {
    const val = pt[metric];
    if (val === null) {
      inSegment = false;
      return;
    }
    const cmd = inSegment ? 'L' : 'M';
    pathSegments.push(`${cmd} ${xFor(idx).toFixed(1)} ${yFor(val).toFixed(1)}`);
    inSegment = true;
  });

  const linePath = pathSegments.join(' ');
  const firstValidIdx = hourly.findIndex((pt) => pt[metric] !== null);
  const lastValidIdx = [...hourly].reverse().findIndex((pt) => pt[metric] !== null);
  const actualLastIdx = lastValidIdx >= 0 ? hourly.length - 1 - lastValidIdx : -1;

  const areaPath =
    firstValidIdx >= 0 && actualLastIdx >= firstValidIdx
      ? `${linePath} L ${xFor(actualLastIdx).toFixed(1)} ${(padTop + chartH).toFixed(1)} L ${xFor(firstValidIdx).toFixed(1)} ${(padTop + chartH).toFixed(1)} Z`
      : '';

  const yTicks = [0, Math.round(yMax * 0.33), Math.round(yMax * 0.66), yMax];
  const safeSelectedIndex = Math.min(selectedIndex, hourly.length - 1);
  const selectedPoint = hourly[safeSelectedIndex];
  const selectedSeverity = getAqiSeverityMeta(selectedPoint?.usAqi ?? null);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            24-Hour Air Quality Trajectory
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            {isDemo ? 'Sample winter inversion profile' : 'Open-Meteo hourly forecast'}
            {bestWindowLabel ? ` · Lowest-AQI window: ${bestWindowLabel}` : ''}
          </p>
        </div>

        <div
          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1"
          role="group"
          aria-label="Chart pollutant metric"
        >
          <button
            type="button"
            onClick={() => setMetric('usAqi')}
            className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              metric === 'usAqi'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            US AQI
          </button>
          <button
            type="button"
            onClick={() => setMetric('pm25')}
            className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              metric === 'pm25'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            PM2.5 (µg/m³)
          </button>
        </div>
      </div>

      {/* Selected Hour Readout Strip */}
      {selectedPoint && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-y border-slate-100 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-600">
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {formatHourLabel(selectedPoint.time)}
            </span>
            <span>
              US AQI:{' '}
              <strong className="font-mono text-slate-900 tabular-nums">
                {selectedPoint.usAqi !== null ? Math.round(selectedPoint.usAqi) : '—'}
              </strong>{' '}
              <span className={`font-medium ${selectedSeverity.textColor}`}>
                ({selectedSeverity.shortLabel})
              </span>
            </span>
            <span>
              PM2.5:{' '}
              <strong className="font-mono text-slate-900 tabular-nums">
                {selectedPoint.pm25 !== null ? `${selectedPoint.pm25.toFixed(1)} µg/m³` : '—'}
              </strong>
            </span>
            <span>
              NO₂:{' '}
              <strong className="font-mono text-slate-900 tabular-nums">
                {selectedPoint.nitrogenDioxide !== null
                  ? `${selectedPoint.nitrogenDioxide.toFixed(1)} µg/m³`
                  : '—'}
              </strong>
            </span>
          </div>
          <span className="text-slate-400">Hover or click any hour to inspect</span>
        </div>
      )}

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full min-w-[540px]"
          role="img"
          aria-label={`24-hour ${metric === 'usAqi' ? 'US AQI' : 'PM2.5'} forecast chart`}
        >
          <defs>
            <linearGradient id="smogAreaFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0F766E" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#0F766E" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Horizontal Grid Lines & Y-Axis Labels */}
          {yTicks.map((tick) => {
            const y = yFor(tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#E2E8F0"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 font-mono text-[10px]"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Reference Threshold Line (US AQI 150 Unhealthy or PM2.5 WHO 15 µg/m³) */}
          {metric === 'usAqi' && yMax >= 150 && (
            <g>
              <line
                x1={padLeft}
                y1={yFor(150)}
                x2={width - padRight}
                y2={yFor(150)}
                stroke="#DC2626"
                strokeWidth="1"
                strokeDasharray="4 4"
                opacity="0.65"
              />
              <text
                x={width - padRight}
                y={yFor(150) - 5}
                textAnchor="end"
                className="fill-red-700 text-[10px] font-medium"
              >
                Unhealthy threshold (150)
              </text>
            </g>
          )}
          {metric === 'pm25' && yMax >= 15 && (
            <g>
              <line
                x1={padLeft}
                y1={yFor(15)}
                x2={width - padRight}
                y2={yFor(15)}
                stroke="#15803D"
                strokeWidth="1"
                strokeDasharray="4 4"
                opacity="0.7"
              />
              <text
                x={width - padRight}
                y={yFor(15) - 5}
                textAnchor="end"
                className="fill-emerald-700 text-[10px] font-medium"
              >
                WHO 24h guideline (15 µg/m³)
              </text>
            </g>
          )}

          {/* Area & Line */}
          {areaPath && <path d={areaPath} fill="url(#smogAreaFill)" />}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke="#0F766E"
              strokeWidth="2.25"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}

          {/* Active Hour Vertical Guide */}
          {selectedPoint && selectedPoint[metric] !== null && (
            <line
              x1={xFor(safeSelectedIndex)}
              y1={padTop}
              x2={xFor(safeSelectedIndex)}
              y2={padTop + chartH}
              stroke="#0B192C"
              strokeWidth="1"
              strokeDasharray="2 3"
              opacity="0.35"
            />
          )}

          {/* Interactive Hour Hit Targets & Data Points */}
          {hourly.map((pt, idx) => {
            const val = pt[metric];
            const cx = xFor(idx);
            const cy = val !== null ? yFor(val) : padTop + chartH;
            const isSelected = idx === safeSelectedIndex;
            const showLabel = idx % 3 === 0 || idx === hourly.length - 1;

            return (
              <g key={pt.time}>
                {showLabel && (
                  <text
                    x={cx}
                    y={height - 8}
                    textAnchor="middle"
                    className="fill-slate-500 font-mono text-[10px]"
                  >
                    {formatHourLabel(pt.time)}
                  </text>
                )}

                {val !== null && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isSelected ? 5 : 2.75}
                    fill={isSelected ? '#0B192C' : '#0F766E'}
                    stroke="#FFFFFF"
                    strokeWidth={isSelected ? 2 : 1.25}
                  />
                )}

                <rect
                  x={cx - chartW / (hourly.length * 2)}
                  y={padTop}
                  width={chartW / hourly.length}
                  height={chartH + 20}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => setSelectedIndex(idx)}
                />
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
