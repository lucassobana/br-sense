import type { ReportTimeRange } from "./types";

export interface ReportPageMeta {
  id: string;
  title: string;
  shortLabel: string;
  orientation: "portrait" | "landscape";
}

/**
 * Nova ordem do relatório conforme regra:
 * 1 (Visão Geral) -> 7 (Solo + Clima, paisagem, sem outorga) -> 2 (Solo) ->
 * 3 (Pluviometria e ET0) -> 4 (Raízes) -> 6 (Imagens NDVI > 90%) -> 5 (Respostas de água)
 */
export const REPORT_PAGES: readonly ReportPageMeta[] = [
  {
    id: "overview",
    title: "Visão geral",
    shortLabel: "Visão geral",
    orientation: "portrait",
  },
  {
    id: "soil-climate",
    title: "Solo + clima",
    shortLabel: "Solo + clima",
    orientation: "landscape",
  },
  {
    id: "soil",
    title: "Solo",
    shortLabel: "Solo",
    orientation: "portrait",
  },
  {
    id: "water",
    title: "Pluviometria e ET0",
    shortLabel: "Pluviometria",
    orientation: "portrait",
  },
  {
    id: "roots",
    title: "Raízes",
    shortLabel: "Raízes",
    orientation: "portrait",
  },
  {
    id: "ndvi",
    title: "Imagens NDVI",
    shortLabel: "NDVI",
    orientation: "portrait",
  },
  {
    id: "events",
    title: "Respostas do pluviômetro",
    shortLabel: "Respostas água",
    orientation: "portrait",
  },
];

export const REPORT_PERIOD_OPTIONS: {
  value: Exclude<ReportTimeRange, "Personalizado">;
  label: string;
}[] = [
  { value: "7d", label: "Últimos 7 Dias" },
  { value: "15d", label: "Últimos 15 Dias" },
  { value: "30d", label: "Últimos 30 Dias" },
  { value: "60d", label: "Últimos 60 Dias" },
  { value: "90d", label: "Últimos 90 Dias" },
  { value: "120d", label: "Últimos 120 Dias" },
];
