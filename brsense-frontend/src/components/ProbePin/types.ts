export const DEPTHS = [10, 20, 30, 40, 50, 60] as const;
export type ProbeDepth = (typeof DEPTHS)[number];

export interface ProbeLayer {
  depth: ProbeDepth;
  moisture: number | null;
}

export interface ProbeData {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  rainfall: number | null;
  online: boolean;
  layers: readonly ProbeLayer[];
}

// Adaptador obrigatório: reutilizar a mesma função de classificação e
// resolução de cor do gráfico de umidade, por sonda e profundidade.
// Deve devolver uma cor CSS válida (não um token Chakra sem resolução).
export type GetMoistureColor = (args: {
  probe: ProbeData;
  depth: ProbeDepth;
  moisture: number;
}) => string | null | undefined;

export const NO_DATA_COLOR = '#8491A3';

export function isProbeDepth(value: number): value is ProbeDepth {
  return (DEPTHS as readonly number[]).includes(value);
}

export function toProbeDepth(
  value: number | null | undefined,
  fallback: ProbeDepth = 20,
): ProbeDepth {
  const numeric = Number(value);
  return isProbeDepth(numeric) ? numeric : fallback;
}

export function resolveLayerColor(
  probe: ProbeData,
  depth: ProbeDepth,
  getMoistureColor: GetMoistureColor,
  fallback = NO_DATA_COLOR,
): string {
  const value = probe.layers.find((layer) => layer.depth === depth)?.moisture;
  if (!probe.online || value == null || !Number.isFinite(value)) return fallback;
  return getMoistureColor({ probe, depth, moisture: value }) || fallback;
}
