import type { Probe } from "../types";

export const STORAGE_KEY_MAP_DEPTH = "brsense_map_depth_filter";
export const STORAGE_KEY_SELECTED_DEPTH_REFS = "brsense_selected_depth_refs";
export const DEPTH_CHANGE_EVENT = "brsense:depth_changed";

export interface ProbeStatusResult {
  statusCode: string;
  activeDepth: number;
  isCustomDepth: boolean;
}

export interface MoistureLimitsSource {
  config_moisture_v1?: number;
  config_moisture_v2?: number;
  config_moisture_v3?: number;
  config_min?: number;
  config_max?: number;
}

export type MoistureStatusCode =
  | "status_critical"
  | "status_alert"
  | "status_ok"
  | "status_saturated";

/**
 * Cores exatas das faixas do gráfico de umidade (SoilMoistureChart).
 * Fonte única de verdade compartilhada entre o gráfico e os pins do mapa.
 */
export const MOISTURE_ZONE_COLORS = {
  critical: "#E53E3E",
  alert: "#D69E2E",
  ok: "#38A169",
  saturated: "#3182CE",
} as const;

export function getMoistureThresholds(source?: MoistureLimitsSource) {
  const v1 =
    source?.config_moisture_v1 ??
    (source?.config_min ? source.config_min - 10 : 30);
  const v2 = source?.config_moisture_v2 ?? (source?.config_min ?? 45);
  const v3 = source?.config_moisture_v3 ?? (source?.config_max ?? 60);

  return { v1, v2, v3 };
}

export function classifyMoistureStatus(
  moisture: number,
  source?: MoistureLimitsSource
): MoistureStatusCode {
  const { v1, v2, v3 } = getMoistureThresholds(source);
  if (moisture < v1) return "status_critical";
  if (moisture < v2) return "status_alert";
  if (moisture <= v3) return "status_ok";
  return "status_saturated";
}

export function getMoistureColorForValue(
  moisture: number,
  source?: MoistureLimitsSource
): string {
  switch (classifyMoistureStatus(moisture, source)) {
    case "status_critical":
      return MOISTURE_ZONE_COLORS.critical;
    case "status_alert":
      return MOISTURE_ZONE_COLORS.alert;
    case "status_ok":
      return MOISTURE_ZONE_COLORS.ok;
    case "status_saturated":
      return MOISTURE_ZONE_COLORS.saturated;
  }
}

export const getStoredMapDepthFilter = (): number => {
  try {
    const val = localStorage.getItem(STORAGE_KEY_MAP_DEPTH);
    if (val) {
      const num = Number(val);
      if (!isNaN(num) && num > 0) return num;
    }
  } catch (err) {
    console.error("Erro ao obter mapDepthFilter:", err);
  }
  return 20;
};

export const setStoredMapDepthFilter = (depth: number) => {
  try {
    localStorage.setItem(STORAGE_KEY_MAP_DEPTH, String(depth));
    window.dispatchEvent(new CustomEvent(DEPTH_CHANGE_EVENT));
  } catch (err) {
    console.error("Erro ao salvar mapDepthFilter:", err);
  }
};

export const getStoredSelectedDepthRefs = (): Record<number, number | null> => {
  try {
    const val = localStorage.getItem(STORAGE_KEY_SELECTED_DEPTH_REFS);
    if (val) {
      return JSON.parse(val);
    }
  } catch (err) {
    console.error("Erro ao obter selectedDepthRefs:", err);
  }
  return {};
};

export const setStoredSelectedDepthRefs = (refs: Record<number, number | null>) => {
  try {
    localStorage.setItem(STORAGE_KEY_SELECTED_DEPTH_REFS, JSON.stringify(refs));
    window.dispatchEvent(new CustomEvent(DEPTH_CHANGE_EVENT));
  } catch (err) {
    console.error("Erro ao salvar selectedDepthRefs:", err);
  }
};

/**
 * Calcula o status de umidade da sonda respeitando rigorosamente a hierarquia:
 * 1º Profundidade personalizada/travada da própria sonda (se definida, tem prioridade absoluta)
 * 2º Profundidade de referência global do mapa (fallback padrão)
 */
export function computeProbeStatus(
  probe: Probe,
  selectedDepthRefs: Record<number, number | null>,
  mapDepthFilter: number
): ProbeStatusResult {
  const probeDepthRef = selectedDepthRefs[probe.id];
  const isCustomDepth = probeDepthRef !== undefined && probeDepthRef !== null;
  const activeDepth = isCustomDepth ? Number(probeDepthRef) : Number(mapDepthFilter ?? 20);

  // Limites de umidade configurados com fallback de segurança padrão (30, 45, 60)
  const pLimits = probe as Probe & MoistureLimitsSource;

  const readings = probe.readings || [];

  // Filtra as leituras correspondentes à profundidade ativa (compara Number para evitar problemas de float/string)
  const filteredReadings = readings.filter(
    (r) => Number(r.depth_cm) === Number(activeDepth)
  );

  const validReading = [...filteredReadings]
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .find((r) => r.moisture_pct !== null && r.moisture_pct !== undefined);

  let statusCode = "status_offline";

  if (validReading) {
    statusCode = classifyMoistureStatus(Number(validReading.moisture_pct), pLimits);
  }

  return {
    statusCode,
    activeDepth,
    isCustomDepth,
  };
}

export interface ProbeFilterableItem {
  esn?: string | null;
  isManualProbe?: boolean;
}

export const isManualPinItem = (item: ProbeFilterableItem): boolean =>
  Boolean(item.isManualProbe);

export const isActiveProbeItem = (item: ProbeFilterableItem): boolean =>
  !isManualPinItem(item) && (item.esn ?? "").trim().startsWith("0-50");

export const countProbeFilterStats = (items: ProbeFilterableItem[]) => {
  let manualCount = 0;
  let genericProbeCount = 0;
  let activeCount = 0;

  for (const item of items) {
    if (isManualPinItem(item)) {
      manualCount += 1;
    } else if (isActiveProbeItem(item)) {
      activeCount += 1;
    } else {
      genericProbeCount += 1;
    }
  }

  return {
    totalCount: items.length,
    manualCount,
    genericProbeCount,
    activeCount,
  };
};
