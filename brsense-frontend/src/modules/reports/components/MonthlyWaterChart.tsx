import { Box } from "@chakra-ui/react";
import { number, shortDate, summarize } from "../domain";
import { chartColors } from "../theme";
import type { SeasonReportData } from "../types";
import { useElementWidth } from "../useElementWidth";

export function MonthlyWaterChart({
  report,
  light = false,
  fixedWidth,
}: {
  report: SeasonReportData;
  light?: boolean;
  fixedWidth?: number;
}) {
  const { ref, width } = useElementWidth(fixedWidth);
  const summary = summarize(report);
  const colors = chartColors(light);

  // Para períodos curtos (<= 1 mês), exibe barras por semana para maior detalhamento;
  // para períodos multi-mês, exibe barras mensais.
  const useWeekly = summary.months.length <= 1 && summary.weeks.length > 1;

  const items = useWeekly
    ? summary.weeks.map((w) => ({
        key: `w-${w.weekIndex}`,
        label: `${shortDate(w.startDate)}`,
        captured: w.captured,
        partial: false,
      }))
    : summary.months.map((m) => ({
        key: m.month,
        label: `${m.month.slice(5)}/${m.month.slice(2, 4)}`,
        captured: m.captured,
        partial: m.partial,
      }));

  const height = light ? 185 : 220;
  const left = 45;
  const right = 15;
  const top = 26;
  const bottom = height - 38;
  const pw = Math.max(1, width - left - right);

  const max = Math.max(
    20,
    Math.ceil(Math.max(0, ...items.map((m) => m.captured ?? 0)) / 20) * 20,
  );
  const y = (v: number) => bottom - (v / max) * (bottom - top);

  return (
    <Box ref={ref} minW="0">
      <svg
        role="img"
        aria-label={
          useWeekly
            ? "Água captada pelo pluviômetro por semana em milímetros"
            : "Água captada pelo pluviômetro por mês em milímetros"
        }
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        style={{ fontFamily: "Arial, Helvetica, sans-serif", fontSize: "11px" }}
      >
        <text x={left} y="14" fill={colors.muted}>
          {useWeekly ? "Água captada por semana (mm)" : "Água captada por mês (mm)"}
        </text>
        {Array.from({ length: 5 }, (_, i) => (
          <g key={i}>
            <line
              x1={left}
              x2={width - right}
              y1={y((max * i) / 4)}
              y2={y((max * i) / 4)}
              stroke={colors.grid}
              strokeWidth=".6"
            />
            <text
              x={left - 7}
              y={y((max * i) / 4) + 4}
              textAnchor="end"
              fill={colors.muted}
            >
              {number((max * i) / 4, 0)}
            </text>
          </g>
        ))}
        {items.map((item, i) => {
          const x = left + (pw * (i + 0.5)) / Math.max(1, items.length);
          const bw = Math.min(44, (pw / Math.max(1, items.length)) * 0.55);
          const showLabel =
            items.length <= 8 || i % Math.ceil(items.length / 6) === 0;
          return (
            <g key={item.key}>
              {item.captured !== null && (
                <>
                  <rect
                    x={x - bw / 2}
                    y={y(item.captured)}
                    width={bw}
                    height={Math.max(0, bottom - y(item.captured))}
                    fill={colors.water}
                    opacity={item.partial ? 0.6 : 1}
                    rx="2"
                  />
                  {item.captured > 0 && (
                    <text
                      x={x}
                      y={Math.max(top + 10, y(item.captured) - 4)}
                      textAnchor="middle"
                      fill={colors.text}
                      fontSize="10px"
                    >
                      {number(item.captured, 1)}
                    </text>
                  )}
                </>
              )}
              {showLabel && (
                <text
                  x={x}
                  y={height - 15}
                  textAnchor="middle"
                  fill={colors.muted}
                >
                  {item.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </Box>
  );
}
