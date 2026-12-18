import type {
  EventAnalysis,
  LocalPeriod,
  Reading,
  SeasonReportData,
  SoilLayer,
  WaterEvent,
} from "./types";

export const number = (value: number | null | undefined, digits = 1): string =>
  value == null || !Number.isFinite(value)
    ? "—"
    : value.toLocaleString("pt-BR", {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      });

export const shortDate = (date: string): string =>
  `${date.slice(8, 10)}/${date.slice(5, 7)}`;

export const fullDate = (date: string): string =>
  `${shortDate(date)}/${date.slice(0, 4)}`;

export function localDay(instant: string, timeZone: string): string {
  const dt = new Date(instant);
  if (!Number.isFinite(dt.getTime())) return instant.slice(0, 10);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(dt);
  const y = parts.find((p) => p.type === "year")?.value ?? "1970";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

export function localClock(instant: string, timeZone: string): string {
  const dt = new Date(instant);
  if (!Number.isFinite(dt.getTime())) return instant;
  const parts = new Intl.DateTimeFormat("pt-BR", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(dt);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  return `${get("day")}/${get("month")}/${get("year")} ${get("hour")}:${get("minute")}`;
}

/**
 * Converte meia-noite de uma data local YYYY-MM-DD no fuso IANA informado para epoch ms,
 * sem depender de bibliotecas externas de timezone.
 */
export function dayStart(day: string, timeZone: string): number {
  const [y, m, d] = day.split("-").map(Number);
  const approxUtc = Date.UTC(y, (m || 1) - 1, d || 1, 0, 0, 0);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(approxUtc));

  const getNum = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);
  const renderedAsUtc = Date.UTC(
    getNum("year"),
    getNum("month") - 1,
    getNum("day"),
    getNum("hour"),
    getNum("minute"),
    getNum("second"),
  );
  const offsetMs = renderedAsUtc - approxUtc;
  return approxUtc - offsetMs;
}

