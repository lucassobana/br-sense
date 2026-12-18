import type { Measurement } from '../../types';
import {
  getMoistureColorForValue,
  type MoistureLimitsSource,
} from '../../utils/probeStatus';
import { DEPTHS } from './types';
import type { GetMoistureColor, ProbeData, ProbeLayer } from './types';

export interface BrSenseProbeSource extends MoistureLimitsSource {
  id: number | string;
  esn?: string;
  name?: string;
  lat: number;
  lng: number;
  readings: Measurement[];
  online?: boolean;
}

/**
 * Extrai a leitura mais recente de umidade para cada uma das seis profundidades
 * fixas da sonda BRS60 (10, 20, 30, 40, 50, 60 cm), independentemente do filtro
 * global de profundidade.
 */
export function extractProbeLayers(readings: Measurement[]): ProbeLayer[] {
  const latestByDepth = new Map<number, { timestamp: number; moisture: number }>();

  for (const reading of readings ?? []) {
    if (reading.moisture_pct == null) continue;
    const depth = Number(reading.depth_cm);
    const moisture = Number(reading.moisture_pct);
    if (!Number.isFinite(depth) || !Number.isFinite(moisture)) continue;

    const parsedTs = reading.timestamp ? new Date(reading.timestamp).getTime() : 0;
    const timestamp = Number.isFinite(parsedTs) ? parsedTs : 0;
    const current = latestByDepth.get(depth);

    if (!current || timestamp > current.timestamp) {
      latestByDepth.set(depth, { timestamp, moisture });
    }
  }

  return DEPTHS.map((depth) => ({
    depth,
    moisture: latestByDepth.get(depth)?.moisture ?? null,
  }));
}

export function mapPointToProbeData(
  point: BrSenseProbeSource,
  options: {
    latitude?: number;
    longitude?: number;
    rainfall: number | null;
  },
): ProbeData {
  const layers = extractProbeLayers(point.readings);
  const online =
    typeof point.online === 'boolean'
      ? point.online
      : layers.some((layer) => layer.moisture != null);

  return {
    id: String(point.id),
    name: point.name || point.esn || `Sonda ${point.id}`,
    latitude: options.latitude ?? point.lat,
    longitude: options.longitude ?? point.lng,
    rainfall:
      options.rainfall != null && Number.isFinite(options.rainfall)
        ? options.rainfall
        : null,
    online,
    layers,
  };
}

/**
 * Adaptador obrigatório do BR Sense para resolução de cor por sonda/camada,
 * reutilizando exatamente o classificador e as cores do gráfico de umidade.
 */
export function createBrSenseMoistureColorAdapter(
  limitsByProbeId: ReadonlyMap<string, MoistureLimitsSource>,
): GetMoistureColor {
  return ({ probe, moisture }) => {
    const limits = limitsByProbeId.get(probe.id);
    return getMoistureColorForValue(moisture, limits);
  };
}
