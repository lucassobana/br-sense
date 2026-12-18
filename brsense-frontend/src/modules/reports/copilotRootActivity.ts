import { buildPhasesForPeriod, daysBetweenIsoDates } from "./phenology";
import type {
  LocalPeriod,
  RootActivityData,
  RootActivityLevel,
  RootActivityRow,
  SoilLayer,
} from "./types";

/**
 * Parâmetros espelhados do motor do Copiloto (brsense-backend/app/services/agronomic_engine/config.py e root_zone.py):
 * - Janela manhã (UTC): 9 <= hora <= 12  (06:00–09:59 em America/Sao_Paulo)
 * - Janela tarde/noite (UTC): 19 <= hora <= 22 (16:00–19:59 em America/Sao_Paulo)
 * - Queda diária de referência: root_daily_drop_threshold_pct = 0.20 (normalizado por threshold * 3 = 0.60 p.p.)
 * - Mínimo de dias válidos: minimum_root_days = 2
 * - Classificação com igualdade inclusiva:
 *     score >= 0.70 -> alta (70–100)
 *     score >= 0.40 -> moderada (40–69)
 *     score >= 0.15 -> baixa (15–39)
 *     score < 0.15  -> nao_identificada (0–14)
 */
export const COPILOT_ROOT_CONFIG = {
  morningStartUtcHour: 9,
  morningEndUtcHour: 12,
  eveningStartUtcHour: 19,
  eveningEndUtcHour: 22,
  rootDailyDropThresholdPct: 0.2,
  minimumRootDays: 2,
  highScoreThreshold: 0.7,
  moderateScoreThreshold: 0.4,
  lowScoreThreshold: 0.15,
} as const;

export function classifyCopilotScore(score01: number | null): RootActivityLevel {
  if (score01 === null || !Number.isFinite(score01)) return "nao_identificada";
  if (score01 >= COPILOT_ROOT_CONFIG.highScoreThreshold) return "alta";
  if (score01 >= COPILOT_ROOT_CONFIG.moderateScoreThreshold) return "moderada";
  if (score01 >= COPILOT_ROOT_CONFIG.lowScoreThreshold) return "baixa";
  return "nao_identificada";
}

export function rootActivityLevelLabel(level: RootActivityLevel): string {
  switch (level) {
    case "alta":
      return "Alta";
    case "moderada":
      return "Moderada";
    case "baixa":
      return "Baixa";
    default:
      return "Não identificada";
  }
}

function mean(values: number[]): number {
  return values.reduce((acc, v) => acc + v, 0) / values.length;
}

function getLocalDateKey(iso: string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(iso));
  const y = parts.find((p) => p.type === "year")?.value ?? "1970";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

/**
 * Calcula a matriz de atividade radicular por profundidade e fase fenológica
 * seguindo exatamente o algoritmo do Copiloto (root_zone.py), verificando os
 * parâmetros de igualdade (limites inclusivos <= / >=, queda nula/estável === 0,
 * e mínimo de dias válidos >= minimumRootDays).
 */
