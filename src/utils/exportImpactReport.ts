import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  AirQualityData,
  AnalyticsTimeRange,
  DailyBriefData,
  EmissionFactorOverrides,
  FamilyProfile,
  ImpactActionLog,
  LocationInfo,
} from '../types/smogshield';
import {
  computeRangeTrendSummary,
  filterHourlyRecordsByRange,
  formatFullDateTimeIST,
  formatLocationLabel,
  getAqiSeverityMeta,
  getRangeLabel,
  summarizeHourlyForecast,
} from './airQuality';
import {
  getEffectiveEmissionFactor,
  getLast7DaysSeries,
  getTodayDateString,
  IMPACT_ACTION_PRESETS,
} from './impactCalculations';

export interface ExportImpactReportParams {
  location: LocationInfo | null;
  airQuality: AirQualityData | null;
  profile: FamilyProfile;
  logs: ImpactActionLog[];
  emissionFactorOverrides: EmissionFactorOverrides;
  dailyBrief: DailyBriefData | null;
  selectedRange?: AnalyticsTimeRange;
}

function getLastTableY(doc: jsPDF, fallbackY: number): number {
  const withTable = doc as jsPDF & { lastAutoTable?: { finalY?: number } };
  return typeof withTable.lastAutoTable?.finalY === 'number'
    ? withTable.lastAutoTable.finalY
    : fallbackY;
}

function ensureSpace(doc: jsPDF, y: number, neededHeight: number): number {
  const pageHeight = doc.internal.pageSize.getHeight();
  if (y + neededHeight > pageHeight - 15) {
    doc.addPage();
    return 15;
  }
  return y;
}

function addSectionHeading(doc: jsPDF, title: string, y: number): number {
  const nextY = ensureSpace(doc, y, 14);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(11, 25, 44); // Dark navy #0B192C
  doc.text(title, 14, nextY);
  doc.setDrawColor(15, 118, 110); // Teal #0F766E
  doc.setLineWidth(0.35);
  doc.line(14, nextY + 1.8, 196, nextY + 1.8);
  return nextY + 6;
}

function classifyHourlyWindow(windowLabel: string | null): {
  periodLabel: string;
  isAfternoon: boolean;
  startHour: number | null;
} {
  if (!windowLabel) return { periodLabel: 'Unspecified', isAfternoon: false, startHour: null };
  const match = windowLabel.match(/^(\d{2}):/);
  if (!match) return { periodLabel: 'Unspecified', isAfternoon: false, startHour: null };
  const startHour = Number(match[1]);
  if (startHour >= 12 && startHour <= 17) {
    return { periodLabel: 'Afternoon', isAfternoon: true, startHour };
  }
  if (startHour >= 6 && startHour <= 11) {
    return { periodLabel: 'Morning', isAfternoon: false, startHour };
  }
  if (startHour >= 18 && startHour <= 23) {
    return { periodLabel: 'Evening / Night', isAfternoon: false, startHour };
  }
  return { periodLabel: 'Overnight / Early Morning', isAfternoon: false, startHour };
}

