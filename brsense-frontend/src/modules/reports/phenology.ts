import type { LocalPeriod, RootActivityPhase } from "./types";

interface CropStageDefinition {
  code: string;
  label: string;
  startDap: number;
  endDap: number;
}

interface CropPhenologyTable {
  canonicalName: string;
  aliases: string[];
  perennial?: boolean;
  stages: CropStageDefinition[];
}

/**
 * Tabelas fenológicas por cultura atreladas ao DAP (Dias Após o Plantio).
 * Escalas agronômicas usuais (Fehr & Caviness para Soja; Ritchie & Hanway para Milho;
 * Fernández para Feijão; Marur & Ruano para Algodão; Zadoks/Feekes para Trigo/Aveia).
 */
const CROP_PHENOLOGY_TABLES: CropPhenologyTable[] = [
  {
    canonicalName: "Soja",
    aliases: ["soja", "soybean", "soy"],
    stages: [
      { code: "VE-VC", label: "VE-VC", startDap: 0, endDap: 7 },
      { code: "V1-V3", label: "V1-V3", startDap: 8, endDap: 21 },
      { code: "V4-V6", label: "V4-V6", startDap: 22, endDap: 35 },
      { code: "V7-Vn", label: "V7-Vn", startDap: 36, endDap: 45 },
      { code: "R1-R2", label: "R1-R2", startDap: 46, endDap: 60 },
      { code: "R3-R4", label: "R3-R4", startDap: 61, endDap: 75 },
      { code: "R5.1-R5.5", label: "R5.1-R5.5", startDap: 76, endDap: 95 },
      { code: "R6-R8", label: "R6-R8", startDap: 96, endDap: 140 },
    ],
  },
  {
    canonicalName: "Milho",
    aliases: ["milho", "corn", "maize", "silagem"],
    stages: [
      { code: "VE-V2", label: "VE-V2", startDap: 0, endDap: 12 },
      { code: "V3-V5", label: "V3-V5", startDap: 13, endDap: 25 },
      { code: "V6-V8", label: "V6-V8", startDap: 26, endDap: 40 },
      { code: "V9-V12", label: "V9-V12", startDap: 41, endDap: 55 },
      { code: "VT-R1", label: "VT-R1", startDap: 56, endDap: 70 },
      { code: "R2-R3", label: "R2-R3", startDap: 71, endDap: 90 },
      { code: "R4-R5", label: "R4-R5", startDap: 91, endDap: 115 },
      { code: "R6", label: "R6", startDap: 116, endDap: 150 },
    ],
  },
  {
    canonicalName: "Feijão",
    aliases: ["feijao", "bean", "caupi"],
    stages: [
      { code: "V0-V2", label: "V0-V2", startDap: 0, endDap: 10 },
      { code: "V3", label: "V3", startDap: 11, endDap: 20 },
      { code: "V4", label: "V4", startDap: 21, endDap: 32 },
      { code: "R5-R6", label: "R5-R6", startDap: 33, endDap: 45 },
      { code: "R7", label: "R7", startDap: 46, endDap: 60 },
      { code: "R8", label: "R8", startDap: 61, endDap: 75 },
      { code: "R9", label: "R9", startDap: 76, endDap: 100 },
    ],
  },
  {
    canonicalName: "Algodão",
    aliases: ["algodao", "cotton"],
    stages: [
      { code: "V0-V2", label: "V0-V2", startDap: 0, endDap: 15 },
      { code: "V3-V6", label: "V3-V6", startDap: 16, endDap: 35 },
      { code: "B1-B4", label: "B1-B4", startDap: 36, endDap: 60 },
      { code: "F1-F5", label: "F1-F5", startDap: 61, endDap: 95 },
      { code: "C1-C5", label: "C1-C5", startDap: 96, endDap: 135 },
      { code: "Maturação", label: "Maturação", startDap: 136, endDap: 190 },
    ],
  },
  {
    canonicalName: "Trigo",
    aliases: ["trigo", "wheat", "aveia", "cevada", "centeio"],
    stages: [
      { code: "Emerg.", label: "Emergência", startDap: 0, endDap: 12 },
      { code: "Perfilh.", label: "Perfilhamento", startDap: 13, endDap: 35 },
      { code: "Along.", label: "Alongamento", startDap: 36, endDap: 55 },
      { code: "Emborr.", label: "Emborrach.", startDap: 56, endDap: 70 },
      { code: "Flor.", label: "Florescimento", startDap: 71, endDap: 85 },
      { code: "Enchim.", label: "Enchimento", startDap: 86, endDap: 105 },
      { code: "Matur.", label: "Maturação", startDap: 106, endDap: 140 },
    ],
  },
  {
    canonicalName: "Sorgo",
    aliases: ["sorgo", "sorghum"],
    stages: [
      { code: "VE-V3", label: "VE-V3", startDap: 0, endDap: 15 },
      { code: "V4-V6", label: "V4-V6", startDap: 16, endDap: 35 },
      { code: "Emborr.", label: "Emborrach.", startDap: 36, endDap: 55 },
      { code: "Flor.", label: "Florescimento", startDap: 56, endDap: 70 },
      { code: "Enchim.", label: "Enchimento", startDap: 71, endDap: 100 },
      { code: "Matur.", label: "Maturação", startDap: 101, endDap: 135 },
    ],
  },
  {
    canonicalName: "Tomate",
    aliases: ["tomate", "tomato"],
    stages: [
      { code: "Estab.", label: "Estabelec.", startDap: 0, endDap: 20 },
      { code: "Veg.", label: "Vegetativo", startDap: 21, endDap: 45 },
      { code: "Flor.", label: "Floração", startDap: 46, endDap: 65 },
      { code: "Frutif.", label: "Frutificação", startDap: 66, endDap: 95 },
      { code: "Matur.", label: "Maturação", startDap: 96, endDap: 130 },
    ],
  },
  {
    canonicalName: "Batata",
    aliases: ["batata", "potato", "cenoura", "alho", "beterraba"],
    stages: [
      { code: "Brot./Em.", label: "Emergência", startDap: 0, endDap: 20 },
      { code: "Veg.", label: "Vegetativo", startDap: 21, endDap: 45 },
      { code: "Tuberiz.", label: "Tuberização", startDap: 46, endDap: 70 },
      { code: "Enchim.", label: "Enchimento", startDap: 71, endDap: 100 },
      { code: "Senesc.", label: "Maturação", startDap: 101, endDap: 135 },
    ],
  },
  {
    canonicalName: "Café",
    aliases: ["cafe", "coffee", "pastagem", "pasto", "brachiaria", "cana", "citros", "laranja"],
    perennial: true,
    stages: [],
  },
];