export function addDays(day: string, amount: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

export function calendarDays(period: LocalPeriod): string[] {
  const result: string[] = [];
  let guard = 0;
  for (let day = period.start; day <= period.end && guard < 1000; day = addDays(day, 1)) {
    result.push(day);
    guard++;
  }
  return result;
}

export function periodBounds(period: LocalPeriod, timeZone: string): [number, number] {
  return [dayStart(period.start, timeZone), dayStart(addDays(period.end, 1), timeZone)];
}

export const inPeriod = (date: string, period: LocalPeriod): boolean =>
  date >= period.start && date <= period.end;

export const sumKnown = (values: (number | null | undefined)[]): number | null =>
  values.some((v) => v != null && Number.isFinite(v))
    ? values.reduce<number>((sum, value) => sum + (value != null && Number.isFinite(value) ? value : 0), 0)
    : null;

export const percentage = (part: number | null, whole: number | null): number | null =>
  part !== null && whole !== null && Number.isFinite(part) && Number.isFinite(whole) && whole > 0
    ? (part / whole) * 100
    : null;

export function layerMetrics(layer: SoilLayer) {
  const s = layer.statistics;
  return {
    below: percentage(s.belowHours, s.validHours),
    target: percentage(s.targetHours, s.validHours),
    above: percentage(s.aboveHours, s.validHours),
    validHours: s.validHours,
  };
}

/** Consolida condição hídrica considerando todas as profundidades monitoradas. */
export function profileDistribution(layers: SoilLayer[]) {
  let totalValid = 0;
  let totalBelow = 0;
  let totalTarget = 0;
  let totalAbove = 0;

  for (const layer of layers) {
    const s = layer.statistics;
    if (
      s.validHours != null &&
      s.belowHours != null &&
      s.targetHours != null &&
      s.aboveHours != null &&
      s.validHours > 0
    ) {
      totalValid += s.validHours;
      totalBelow += s.belowHours;
      totalTarget += s.targetHours;
      totalAbove += s.aboveHours;
    }
  }

  return {
    below: percentage(totalBelow, totalValid),
    target: percentage(totalTarget, totalValid),
    above: percentage(totalAbove, totalValid),
  };
}

export interface MonthlyWaterSummary {
  month: string; // YYYY-MM
  captured: number | null;
  et0: number | null;
  pluvEt0Pct: number | null;
  partial: boolean;
}

export interface WeeklyWaterGroup {
  weekIndex: number;
  label: string;       // ex: "Semana 1"
  startDate: string;   // YYYY-MM-DD
  endDate: string;     // YYYY-MM-DD
  captured: number | null;
  et0: number | null;
  pluvEt0Pct: number | null;
  events: WaterEvent[];
  analyses: EventAnalysis[];
}

/** Retorna a segunda-feira (YYYY-MM-DD) da semana calendário contendo `date`. */
function startOfIsoWeek(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  const dayOfWeek = d.getUTCDay(); // 0=Dom, 1=Seg, ..., 6=Sab
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  d.setUTCDate(d.getUTCDate() + diffToMonday);
  return d.toISOString().slice(0, 10);
}

export function summarize(report: SeasonReportData) {
  const days = calendarDays(report.period);
  const water = report.waterDaily.filter((v) => inPeriod(v.date, report.period));
  const weather = report.weatherDaily.filter((v) => inPeriod(v.date, report.period));
  const events = report.waterEvents
    .filter((e) => inPeriod(localDay(e.startedAt, report.timeZone), report.period))
    .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt));

  // Acumulados mensais
  const monthTotals = new Map<string, MonthlyWaterSummary>();
  for (const date of days) {
    const month = date.slice(0, 7);
    if (!monthTotals.has(month)) {
      const w = water.filter((r) => r.date.startsWith(month));
      const e = weather.filter((r) => r.date.startsWith(month));
      const expected = days.filter((r) => r.startsWith(month)).length;
      const captured = sumKnown(w.map((v) => v.capturedMm));
      const et0 = sumKnown(e.map((v) => v.et0Mm));
      monthTotals.set(month, {
        month,
        captured,
        et0,
        pluvEt0Pct: percentage(captured, et0),
        partial:
          w.length < expected ||
          w.some((v) => !v.complete || v.capturedMm === null) ||
          e.filter((v) => v.et0Mm !== null).length < expected,
      });
    }
  }

  // Agrupamento semanal (segunda a domingo, recortado ao período do relatório)
  const weekBuckets = new Map<string, string[]>();
  for (const date of days) {
    const weekKey = startOfIsoWeek(date);
    const list = weekBuckets.get(weekKey) ?? [];
    list.push(date);
    weekBuckets.set(weekKey, list);
  }

  const analysisByEventId = new Map(report.eventAnalyses.map((a) => [a.eventId, a]));

  const weeks: WeeklyWaterGroup[] = [...weekBuckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, weekDays], idx) => {
      const startDate = weekDays[0]!;
      const endDate = weekDays[weekDays.length - 1]!;
      const daySet = new Set(weekDays);

      const w = water.filter((r) => daySet.has(r.date));
      const e = weather.filter((r) => daySet.has(r.date));
      const weekEvents = events.filter((ev) =>
        daySet.has(localDay(ev.startedAt, report.timeZone)),
      );
      const weekAnalyses = weekEvents
        .map((ev) => analysisByEventId.get(ev.id))
        .filter((a): a is EventAnalysis => Boolean(a));

      // Se houve análises cujo evento não estava listado por algum motivo, inclui também
      for (const analysis of report.eventAnalyses) {
        if (
          !weekAnalyses.some((a) => a.eventId === analysis.eventId) &&
          daySet.has(localDay(analysis.startedAt, report.timeZone))
        ) {
          weekAnalyses.push(analysis);
        }
      }

      const captured = sumKnown(w.map((v) => v.capturedMm));
      const et0 = sumKnown(e.map((v) => v.et0Mm));

      return {
        weekIndex: idx + 1,
        label: `Semana ${idx + 1}`,
        startDate,
        endDate,
        captured,
        et0,
        pluvEt0Pct: percentage(captured, et0),
        events: weekEvents,
        analyses: weekAnalyses.sort(
          (a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt),
        ),
      };
    });

  const capturedMm = sumKnown(water.map((v) => v.capturedMm));
  const et0Mm = sumKnown(weather.map((v) => v.et0Mm));

  return {
    days: days.length,
    capturedMm,
    et0Mm,
    pluvEt0Pct: percentage(capturedMm, et0Mm),
    waterComplete:
      water.length === days.length &&
      water.every((v) => v.complete && v.capturedMm !== null),
    et0Complete: weather.filter((v) => v.et0Mm !== null).length === days.length,
    events,
    months: [...monthTotals.values()],
    weeks,
  };
}

