import type { ReadingHistory } from "../../services/api";
import type { Farm, Probe } from "../../types";
import { analisarEvento, instanteMs } from "../copiloto-agua/analise";
import type { EventoIrrigacao, LeituraUmidade } from "../copiloto-agua/types";
import { calculateCopilotRootActivityMatrix } from "./copilotRootActivity";
import { calendarDays, localDay } from "./domain";
import { daysBetweenIsoDates } from "./phenology";
import type {
  EventAnalysis,
  EventLayerResponse,
  LocalPeriod,
  NdviReportState,
  Reading,
  SeasonReportData,
  SoilLayer,
  WaterDailyEntry,
  WaterEvent,
  WeatherDailyEntry,
} from "./types";

const DEFAULT_TIMEZONE = "America/Sao_Paulo";

function normalizeIsoTimestamp(raw: string): string | null {
  const ms = instanteMs(raw);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toISOString();
}

function estimateIntervalMinutes(timestampsMs: number[]): number {
  if (timestampsMs.length < 2) return 60;
  const diffs: number[] = [];
  for (let i = 1; i < timestampsMs.length; i++) {
    const diffMin = (timestampsMs[i]! - timestampsMs[i - 1]!) / 60_000;
    if (diffMin >= 5 && diffMin <= 1440) {
      diffs.push(diffMin);
    }
  }
  if (!diffs.length) return 60;
  diffs.sort((a, b) => a - b);
  return Math.max(15, Math.round(diffs[Math.floor(diffs.length / 2)]!));
}

function downsampleMoistureReadings(readings: Reading[], maxPoints = 900): Reading[] {
  if (readings.length <= maxPoints) return readings;
  const step = Math.ceil(readings.length / maxPoints);
  const out: Reading[] = [];
  for (let i = 0; i < readings.length; i += step) {
    out.push(readings[i]!);
  }
  const last = readings[readings.length - 1];
  if (last && out[out.length - 1]?.measuredAt !== last.measuredAt) {
    out.push(last);
  }
  return out;
}

/**
 * Constrói o relatório completo de fechamento/período a partir dos dados reais
 * da sonda (todas as profundidades), histórico climático (ET0), análise radicular
 * do Copiloto com fases fenológicas por DAP/Cultura, todas as respostas do
 * pluviômetro e imagens NDVI (> 90% de visualização).
 */