const GENERIC_ANNUAL_STAGES: CropStageDefinition[] = [
  { code: "VE-V2", label: "VE-V2", startDap: 0, endDap: 14 },
  { code: "V3-V6", label: "V3-V6", startDap: 15, endDap: 35 },
  { code: "V7-Vn", label: "V7-Vn", startDap: 36, endDap: 55 },
  { code: "R1-R3", label: "R1-R3", startDap: 56, endDap: 80 },
  { code: "R4-R5", label: "R4-R5", startDap: 81, endDap: 105 },
  { code: "R6+", label: "R6+", startDap: 106, endDap: 160 },
];

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function daysBetweenIsoDates(startIso: string, endIso: string): number {
  const s = new Date(`${startIso.slice(0, 10)}T12:00:00Z`).getTime();
  const e = new Date(`${endIso.slice(0, 10)}T12:00:00Z`).getTime();
  if (!Number.isFinite(s) || !Number.isFinite(e)) return 0;
  return Math.round((e - s) / 86_400_000);
}

export function resolveCropPhenology(cropName?: string | null): {
  cropLabel: string;
  perennial: boolean;
  stages: CropStageDefinition[];
} {
  const raw = cropName?.trim() || "";
  if (!raw) {
    return {
      cropLabel: "Cultura não informada",
      perennial: false,
      stages: GENERIC_ANNUAL_STAGES,
    };
  }
  const normalized = normalizeText(raw);
  const matched = CROP_PHENOLOGY_TABLES.find((table) =>
    table.aliases.some((alias) => normalized.includes(alias)),
  );
  if (matched) {
    return {
      cropLabel: raw,
      perennial: Boolean(matched.perennial),
      stages: matched.stages,
    };
  }
  return {
    cropLabel: raw,
    perennial: false,
    stages: GENERIC_ANNUAL_STAGES,
  };
}

