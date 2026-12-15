import type { SeasonReportData } from "./types";

type Cell = string | number | null | undefined;

const readingStatusPt = {
  valid: "Válido",
  missing: "Ausente",
  excluded: "Excluído",
} as const;

function cell(value: Cell): string {
  if (value == null) return "";
  const text =
    typeof value === "number"
      ? String(value)
      : /^[=+@-]/.test(value)
        ? `'${value}`
        : value;
  return `"${text.replaceAll('"', '""')}"`;
}

export function rawReportCsv(report: SeasonReportData): string {
  const rows: Cell[][] = [
    [
      "tipo",
      "camada_cm",
      "data_hora_medicao_ou_fase",
      "valor",
      "unidade",
      "situacao",
      "observacao",
    ],
  ];

  for (const layer of report.layers) {
    for (const r of layer.moisture) {
      rows.push([
        "umidade",
        layer.depthCm,
        r.measuredAt,
        r.value,
        "% v/v",
        readingStatusPt[r.status],
        r.reason,
      ]);
    }
    for (const r of layer.temperature) {
      rows.push([
        "temperatura_solo",
        layer.depthCm,
        r.measuredAt,
        r.value,
        "°C",
        readingStatusPt[r.status],
        r.reason,
      ]);
    }
  }

  for (const r of report.weatherDaily) {
    rows.push([
      "et0",
      null,
      r.date,
      r.et0Mm,
      "mm/dia",
      r.et0Mm === null ? "Ausente" : "Válido",
      r.source,
    ]);
  }

  for (const r of report.waterDaily) {
    rows.push([
      "pluviometria_dia",
      null,
      r.date,
      r.capturedMm,
      "mm",
      r.complete ? "Completo" : "Parcial",
      null,
    ]);
  }

  for (const r of report.waterEvents) {
    rows.push([
      "evento_pluviometro",
      null,
      r.startedAt,
      r.capturedMm,
      "mm",
      r.id,
      null,
    ]);
  }

  for (const row of report.rootActivity.rows) {
    row.values.forEach((v, i) => {
      const phase = report.rootActivity.phases[i];
      rows.push([
        "atividade_radicular_copiloto",
        row.depthCm,
        phase ? `${phase.label} (${phase.dapRangeLabel})` : "",
        v,
        "indice_0_100",
        row.levels[i] ?? "nao_identificada",
        report.rootActivity.method,
      ]);
    });
  }

  for (const img of report.ndvi.images) {
    rows.push([
      "ndvi_imagem",
      null,
      img.acquiredAt,
      img.mean,
      "ndvi_medio",
      `visualizacao_${img.validPct}%`,
      `${img.areaName} (${img.satellite})`,
    ]);
  }

  return "\uFEFF" + rows.map((row) => row.map(cell).join(";")).join("\r\n");
}

export function downloadText(filename: string, text: string, mime: string) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportReportJson(report: SeasonReportData) {
  downloadText(
    `${report.id}.json`,
    JSON.stringify(report, null, 2),
    "application/json;charset=utf-8",
  );
}

export function exportReportCsv(report: SeasonReportData) {
  downloadText(
    `${report.id}.csv`,
    rawReportCsv(report),
    "text/csv;charset=utf-8",
  );
}