export function buildSeasonReportFromProbe(params: {
  probe: Probe;
  farm: Farm | undefined;
  history: ReadingHistory[];
  weatherDaily: WeatherDailyEntry[];
  period: LocalPeriod;
  periodLabel: string;
  ndvi: NdviReportState;
  timeZone?: string;
}): SeasonReportData {
  const {
    probe,
    farm,
    history,
    weatherDaily,
    period,
    periodLabel,
    ndvi,
    timeZone = DEFAULT_TIMEZONE,
  } = params;

  const days = calendarDays(period);
  const daySet = new Set(days);

  // Limites de umidade da sonda (SoilMoistureChart / moisture_status.py):
  // v1 = crítico, v2 = início da faixa ideal (verde), v3 = fim da faixa ideal (verde)
  const v1 = probe.config_moisture_v1 ?? 30;
  const v2 = probe.config_moisture_v2 ?? 45;
  const v3 = probe.config_moisture_v3 ?? 60;
  const targetLow = Math.min(v2, v3);
  const targetHigh = Math.max(v2, v3);

  // 1. Separar leituras de umidade, temperatura e chuva por profundidade e timestamp
  const moistureByDepth = new Map<number, Map<number, number>>();
  const tempByDepth = new Map<number, Map<number, number>>();
  const rainByTimestamp = new Map<number, number>();
  const allValidMoistureForEvents: LeituraUmidade[] = [];

  for (const item of history) {
    if (!item.timestamp) continue;
    const iso = normalizeIsoTimestamp(item.timestamp);
    if (!iso) continue;
    const ms = Date.parse(iso);
    const localD = localDay(iso, timeZone);

    // Acumula chuva/pluviômetro (rain_cm no backend já representa mm)
    if (item.rain_cm !== null && item.rain_cm !== undefined) {
      const rainVal = Number(item.rain_cm);
      if (Number.isFinite(rainVal) && rainVal > 0 && daySet.has(localD)) {
        const prev = rainByTimestamp.get(ms) ?? 0;
        if (rainVal > prev) {
          rainByTimestamp.set(ms, rainVal);
        }
      }
    }

    const depth =
      item.depth_cm !== null && item.depth_cm !== undefined
        ? Math.round(Number(item.depth_cm))
        : null;
    if (depth === null || !Number.isFinite(depth) || depth <= 0) continue;

    // Umidade
    if (
      item.moisture_pct !== null &&
      item.moisture_pct !== undefined &&
      (!item.reading_type || item.reading_type === "H" || item.reading_type === "U")
    ) {
      const val = Number(item.moisture_pct);
      if (Number.isFinite(val) && val >= 0 && val <= 100) {
        if (daySet.has(localD)) {
          let map = moistureByDepth.get(depth);
          if (!map) {
            map = new Map<number, number>();
            moistureByDepth.set(depth, map);
          }
          map.set(ms, Number(val.toFixed(2)));
        }
        allValidMoistureForEvents.push({
          instante: iso,
          profundidadeCm: depth,
          umidadePct: Number(val.toFixed(2)),
        });
      }
    }

    // Temperatura do solo
    if (
      item.temperature_c !== null &&
      item.temperature_c !== undefined &&
      (!item.reading_type || item.reading_type === "T")
    ) {
      const tVal = Number(item.temperature_c);
      if (Number.isFinite(tVal) && tVal > -30 && tVal < 90 && daySet.has(localD)) {
        let map = tempByDepth.get(depth);
        if (!map) {
          map = new Map<number, number>();
          tempByDepth.set(depth, map);
        }
        map.set(ms, Number(tVal.toFixed(2)));
      }
    }
  }

  // Descobrir todas as profundidades monitoradas
  const depthSet = new Set<number>([
    ...moistureByDepth.keys(),
    ...tempByDepth.keys(),
  ]);
  const sortedDepths = [...depthSet].sort((a, b) => a - b);

  // 2. Construir cada camada (TODAS as profundidades, sem travar em uma única faixa)
  const expectedHours = days.length * 24;

  const layers: SoilLayer[] = sortedDepths.map((depthCm) => {
    const mMap = moistureByDepth.get(depthCm) ?? new Map<number, number>();
    const sortedM = [...mMap.entries()].sort(([a], [b]) => a - b);
    const intervalMin = estimateIntervalMinutes(sortedM.map(([ts]) => ts));
    const maxStepHours = Math.max((intervalMin / 60) * 2.5, 2);

    let belowHours = 0;
    let targetHours = 0;
    let aboveHours = 0;

    for (let i = 0; i < sortedM.length; i++) {
      const [ts, val] = sortedM[i]!;
      const nextTs = sortedM[i + 1]?.[0];
      const durationHours =
        nextTs !== undefined
          ? Math.min(maxStepHours, Math.max(0.05, (nextTs - ts) / 3_600_000))
          : Math.min(maxStepHours, intervalMin / 60);

      // Consistente com SoilMoistureChart e moisture_status.py:
      // abaixo: < targetLow (v2), na faixa: targetLow <= val <= targetHigh (v2..v3), acima: > targetHigh (v3)
      if (val < targetLow) {
        belowHours += durationHours;
      } else if (val <= targetHigh) {
        targetHours += durationHours;
      } else {
        aboveHours += durationHours;
      }
    }

    const validHours = belowHours + targetHours + aboveHours;

    const fullMoisture: Reading[] = sortedM.map(([ts, value]) => ({
      measuredAt: new Date(ts).toISOString(),
      value,
      status: "valid",
    }));

    const tMap = tempByDepth.get(depthCm) ?? new Map<number, number>();
    const sortedT = [...tMap.entries()].sort(([a], [b]) => a - b);
    const temperature: Reading[] = sortedT.map(([ts, value]) => ({
      measuredAt: new Date(ts).toISOString(),
      value,
      status: "valid",
    }));

    const tempValues = sortedT.map(([, v]) => v);
    const temperatureSummary =
      tempValues.length > 0
        ? {
            minC: Number(Math.min(...tempValues).toFixed(1)),
            meanC: Number(
              (tempValues.reduce((a, b) => a + b, 0) / tempValues.length).toFixed(1),
            ),
            maxC: Number(Math.max(...tempValues).toFixed(1)),
          }
        : null;

    return {
      depthCm,
      moistureUnit: "percent_vwc",
      expectedIntervalMinutes: intervalMin,
      // Guarda a série completa (usada pelo cálculo do Copiloto); downsample apenas no SVG se necessário
      moisture: fullMoisture,
      temperature,
      thresholds: [
        {
          startsOn: period.start,
          endsOn: period.end,
          low: targetLow,
          high: targetHigh,
          criticalLow: v1,
        },
      ],
      statistics: {
        expectedHours,
        validHours: Number(validHours.toFixed(2)),
        belowHours: Number(belowHours.toFixed(2)),
        targetHours: Number(targetHours.toFixed(2)),
        aboveHours: Number(aboveHours.toFixed(2)),
        expectedReadings: Math.round((expectedHours * 60) / intervalMin),
        validReadings: fullMoisture.length,
        method: `Classificação por duração válida nas faixas configuradas da sonda (${targetLow}% a ${targetHigh}% v/v).`,
      },
      temperatureSummary,
    };
  });

  // 3. Pluviometria diária e TODOS os eventos do pluviômetro (agrupamento por cluster <= 4h)
  const dailyRainMap = new Map<string, number>();
  for (const [ts, mm] of rainByTimestamp) {
    const d = localDay(new Date(ts).toISOString(), timeZone);
    if (daySet.has(d)) {
      dailyRainMap.set(d, (dailyRainMap.get(d) ?? 0) + mm);
    }
  }

  const daysWithAnyReading = new Set<string>();
  for (const item of history) {
    if (!item.timestamp) continue;
    const iso = normalizeIsoTimestamp(item.timestamp);
    if (!iso) continue;
    const d = localDay(iso, timeZone);
    if (daySet.has(d)) daysWithAnyReading.add(d);
  }

  const waterDaily: WaterDailyEntry[] = days.map((date) => ({
    date,
    capturedMm: dailyRainMap.has(date)
      ? Number(dailyRainMap.get(date)!.toFixed(1))
      : daysWithAnyReading.has(date)
        ? 0
        : null,
    complete: daysWithAnyReading.has(date),
  }));

  // Agrupar pulsos do pluviômetro em eventos contínuos (intervalo <= 4h, mesmo critério de useProbeWaterEvents.ts)
  const sortedRainTs = [...rainByTimestamp.keys()].sort((a, b) => a - b);
  interface RainCluster {
    startMs: number;
    endMs: number;
    totalMm: number;
  }
  const rainClusters: RainCluster[] = [];
  let bucket: number[] = [];

  const flushCluster = () => {
    if (!bucket.length) return;
    let sum = 0;
    for (const ts of bucket) sum += rainByTimestamp.get(ts) ?? 0;
    if (sum >= 0.1) {
      rainClusters.push({
        startMs: bucket[0]!,
        endMs: bucket[bucket.length - 1]!,
        totalMm: Number(sum.toFixed(1)),
      });
    }
    bucket = [];
  };

  for (const ts of sortedRainTs) {
    if (!bucket.length) {
      bucket.push(ts);
    } else if (ts - bucket[bucket.length - 1]! <= 4 * 3_600_000) {
      bucket.push(ts);
    } else {
      flushCluster();
      bucket.push(ts);
    }
  }
  flushCluster();

  const waterEvents: WaterEvent[] = rainClusters.map((cluster, idx) => ({
    id: `PLUV-${String(idx + 1).padStart(3, "0")}`,
    sensorId: probe.esn,
    startedAt: new Date(cluster.startMs).toISOString(),
    endedAt:
      cluster.endMs > cluster.startMs
        ? new Date(cluster.endMs).toISOString()
        : null,
    capturedMm: cluster.totalMm,
  }));

  // 4. Resposta do perfil para TODOS os eventos do pluviômetro (sem limite de 3!)
  const eventAnalyses: EventAnalysis[] = rainClusters.map((cluster, idx) => {
    const eventId = waterEvents[idx]!.id;
    const nextCluster = rainClusters[idx + 1];
    const windowStart = cluster.startMs - 12 * 3_600_000;
    const defaultEnd = cluster.endMs + 36 * 3_600_000;
    const windowEnd = nextCluster
      ? Math.min(defaultEnd, nextCluster.startMs)
      : defaultEnd;

    const windowLeituras = allValidMoistureForEvents.filter((l) => {
      const ms = instanteMs(l.instante);
      return ms >= windowStart && ms <= windowEnd;
    });

    const eventoCopiloto: EventoIrrigacao = {
      id: eventId,
      inicio: new Date(cluster.startMs).toISOString(),
      laminaMm: cluster.totalMm,
      analisarAte: new Date(windowEnd).toISOString(),
      leituras: windowLeituras,
      origemMedicao: "pluviometro",
    };

    // Usa o mesmo motor de análise de resposta do Copiloto Água
    const analise = analisarEvento(eventoCopiloto, 0);
    const byDepth = new Map(analise.camadas.map((c) => [c.profundidadeCm, c]));

    // Para profundidades que não subiram, ainda mostramos o antes/depois descritivo
    const layerResponses: EventLayerResponse[] = sortedDepths.map((depthCm) => {
      const hit = byDepth.get(depthCm);
      if (hit) {
        return {
          depthCm,
          before: Number(hit.antesPct.toFixed(1)),
          after: Number(hit.picoPct.toFixed(1)),
          variationPp: Number(hit.variacaoPp.toFixed(1)),
          responseMinutes: Math.round(hit.tempoRespostaMin),
        };
      }

      // Fallback descritivo: última leitura antes do evento vs. máxima até 24h após
      const depthReadings = windowLeituras
        .filter((l) => l.profundidadeCm === depthCm && l.umidadePct !== null)
        .map((l) => ({ ms: instanteMs(l.instante), val: l.umidadePct! }))
        .sort((a, b) => a.ms - b.ms);

      const beforeReadings = depthReadings.filter((r) => r.ms <= cluster.startMs);
      const afterReadings = depthReadings.filter(
        (r) => r.ms > cluster.startMs && r.ms <= cluster.endMs + 24 * 3_600_000,
      );

      const before = beforeReadings.length
        ? Number(beforeReadings[beforeReadings.length - 1]!.val.toFixed(1))
        : null;
      const after = afterReadings.length
        ? Number(Math.max(...afterReadings.map((r) => r.val)).toFixed(1))
        : null;
      const variationPp =
        before !== null && after !== null
          ? Number((after - before).toFixed(1))
          : null;

      return {
        depthCm,
        before,
        after,
        variationPp,
        responseMinutes: null,
      };
    });

    return {
      eventId,
      startedAt: new Date(cluster.startMs).toISOString(),
      capturedMm: cluster.totalMm,
      note: "Comparação entre umidade pré-evento e pico observado por profundidade.",
      layers: layerResponses,
    };
  });

  // 5. Atividade radicular calculada de acordo com o Copiloto + DAP e Cultura
  const rootActivity = calculateCopilotRootActivityMatrix({
    layers,
    cropName: probe.cultura,
    plantingDate: probe.data_plantio,
    period,
    timeZone,
  });

  // 6. Normalizar clima diário alinhado ao período
  const weatherByDate = new Map(weatherDaily.map((w) => [w.date, w]));
  const alignedWeather: WeatherDailyEntry[] = days.map((date) => {
    const entry = weatherByDate.get(date);
    return (
      entry ?? {
        date,
        et0Mm: null,
        precipitationMm: null,
        tempMinC: null,
        tempMaxC: null,
        source: "Open-Meteo",
      }
    );
  });

  // Otimizar quantidade de pontos na série moisture para renderização SVG ágil (após cálculo do Copiloto)
  const optimizedLayers: SoilLayer[] = layers.map((l) => ({
    ...l,
    moisture: downsampleMoistureReadings(l.moisture, 1000),
  }));

  const cleanPlanting = probe.data_plantio ? probe.data_plantio.slice(0, 10) : null;
  const currentDap =
    cleanPlanting && /^\d{4}-\d{2}-\d{2}$/.test(cleanPlanting)
      ? Math.max(0, daysBetweenIsoDates(cleanPlanting, period.end))
      : null;

  return {
    id: `BRS-${probe.esn}-${period.start.replaceAll("-", "")}`,
    revision: 1,
    generatedAt: new Date().toISOString(),
    timeZone,
    farm: {
      id: String(farm?.id ?? probe.farm_id ?? "0"),
      name: farm?.name ?? "Fazenda BR Sense",
    },
    point: {
      id: String(probe.id),
      esn: probe.esn,
      name: probe.name || `Sonda ${probe.esn}`,
    },
    crop: probe.cultura?.trim() || "Cultura não informada",
    plantingDate: cleanPlanting,
    currentDap,
    period,
    periodLabel,
    layers: optimizedLayers,
    weatherDaily: alignedWeather,
    waterDaily,
    waterEvents,
    eventAnalyses,
    rootActivity,
    ndvi,
  };
}