function toPdfSafeText(text: string): string {
  return text
    .replace(/₂/g, '2')
    .replace(/₃/g, '3')
    .replace(/µ/g, 'u')
    .replace(/³/g, '3')
    .replace(/×/g, 'x')
    .replace(/[–—]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"');
}

function getLowestWindowExplanation(periodLabel: string): string {
  if (periodLabel === 'Overnight / Early Morning') {
    return 'Overnight and early-morning hours often show lower modeled AQI due to reduced vehicular traffic and commercial emission activity, though local meteorology varies. Do not treat this window as afternoon.';
  }
  if (periodLabel === 'Morning') {
    return 'Actual hourly readings indicate lower ambient pollution during this morning window prior to peak daytime traffic or photochemical buildup.';
  }
  if (periodLabel === 'Evening / Night') {
    return 'Actual hourly readings indicate lower ambient pollution during this evening/night window as peak rush-hour emissions subside.';
  }
  return 'Actual hourly readings indicate the lowest 2-hour average US AQI in the active hourly dataset during this period.';
}

export function buildEnvironmentalImpactPdfDoc({
  location,
  airQuality,
  profile,
  logs,
  emissionFactorOverrides,
  dailyBrief,
  selectedRange = '24h',
}: ExportImpactReportParams): { doc: jsPDF; filename: string } {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const generatedAt = new Date();
  const dateStamp = getTodayDateString();
  const locationText = location ? formatLocationLabel(location) : 'No location selected';
  const severity = getAqiSeverityMeta(airQuality?.current.usAqi ?? null);
  const rangeLabel = getRangeLabel(selectedRange);
  const filteredRecords = filterHourlyRecordsByRange(airQuality, selectedRange);
  const trendSummary = computeRangeTrendSummary(
    filteredRecords,
    selectedRange,
    airQuality?.current.time ?? null
  );
  const hourlyForecastStats = airQuality ? summarizeHourlyForecast(airQuality.hourly) : null;
  const lowestWindowLabel = hourlyForecastStats?.bestWindowLabel ?? null;
  const lowestWindowAvgAqi = hourlyForecastStats?.bestWindowAvgAqi ?? null;
  const lowestWindowMeta = classifyHourlyWindow(lowestWindowLabel);

  // Header Banner: SmogShield AI Title & Report Generation Date
  doc.setFillColor(11, 25, 44);
  doc.rect(0, 0, 210, 30, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(255, 255, 255);
  doc.text('SmogShield AI — Environmental Impact & Air Quality Report', 14, 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Generated: ${generatedAt.toLocaleString()} | Selected Analytics Range: ${rangeLabel}`,
    14,
    20
  );
  doc.text(
    `Selected Location: ${locationText}${
      location ? ` (${location.latitude.toFixed(4)}, ${location.longitude.toFixed(4)})` : ''
    }`,
    14,
    25.5
  );

  let y = 37;

  // 1. Selected Location & Data Context
  y = addSectionHeading(doc, '1. Selected Location & Data Context', y);
  const locationRows: string[][] = [
    ['Location', locationText],
    [
      'Coordinates',
      location
        ? `Lat ${location.latitude.toFixed(4)}, Lon ${location.longitude.toFixed(4)}`
        : 'Not selected',
    ],
    [
      'Telemetry Source & Model Basis',
      airQuality
        ? airQuality.isDemo
          ? 'Demo Mode (Sample Winter Inversion — Not Live API Data)'
          : `Open-Meteo Air Quality API — CAMS / Global Model Estimates (${airQuality.timezone}; model-derived, not necessarily ground-monitor measurements)`
        : 'Air quality data unavailable at export time',
    ],
    [
      'Current API Timestamp',
      airQuality?.current.time
        ? `${formatFullDateTimeIST(airQuality.current.time)} (Fetched ${new Date(
            airQuality.fetchedAt
          ).toLocaleString()})`
        : 'Unavailable',
    ],
    [
      'Household Profile',
      profile.isConfigured
        ? [
            profile.householdSize !== null
              ? `Size: ${profile.householdSize}`
              : 'Size: Not specified',
            profile.commuteMethod ? `Commute: ${profile.commuteMethod}` : null,
            profile.airPurifier ? `Purifier: ${profile.airPurifier}` : null,
            profile.vulnerableGroups.length > 0
              ? `Vulnerable groups: ${profile.vulnerableGroups.join(', ')}`
              : 'Vulnerable groups: None selected',
          ]
            .filter(Boolean)
            .join(' | ')
        : 'Not yet configured by user (no household details fabricated)',
    ],
  ];

  autoTable(doc, {
    startY: y,
    head: [['Field', 'Recorded Application Value']],
    body: locationRows,
    theme: 'grid',
    headStyles: { fillColor: [15, 118, 110], textColor: 255, fontSize: 8.5 },
    styles: { fontSize: 8, cellPadding: 2, textColor: [30, 41, 59] },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 48 } },
    margin: { left: 14, right: 14 },
  });
  y = getLastTableY(doc, y + 28) + 6;

  // 2. Available Current Air Quality Readings (Model-Derived)
  y = addSectionHeading(doc, '2. Available Current Air Quality Readings (Model-Derived)', y);
  const fmtVal = (v: number | null | undefined, unit: string, decimals = 1): string =>
    v !== null && v !== undefined && Number.isFinite(v)
      ? `${v.toFixed(decimals)} ${unit}`
      : 'Missing (Unavailable)';

  const currentBasisLabel = airQuality?.isDemo
    ? 'Demo Sample'
    : 'Model-Derived (Current Hour)';

  const aqRows: string[][] = airQuality
    ? [
        [
          'US Air Quality Index (US AQI)',
          airQuality.current.usAqi !== null
            ? `${Math.round(airQuality.current.usAqi)} (${severity.level})`
            : 'Missing (Unavailable)',
          '0-50 Good | 151+ Unhealthy',
          currentBasisLabel,
        ],
        [
          'European AQI',
          airQuality.current.europeanAqi !== null
            ? `${Math.round(airQuality.current.europeanAqi)}`
            : 'Missing (Unavailable)',
          '0-20 Good | 80+ Very Poor',
          currentBasisLabel,
        ],
        [
          'PM2.5 (Fine Particulates)',
          fmtVal(airQuality.current.pm25, 'ug/m3'),
          '15 ug/m3 (WHO 24-hr mean)*',
          currentBasisLabel,
        ],
        [
          'PM10 (Coarse Particulates)',
          fmtVal(airQuality.current.pm10, 'ug/m3'),
          '45 ug/m3 (WHO 24-hr mean)*',
          currentBasisLabel,
        ],
        [
          'Nitrogen Dioxide (NO2)',
          fmtVal(airQuality.current.nitrogenDioxide, 'ug/m3'),
          '25 ug/m3 (WHO 24-hr mean)*',
          currentBasisLabel,
        ],
        [
          'Ground-Level Ozone (O3)',
          fmtVal(airQuality.current.ozone, 'ug/m3'),
          '100 ug/m3 (WHO 8-hr mean)*',
          currentBasisLabel,
        ],
        [
          'Sulphur Dioxide (SO2)',
          fmtVal(airQuality.current.sulphurDioxide, 'ug/m3'),
          '40 ug/m3 (WHO 24-hr mean)*',
          currentBasisLabel,
        ],
        [
          'Carbon Monoxide (CO)',
          fmtVal(airQuality.current.carbonMonoxide, 'ug/m3', 0),
          '4000 ug/m3 (WHO 24-hr mean)*',
          currentBasisLabel,
        ],
      ]
    : [['Air Quality Telemetry', 'No air quality data loaded', 'N/A', 'Missing']];

  autoTable(doc, {
    startY: y,
    head: [['Metric', 'Reading', 'WHO Reference (Averaging Period)*', 'Data Basis']],
    body: aqRows,
    theme: 'striped',
    headStyles: { fillColor: [11, 25, 44], textColor: 255, fontSize: 8 },
    styles: { fontSize: 7.8, cellPadding: 1.9, textColor: [30, 41, 59] },
    margin: { left: 14, right: 14 },
  });
  y = getLastTableY(doc, y + 36) + 3.5;

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.4);
  doc.setTextColor(71, 85, 105);
  const whoFootnote = doc.splitTextToSize(
    '*WHO Air Quality Guidelines (2021) apply to specific averaging periods (24-hour or 8-hour means) and are shown for context only; a single hourly Open-Meteo model reading is not a direct WHO compliance result and may differ from physical ground monitors.',
    182
  ) as string[];
  doc.text(whoFootnote, 14, y);
  y += whoFootnote.length * 3.4 + 4.5;

  // 3. Synchronized Hourly Trend Summary (Selected Analytics Time Range)
  y = addSectionHeading(doc, `3. Hourly Trend Summary (${rangeLabel} Window)`, y);
  const dailyAvgVal =
    airQuality?.calculatedSummary.dailyAverageUsAqi ?? trendSummary.dailyAverageUsAqi;
  const dailyAvgCount =
    airQuality?.calculatedSummary.validDailyAqiCount ?? trendSummary.validDailyAqiCount;
  const dailyDateLabel = airQuality?.calculatedSummary.dailyDate ?? dateStamp;

  const trendRows: string[][] =
    airQuality && filteredRecords.length > 0
      ? [
          ['Selected Analytics Window', `${rangeLabel} (${filteredRecords.length} hourly records)`],
          [
            'Time Span (IST)',
            `${
              trendSummary.startTime ? formatFullDateTimeIST(trendSummary.startTime) : 'Unavailable'
            } to ${
              trendSummary.endTime ? formatFullDateTimeIST(trendSummary.endTime) : 'Unavailable'
            }`,
          ],
          [
            `Actual Daily Average US AQI (${dailyDateLabel})`,
            dailyAvgVal !== null
              ? `${dailyAvgVal.toFixed(1)} US AQI (calculated from ${dailyAvgCount} valid hourly records)`
              : 'Unavailable (no valid daily US AQI readings)',
          ],
          [
            `${rangeLabel} Mean / Min / Max US AQI`,
            trendSummary.meanUsAqi !== null
              ? `Mean: ${trendSummary.meanUsAqi.toFixed(1)} | Min: ${
                  trendSummary.minUsAqi ?? 'Missing'
                } (${
                  trendSummary.minUsAqiTime
                    ? formatFullDateTimeIST(trendSummary.minUsAqiTime)
                    : 'N/A'
                }) | Max: ${trendSummary.maxUsAqi ?? 'Missing'} (${
                  trendSummary.maxUsAqiTime
                    ? formatFullDateTimeIST(trendSummary.maxUsAqiTime)
                    : 'N/A'
                })`
              : 'Unavailable',
          ],
          [
            'Lowest 2-Hr AQI Window (24h Series)',
            lowestWindowLabel
              ? `${lowestWindowLabel} (${lowestWindowMeta.periodLabel}, mean ~${
                  lowestWindowAvgAqi ?? 'N/A'
                } US AQI)`
              : 'Unavailable',
          ],
          [
            `${rangeLabel} Mean PM2.5 / PM10`,
            `PM2.5: ${fmtVal(trendSummary.meanPm25, 'ug/m3')} | PM10: ${fmtVal(
              trendSummary.meanPm10,
              'ug/m3'
            )}`,
          ],
          [
            `${rangeLabel} Mean NO2 / O3 / SO2 / CO`,
            `NO2: ${fmtVal(trendSummary.meanNo2, 'ug/m3')} | O3: ${fmtVal(
              trendSummary.meanOzone,
              'ug/m3'
            )} | SO2: ${fmtVal(trendSummary.meanSo2, 'ug/m3')} | CO: ${fmtVal(
              trendSummary.meanCo,
              'ug/m3',
              0
            )}`,
          ],
          [
            'Model Record Classification',
            `Historical: ${trendSummary.historicalCount} | Current-Day Past/Now: ${trendSummary.observedCount} | Forecast: ${trendSummary.forecastCount} (Open-Meteo CAMS model series)`,
          ],
          [
            'Missing Readings Notice',
            airQuality.calculatedSummary.missingCurrentFields.length > 0
              ? `Missing current fields: ${airQuality.calculatedSummary.missingCurrentFields.join(', ')}. Null readings are excluded from averages and never converted to zero.`
              : 'All 8 current pollutant metrics returned valid model values. Any null hourly entries are excluded from averages and never converted to zero.',
          ],
        ]
      : [['Hourly Trend Summary', 'No validated hourly air quality records loaded at export time.']];

  autoTable(doc, {
    startY: y,
    head: [['Trend Metric', 'Calculated Value from Validated Hourly Records']],
    body: trendRows.map((row) => row.map(toPdfSafeText)),
    theme: 'grid',
    headStyles: { fillColor: [15, 118, 110], textColor: 255, fontSize: 8 },
    styles: { fontSize: 7.8, cellPadding: 1.9, textColor: [30, 41, 59] },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 56 } },
    margin: { left: 14, right: 14 },
  });
  y = getLastTableY(doc, y + 36) + 6;

  // 4. Estimated CO2 Emissions Avoided & Daily / Weekly Progress
  const series7d = getLast7DaysSeries(logs);
  const sevenDayDates = new Set(series7d.map((d) => d.date));
  const todayLogs = logs.filter((l) => l.date === dateStamp);
  const weekLogs = logs.filter((l) => sevenDayDates.has(l.date));
  const todayCo2 = todayLogs.reduce((s, l) => s + l.estimatedCo2Kg, 0);
  const weekCo2 = weekLogs.reduce((s, l) => s + l.estimatedCo2Kg, 0);
  const totalCo2 = logs.reduce((s, l) => s + l.estimatedCo2Kg, 0);

  y = ensureSpace(doc, y, 42);
  y = addSectionHeading(doc, '4. Estimated CO2e Avoided & Daily / Weekly Progress', y);
  autoTable(doc, {
    startY: y,
    head: [['Reporting Window', 'Recorded Actions', 'Estimated CO2e Avoided', 'Classification']],
    body: [
      [
        `Today (${dateStamp})`,
        String(todayLogs.length),
        `${todayCo2.toFixed(2)} kg CO2e`,
        'Estimated (Self-Reported)',
      ],
      [
        'Last 7 Days',
        String(weekLogs.length),
        `${weekCo2.toFixed(2)} kg CO2e`,
        'Estimated (Self-Reported)',
      ],
      [
        'All Recorded Time',
        String(logs.length),
        `${totalCo2.toFixed(2)} kg CO2e`,
        'Estimated (Self-Reported)',
      ],
    ],
    theme: 'grid',
    headStyles: { fillColor: [11, 25, 44], textColor: 255, fontSize: 8 },
    styles: { fontSize: 8, cellPadding: 2, textColor: [30, 41, 59] },
    margin: { left: 14, right: 14 },
  });
  y = getLastTableY(doc, y + 24) + 5;

  autoTable(doc, {
    startY: y,
    head: [['Date', 'Day', 'Actions Logged', 'Estimated Daily CO2e Avoided']],
    body: series7d.map((day) => [
      day.date,
      day.shortDay,
      String(day.count),
      `${day.co2Kg.toFixed(2)} kg CO2e`,
    ]),
    theme: 'striped',
    headStyles: { fillColor: [51, 65, 85], textColor: 255, fontSize: 7.8 },
    styles: { fontSize: 7.8, cellPadding: 1.8, textColor: [30, 41, 59] },
    margin: { left: 14, right: 14 },
  });
  y = getLastTableY(doc, y + 34) + 6;

  // 5. Sustainable Actions Recorded by the User
  y = addSectionHeading(doc, '5. Sustainable Actions Recorded by User', y);
  if (logs.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(
      'No sustainable actions have been recorded yet (0 actions logged, 0.00 kg CO2e estimated).',
      14,
      y + 1.5
    );
    y += 8;
  } else {
    autoTable(doc, {
      startY: y,
      head: [['Date', 'Action', 'Category', 'User Input', 'Factor Used', 'Est. CO2e']],
      body: logs.map((log) => [
        log.date,
        log.notes ? `${log.label} (${log.notes})` : log.label,
        log.category,
        `${log.quantity} ${log.unit}`,
        `${log.emissionFactorUsed.toFixed(3)} kg/unit`,
        `${log.estimatedCo2Kg.toFixed(2)} kg`,
      ]),
      theme: 'striped',
      headStyles: { fillColor: [11, 25, 44], textColor: 255, fontSize: 7.8 },
      styles: { fontSize: 7.6, cellPadding: 1.9, textColor: [30, 41, 59] },
      margin: { left: 14, right: 14 },
    });
    y = getLastTableY(doc, y + 28) + 6;
  }

  // 6. Transparent Calculation Methodology & Emission Factors
  y = addSectionHeading(doc, '6. Transparent Calculation Methodology & Emission Factors', y);
  const methodRows = Object.values(IMPACT_ACTION_PRESETS).map((preset) => {
    const activeFactor = getEffectiveEmissionFactor(preset.type, emissionFactorOverrides);
    const isCustom =
      typeof emissionFactorOverrides[preset.type] === 'number' &&
      Math.abs(activeFactor - preset.co2KgPerUnit) > 0.0001;
    return [
      preset.label,
      preset.unit,
      `${activeFactor.toFixed(3)} ${preset.factorUnitLabel.replace('CO₂e', 'CO2e')}`,
      isCustom ? 'User Custom Override' : 'Configurable Default Assumption',
    ];
  });

  autoTable(doc, {
    startY: y,
    head: [['Action Category', 'Input Unit', 'Active Emission Factor', 'Factor Source / Basis']],
    body: methodRows,
    theme: 'grid',
    headStyles: { fillColor: [51, 65, 85], textColor: 255, fontSize: 7.8 },
    styles: { fontSize: 7.6, cellPadding: 1.8, textColor: [30, 41, 59] },
    columnStyles: { 3: { cellWidth: 46 } },
    margin: { left: 14, right: 14 },
  });
  y = getLastTableY(doc, y + 36) + 6;

  // 7. Personalized Recommendations (with accurate Lowest-AQI Window separation)
  y = addSectionHeading(doc, '7. Personalized Daily Actions & Low-Emission Recommendations', y);
  const recRows: string[][] = [];

  // If the actual lowest-AQI 2-hour window falls outside Afternoon (12:00-17:00),
  // present it as its own clearly identified window rather than mislabeling it as afternoon.
  if (lowestWindowLabel && !lowestWindowMeta.isAfternoon) {
    recRows.push([
      `Lowest-AQI Window (${lowestWindowLabel}, ${lowestWindowMeta.periodLabel})`,
      `Lowest hourly AQI period (~${lowestWindowAvgAqi ?? 'N/A'} US AQI)`,
      `Actual hourly data shows the lowest 2-hour average US AQI during ${lowestWindowLabel} (${lowestWindowMeta.periodLabel.toLowerCase()}), separate from afternoon hours (12:00-17:00). If safe and practical, lower ambient levels occur during this off-peak period. Why: ${getLowestWindowExplanation(
        lowestWindowMeta.periodLabel
      )}`,
    ]);
  }

  if (dailyBrief && (dailyBrief.dailyActions.length > 0 || dailyBrief.routines.length > 0)) {
    for (const slot of dailyBrief.dailyActions) {
      const isAfternoonSlot = slot.period.toLowerCase().includes('afternoon');
      const referencesNonAfternoonLowest =
        isAfternoonSlot &&
        Boolean(lowestWindowLabel) &&
        !lowestWindowMeta.isAfternoon &&
        (slot.headline.includes(lowestWindowLabel as string) ||
          slot.action.includes(lowestWindowLabel as string));

      if (referencesNonAfternoonLowest) {
        const afternoonMean = hourlyForecastStats?.afternoonAqi ?? airQuality?.current.usAqi ?? null;
        recRows.push([
          `${slot.period} (${slot.timeWindow})`,
          'Manage afternoon exposure using 12:00-17:00 hourly readings',
          `Afternoon hourly mean AQI is ~${
            afternoonMean !== null ? Math.round(afternoonMean) : 'N/A'
          } (12:00-17:00). Pace prolonged roadside exertion and monitor current readings before daytime ventilation; the dataset's lowest-AQI window (${lowestWindowLabel}, ${lowestWindowMeta.periodLabel.toLowerCase()}) is listed separately above. Why: Afternoon air quality reflects daytime traffic and photochemical activity rather than assuming midday is the lowest-AQI period.`,
        ]);
      } else {
        recRows.push([
          `${slot.period} (${slot.timeWindow})`,
          slot.headline,
          `${slot.action} Why: ${slot.reasoning}`,
        ]);
      }
    }

    for (const r of dailyBrief.routines) {
      recRows.push([r.category, r.title, `${r.action} Why: ${r.reasoning}`]);
    }
  }

  if (recRows.length > 0) {
    autoTable(doc, {
      startY: y,
      head: [['Window / Category', 'Recommendation', 'Action & Reasoning']],
      body: recRows.map((row) => row.map(toPdfSafeText)),
      theme: 'striped',
      rowPageBreak: 'avoid',
      headStyles: { fillColor: [15, 118, 110], textColor: 255, fontSize: 7.8 },
      styles: { fontSize: 7.4, cellPadding: 1.8, textColor: [30, 41, 59] },
      columnStyles: {
        0: { cellWidth: 36, fontStyle: 'bold' },
        1: { cellWidth: 42 },
      },
      margin: { left: 14, right: 14 },
    });
    y = getLastTableY(doc, y + 36) + 5.5;
  } else {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(
      'Personalized daily recommendations were not loaded at the time of export.',
      14,
      y + 1.5
    );
    y += 8;
  }

  // 8. Data Limitations and Disclaimers
  y = addSectionHeading(doc, '8. Data Limitations & Disclaimers', y);
  const disclaimers = [
    '1. Configurable Emission-Factor Assumptions vs. Verified Measurements: CO2e avoidance figures are self-reported estimates computed from user inputs and configurable default emission-factor assumptions (unless customized by the user). They are not audited against a single official versioned registry and are not meter-verified carbon measurements.',
    '2. No Direct Local AQI Reduction Claim: Individual sustainable actions contribute to cumulative regional and global emissions reduction over time, but do NOT directly or immediately lower measured local AQI.',
    '3. Model-Derived Air Quality Estimates: Live air quality values come from Open-Meteo Air Quality API (Copernicus CAMS / global atmospheric chemical-transport models) for the selected coordinates in Asia/Kolkata (IST). These readings are model-derived gridded estimates, not necessarily physical ground-monitor measurements. Historical, current-period, and forecast records are separated at the API current-hour boundary. Missing values are shown as Missing and never converted to zero or fabricated.',
    '4. WHO Guideline Averaging Periods: WHO Air Quality Guidelines (2021) specify defined averaging windows (e.g., 24-hour mean for PM2.5, PM10, NO2, SO2, CO; 8-hour mean for O3) and are provided for contextual reference only. A single hourly model reading should not be interpreted as a direct WHO compliance or exceedance determination.',
    '5. Non-Medical Guidance: Recommendations in this report are informational environmental health guidance only and do not constitute medical diagnosis or clinical advice. Consult a qualified healthcare provider for respiratory or cardiovascular symptoms.',
  ];

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(51, 65, 85);

  for (const line of disclaimers) {
    const wrapped = doc.splitTextToSize(line, 182) as string[];
    y = ensureSpace(doc, y, wrapped.length * 3.5 + 2);
    doc.text(wrapped, 14, y);
    y += wrapped.length * 3.5 + 1.8;
  }

  const safeCitySlug = (location?.name || 'report')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);

  return {
    doc,
    filename: `SmogShield-AI-Impact-Report-${safeCitySlug || 'summary'}-${selectedRange}-${dateStamp}.pdf`,
  };
}

export function generateEnvironmentalImpactPdf(params: ExportImpactReportParams): void {
  const { doc, filename } = buildEnvironmentalImpactPdfDoc(params);
  doc.save(filename);
}