/**
 * Retorna a lista de fases aplicáveis ao período selecionado.
 * Quando há `data_plantio` e cultura anual, atrela cada fase ao intervalo de DAP real
 * da cultura que intersecta o período do relatório.
 * Caso contrário (cultura perene ou sem data de plantio), agrupa o período em janelas semanais.
 */
export function buildPhasesForPeriod(
  cropName: string | null | undefined,
  plantingDate: string | null | undefined,
  period: LocalPeriod,
): {
  mode: "dap" | "weekly";
  cropLabel: string;
  phases: RootActivityPhase[];
  resolvePhaseIndex: (localDate: string) => number;
} {
  const { cropLabel, perennial, stages } = resolveCropPhenology(cropName);
  const cleanPlanting = plantingDate ? plantingDate.slice(0, 10) : null;
  const hasValidPlanting =
    Boolean(cleanPlanting) && /^\d{4}-\d{2}-\d{2}$/.test(cleanPlanting!);

  if (hasValidPlanting && !perennial && stages.length > 0) {
    const periodStartDap = daysBetweenIsoDates(cleanPlanting!, period.start);
    const periodEndDap = daysBetweenIsoDates(cleanPlanting!, period.end);

    // Seleciona todas as fases fenológicas que intersectam [periodStartDap, periodEndDap]
    const overlapping = stages.filter(
      (s) => s.endDap >= periodStartDap && s.startDap <= periodEndDap,
    );

    const activeStages: CropStageDefinition[] = [];
    if (periodStartDap < 0) {
      activeStages.push({
        code: "Pré-plantio",
        label: "Pré-plantio",
        startDap: periodStartDap,
        endDap: -1,
      });
    }
    activeStages.push(...overlapping);

    const lastStage = stages[stages.length - 1];
    if (lastStage && periodEndDap > lastStage.endDap) {
      activeStages.push({
        code: "Pós-ciclo",
        label: "Pós-ciclo",
        startDap: lastStage.endDap + 1,
        endDap: periodEndDap,
      });
    }

    if (activeStages.length > 0) {
      const phases: RootActivityPhase[] = activeStages.map((s) => ({
        code: s.code,
        label: s.label,
        dapRangeLabel:
          s.endDap < 0
            ? `< 0 DAP`
            : `${Math.max(0, s.startDap)}–${s.endDap} DAP`,
        startDap: s.startDap,
        endDap: s.endDap,
      }));

      return {
        mode: "dap",
        cropLabel,
        phases,
        resolvePhaseIndex: (localDate: string) => {
          const dap = daysBetweenIsoDates(cleanPlanting!, localDate);
          return activeStages.findIndex(
            (s) => dap >= s.startDap && dap <= s.endDap,
          );
        },
      };
    }
  }

  // Fallback para cultura perene ou sem data de plantio: agrupa em semanas do período
  const totalDays = Math.max(1, daysBetweenIsoDates(period.start, period.end) + 1);
  const bucketDays = totalDays <= 14 ? 7 : totalDays <= 45 ? 7 : 14;
  const bucketCount = Math.max(1, Math.ceil(totalDays / bucketDays));
  const phases: RootActivityPhase[] = [];

  for (let i = 0; i < bucketCount; i++) {
    const offsetStart = i * bucketDays;
    const offsetEnd = Math.min(totalDays - 1, (i + 1) * bucketDays - 1);
    const dStart = new Date(`${period.start}T12:00:00Z`);
    dStart.setUTCDate(dStart.getUTCDate() + offsetStart);
    const dEnd = new Date(`${period.start}T12:00:00Z`);
    dEnd.setUTCDate(dEnd.getUTCDate() + offsetEnd);

    const fmt = (d: Date) =>
      `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;

    phases.push({
      code: bucketDays === 7 ? `Sem ${i + 1}` : `Per ${i + 1}`,
      label: bucketDays === 7 ? `Sem ${i + 1}` : `Per ${i + 1}`,
      dapRangeLabel: `${fmt(dStart)}–${fmt(dEnd)}`,
      startDap: null,
      endDap: null,
    });
  }

  return {
    mode: "weekly",
    cropLabel,
    phases,
    resolvePhaseIndex: (localDate: string) => {
      const offset = daysBetweenIsoDates(period.start, localDate);
      if (offset < 0) return -1;
      const idx = Math.floor(offset / bucketDays);
      return idx >= 0 && idx < phases.length ? idx : -1;
    },
  };
}