export function calculateCopilotRootActivityMatrix(params: {
  layers: SoilLayer[];
  cropName: string | null | undefined;
  plantingDate: string | null | undefined;
  period: LocalPeriod;
  timeZone: string;
}): RootActivityData {
  const { layers, cropName, plantingDate, period, timeZone } = params;

  const { mode, cropLabel, phases, resolvePhaseIndex } = buildPhasesForPeriod(
    cropName,
    plantingDate,
    period,
  );

  const divisor = Math.max(COPILOT_ROOT_CONFIG.rootDailyDropThresholdPct * 3, 0.01);
  const sortedLayers = [...layers].sort((a, b) => a.depthCm - b.depthCm);

  const rows: RootActivityRow[] = sortedLayers.map((layer) => {
    // Agrupar leituras válidas por dia UTC (idêntico a r.timestamp.date() em root_zone.py)
    // mantendo também o dia local para associar corretamente à fase fenológica / DAP.
    const byUtcDay = new Map<
      string,
      { localDate: string; morning: number[]; evening: number[] }
    >();

    for (const reading of layer.moisture) {
      if (
        reading.status !== "valid" ||
        reading.value === null ||
        !Number.isFinite(reading.value) ||
        reading.value < 0 ||
        reading.value > 100
      ) {
        continue;
      }

      const dt = new Date(reading.measuredAt);
      const ms = dt.getTime();
      if (!Number.isFinite(ms)) continue;

      const utcDay = dt.toISOString().slice(0, 10);
      const utcHour = dt.getUTCHours();

      const isMorning =
        utcHour >= COPILOT_ROOT_CONFIG.morningStartUtcHour &&
        utcHour <= COPILOT_ROOT_CONFIG.morningEndUtcHour;
      const isEvening =
        utcHour >= COPILOT_ROOT_CONFIG.eveningStartUtcHour &&
        utcHour <= COPILOT_ROOT_CONFIG.eveningEndUtcHour;

      if (!isMorning && !isEvening) continue;

      let bucket = byUtcDay.get(utcDay);
      if (!bucket) {
        bucket = {
          localDate: getLocalDateKey(reading.measuredAt, timeZone),
          morning: [],
          evening: [],
        };
        byUtcDay.set(utcDay, bucket);
      }
      if (isMorning) bucket.morning.push(reading.value);
      if (isEvening) bucket.evening.push(reading.value);
    }

    // Distribui scores diários pelas fases fenológicas
    const scoresByPhase: number[][] = phases.map(() => []);

    for (const [, dayBucket] of [...byUtcDay.entries()].sort(([a], [b]) =>
      a.localeCompare(b),
    )) {
      if (dayBucket.morning.length === 0 || dayBucket.evening.length === 0) {
        continue;
      }
      const phaseIdx = resolvePhaseIndex(dayBucket.localDate);
      if (phaseIdx < 0 || phaseIdx >= scoresByPhase.length) continue;

      const morningMean = mean(dayBucket.morning);
      const eveningMean = mean(dayBucket.evening);
      const drop = morningMean - eveningMean;

      // Parâmetro de igualdade: se manhã === tarde (ou subida), queda efetiva = 0
      const normalized =
        drop <= 0 ? 0 : Math.max(0, Math.min(1, drop / divisor));

      scoresByPhase[phaseIdx].push(normalized);
    }

    const values: (number | null)[] = [];
    const levels: RootActivityLevel[] = [];

    for (const phaseScores of scoresByPhase) {
      if (phaseScores.length < COPILOT_ROOT_CONFIG.minimumRootDays) {
        values.push(null);
        levels.push("nao_identificada");
        continue;
      }

      const avgScore01 = Number(mean(phaseScores).toFixed(3));
      const score100 = Math.round(avgScore01 * 100);
      values.push(score100);
      levels.push(classifyCopilotScore(avgScore01));
    }

    return {
      depthCm: layer.depthCm,
      values,
      levels,
    };
  });

  const cleanPlanting = plantingDate ? plantingDate.slice(0, 10) : null;
  const currentDap =
    cleanPlanting && /^\d{4}-\d{2}-\d{2}$/.test(cleanPlanting)
      ? Math.max(0, daysBetweenIsoDates(cleanPlanting, period.end))
      : null;

  const method =
    mode === "dap"
      ? `Algoritmo do Copiloto BR Sense (queda diurna manhã 06h–09h vs. tarde 16h–19h BRT; limiar 0,20 p.p. × 3; mínimo ≥ ${COPILOT_ROOT_CONFIG.minimumRootDays} dias por fase). Fases fenológicas de ${cropLabel} atreladas ao DAP a partir do plantio (${cleanPlanting?.split("-").reverse().join("/")}).`
      : `Algoritmo do Copiloto BR Sense (queda diurna manhã 06h–09h vs. tarde 16h–19h BRT; limiar 0,20 p.p. × 3; mínimo ≥ ${COPILOT_ROOT_CONFIG.minimumRootDays} dias por janela). Sem data de plantio anual cadastrada: agrupado por janelas cronológicas.`;

  return {
    phases,
    rows,
    method,
    cropLabel,
    plantingDate: cleanPlanting,
    currentDap,
  };
}
