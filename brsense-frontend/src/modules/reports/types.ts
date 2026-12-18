import type { NdviBin } from "../ndvi/shared/types";

export type ReportTimeRange =
  | "7d"
  | "15d"
  | "30d"
  | "60d"
  | "90d"
  | "120d"
  | "Personalizado";

export interface LocalPeriod {
  start: string; // YYYY-MM-DD
  end: string;   // YYYY-MM-DD
}

export interface Reading {
  measuredAt: string; // ISO 8601
  value: number | null;
  status: "valid" | "missing" | "excluded";
  reason?: string;
}

export interface LayerThreshold {
  startsOn: string;
  endsOn: string;
  low: number;  // v2 (limite inferior da faixa ideal)
  high: number; // v3 (limite superior da faixa ideal)
  criticalLow?: number; // v1 (limite crítico)
  phase?: string;
}

export interface LayerStatistics {
  expectedHours: number | null;
  validHours: number | null;
  belowHours: number | null;
  targetHours: number | null;
  aboveHours: number | null;
  expectedReadings: number | null;
  validReadings: number | null;
  method: string;
}

export interface TemperatureSummary {
  minC: number | null;
  meanC: number | null;
  maxC: number | null;
}

export interface SoilLayer {
  depthCm: number;
  moistureUnit: "percent_vwc";
  expectedIntervalMinutes: number;
  moisture: Reading[];
  temperature: Reading[];
  thresholds: LayerThreshold[];
  statistics: LayerStatistics;
  temperatureSummary: TemperatureSummary | null;
}

export interface WeatherDailyEntry {
  date: string; // YYYY-MM-DD
  et0Mm: number | null;
  precipitationMm?: number | null;
  tempMinC?: number | null;
  tempMaxC?: number | null;
  source: string;
}

export interface WaterDailyEntry {
  date: string; // YYYY-MM-DD
  capturedMm: number | null;
  complete: boolean;
}

export interface WaterEvent {
  id: string;
  sensorId: string;
  startedAt: string; // ISO 8601
  endedAt: string | null;
  capturedMm: number;
}

export interface EventLayerResponse {
  depthCm: number;
  before: number | null;
  after: number | null;
  variationPp: number | null;
  responseMinutes: number | null;
}

export interface EventAnalysis {
  eventId: string;
  startedAt: string;
  capturedMm: number;
  note: string;
  layers: EventLayerResponse[];
}

export type RootActivityLevel =
  | "alta"
  | "moderada"
  | "baixa"
  | "nao_identificada";

export interface RootActivityPhase {
  code: string;
  label: string;
  dapRangeLabel: string;
  startDap: number | null;
  endDap: number | null;
}

export interface RootActivityRow {
  depthCm: number;
  /** Escala 0 a 100 (score do Copiloto * 100), ou null se dias válidos < minimum_root_days */
  values: (number | null)[];
  levels: RootActivityLevel[];
}

export interface RootActivityData {
  phases: RootActivityPhase[];
  rows: RootActivityRow[];
  method: string;
  cropLabel: string;
  plantingDate: string | null;
  currentDap: number | null;
}

export interface NdviReportImage {
  areaId: string;
  areaName: string;
  sceneId: string;
  acquiredAt: string;
  satellite: string;
  validPct: number;
  mean: number | null;
  min: number | null;
  max: number | null;
  pngUrl: string;
  histogram: NdviBin[];
}

export interface NdviReportState {
  status: "idle" | "loading" | "ready" | "error";
  hasArea: boolean;
  areaName?: string;
  totalScenesChecked: number;
  images: NdviReportImage[];
  errorMessage?: string;
}

export interface SeasonReportData {
  id: string;
  revision: number;
  generatedAt: string;
  timeZone: string;
  farm: { id: string; name: string };
  point: { id: string; esn: string; name: string };
  crop: string;
  plantingDate: string | null;
  currentDap: number | null;
  period: LocalPeriod;
  periodLabel: string;
  layers: SoilLayer[];
  weatherDaily: WeatherDailyEntry[];
  waterDaily: WaterDailyEntry[];
  waterEvents: WaterEvent[];
  eventAnalyses: EventAnalysis[];
  rootActivity: RootActivityData;
  ndvi: NdviReportState;
}