export function selectThreshold(layer: SoilLayer, day: string) {
  return (
    layer.thresholds.find((t) => t.startsOn <= day && t.endsOn >= day) ??
    layer.thresholds[layer.thresholds.length - 1]
  );
}

export function detailRows(report: SeasonReportData, period: LocalPeriod) {
  const [start, end] = periodBounds(period, report.timeZone);
  const water = new Map(report.waterDaily.map((v) => [v.date, v]));
  const weather = new Map(report.weatherDaily.map((v) => [v.date, v]));
  const daily = report.layers.map((layer) => {
    const sums = new Map<string, { total: number; count: number }>();
    for (const reading of layer.moisture) {
      if (reading.status !== "valid" || reading.value === null) continue;
      const timestamp = Date.parse(reading.measuredAt);
      if (timestamp < start || timestamp >= end) continue;
      const date = localDay(reading.measuredAt, report.timeZone);
      const current = sums.get(date) ?? { total: 0, count: 0 };
      current.total += reading.value;
      current.count++;
      sums.set(date, current);
    }
    return sums;
  });

  return calendarDays(period).map((date) => ({
    date,
    water: water.get(date)?.capturedMm ?? null,
    complete: water.get(date)?.complete ?? false,
    et0: weather.get(date)?.et0Mm ?? null,
    moisture: daily.map((map) => {
      const v = map.get(date);
      return v ? v.total / v.count : null;
    }),
  }));
}

export type FluxGroupingMode = "daily" | "every2days" | "weekly";

export interface GroupedDetailRow {
  groupIndex: number;
  label: string;
  startDate: string;
  endDate: string;
  days: string[];
  et0: number | null;
  water: number | null;
  complete: boolean;
  moisture: (number | null)[];
}

/**
 * Define a granularidade do cabeçalho de ET0 e Pluviometria em Solo + Clima:
 * - 7d, 15d ou range personalizado < 20 dias: diário
 * - 30d ou range personalizado entre 20 e 59 dias (incluindo > 40 e < 60): a cada 2 dias
 * - 60d, 90d, 120d ou range personalizado >= 60 dias: semanal
 */
export function resolveFluxGroupingMode(
  period: LocalPeriod,
  periodLabel?: string,
): FluxGroupingMode {
  if (periodLabel === "7d" || periodLabel === "15d") return "daily";
  if (periodLabel === "30d") return "every2days";
  if (periodLabel === "60d" || periodLabel === "90d" || periodLabel === "120d") {
    return "weekly";
  }

  const totalDays = calendarDays(period).length;
  if (totalDays < 20) return "daily";
  if (totalDays < 60) return "every2days";
  return "weekly";
}

function aggregateDetailBucket(
  report: SeasonReportData,
  bucketRows: ReturnType<typeof detailRows>,
  groupIndex: number,
  label: string,
): GroupedDetailRow {
  const startDate = bucketRows[0]!.date;
  const endDate = bucketRows[bucketRows.length - 1]!.date;
  const moisture = report.layers.map((_, layerIdx) => {
    const vals = bucketRows
      .map((r) => r.moisture[layerIdx])
      .filter((v): v is number => v !== null && Number.isFinite(v));
    if (!vals.length) return null;
    return vals.reduce((acc, v) => acc + v, 0) / vals.length;
  });

  return {
    groupIndex,
    label,
    startDate,
    endDate,
    days: bucketRows.map((r) => r.date),
    et0: sumKnown(bucketRows.map((r) => r.et0)),
    water: sumKnown(bucketRows.map((r) => r.water)),
    complete: bucketRows.every((r) => r.complete),
    moisture,
  };
}

export function groupedDetailRows(
  report: SeasonReportData,
  period: LocalPeriod,
  mode: FluxGroupingMode = resolveFluxGroupingMode(period, report.periodLabel),
): GroupedDetailRow[] {
  const daily = detailRows(report, period);
  if (!daily.length) return [];

  if (mode === "daily") {
    return daily.map((row, idx) =>
      aggregateDetailBucket(report, [row], idx + 1, shortDate(row.date)),
    );
  }

  if (mode === "every2days") {
    const groups: GroupedDetailRow[] = [];
    for (let i = 0; i < daily.length; i += 2) {
      const chunk = daily.slice(i, i + 2);
      const start = chunk[0]!.date;
      const end = chunk[chunk.length - 1]!.date;
      const label =
        start === end ? shortDate(start) : `${shortDate(start)}–${shortDate(end)}`;
      groups.push(aggregateDetailBucket(report, chunk, groups.length + 1, label));
    }
    return groups;
  }

  const buckets = new Map<string, typeof daily>();
  for (const row of daily) {
    const key = startOfIsoWeek(row.date);
    const list = buckets.get(key) ?? [];
    list.push(row);
    buckets.set(key, list);
  }

  return [...buckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, weekRows], idx) =>
      aggregateDetailBucket(report, weekRows, idx + 1, `Semana ${idx + 1}`),
    );
}

export interface WeeklyDetailRow {
  weekIndex: number;
  label: string;
  startDate: string;
  endDate: string;
  days: string[];
  et0: number | null;
  water: number | null;
  complete: boolean;
  moisture: (number | null)[];
}

export function weeklyDetailRows(
  report: SeasonReportData,
  period: LocalPeriod,
): WeeklyDetailRow[] {
  return groupedDetailRows(report, period, "weekly").map((g) => ({
    weekIndex: g.groupIndex,
    label: g.label,
    startDate: g.startDate,
    endDate: g.endDate,
    days: g.days,
    et0: g.et0,
    water: g.water,
    complete: g.complete,
    moisture: g.moisture,
  }));
}

export function readingsInPeriod(
  readings: Reading[],
  period: LocalPeriod,
  timeZone: string,
): Reading[] {
  const [start, end] = periodBounds(period, timeZone);
  return readings
    .filter((s) => Date.parse(s.measuredAt) >= start && Date.parse(s.measuredAt) < end)
    .sort((a, b) => Date.parse(a.measuredAt) - Date.parse(b.measuredAt));
}

/** Interrompe a curva em leituras ausentes/excluídas e em intervalos sem amostras. */
export function readingPath(
  readings: Reading[],
  expectedIntervalMinutes: number,
  x: (instant: number) => number,
  y: (value: number) => number,
): string {
  let path = "";
  let open = false;
  let previous: number | null = null;
  const maxGapMs = Math.max(expectedIntervalMinutes * 60_000 * 3, 6 * 3600_000);

  for (const point of readings) {
    const instant = Date.parse(point.measuredAt);
    if (point.value === null || point.status !== "valid") {
      open = false;
      previous = null;
      continue;
    }
    if (previous !== null && instant - previous > maxGapMs) {
      open = false;
    }
    path += `${open ? "L" : "M"}${x(instant).toFixed(2)},${y(point.value).toFixed(2)} `;
    open = true;
    previous = instant;
  }
  return path;
}

export function nearestReading(
  readings: Reading[],
  instant: number,
  maxDistanceMs: number,
): Reading | null {
  let low = 0;
  let high = readings.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (Date.parse(readings[mid]!.measuredAt) < instant) low = mid + 1;
    else high = mid;
  }
  const candidates = [readings[low], readings[low - 1]].filter((v): v is Reading =>
    Boolean(v),
  );
  const nearest = candidates.sort(
    (a, b) =>
      Math.abs(Date.parse(a.measuredAt) - instant) -
      Math.abs(Date.parse(b.measuredAt) - instant),
  )[0];
  return nearest && Math.abs(Date.parse(nearest.measuredAt) - instant) <= maxDistanceMs
    ? nearest
    : null;
}
