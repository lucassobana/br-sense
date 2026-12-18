import { Box, Button, Flex, Text } from "@chakra-ui/react";
import { useId, useMemo, useState, type PointerEvent } from "react";
import {
  addDays,
  calendarDays,
  dayStart,
  detailRows,
  fullDate,
  groupedDetailRows,
  localClock,
  localDay,
  nearestReading,
  number,
  periodBounds,
  readingPath,
  readingsInPeriod,
  resolveFluxGroupingMode,
  shortDate,
  sumKnown,
} from "../domain";
import { chartColors } from "../theme";
import type { LocalPeriod, SeasonReportData } from "../types";
import { useElementWidth } from "../useElementWidth";
import { DataTable } from "./ui";

export interface SoilClimateChartProps {
  report: SeasonReportData;
  period: LocalPeriod;
  showFlux?: boolean;
  light?: boolean;
  fixedWidth?: number;
  height?: number;
  interactive?: boolean;
}

/**
 * Gráfico SVG em React para TODAS as profundidades monitoradas da sonda.
 * - Preserva datas e horas originais e interrompe as curvas nas lacunas.
 * - Sem painel de outorga (removido conforme especificação).
 */
export function SoilClimateChart({
  report,
  period,
  showFlux = true,
  light = false,
  fixedWidth,
  height = showFlux ? 420 : 250,
  interactive = true,
}: SoilClimateChartProps) {
  const { ref, width } = useElementWidth(fixedWidth);
  const clip = `brs-${useId().replaceAll(":", "")}`;
  const [hidden, setHidden] = useState<Set<number>>(() => new Set());
  const [inspectAt, setInspectAt] = useState<number | null>(null);
  const colors = chartColors(light);

  // Sempre traz TODAS as profundidades monitoradas
  const layers = report.layers;

  const series = useMemo(
    () =>
      layers.map((layer) => ({
        layer,
        samples: readingsInPeriod(layer.moisture, period, report.timeZone),
      })),
    [layers, period, report.timeZone],
  );

  const rows = useMemo(
    () => (showFlux ? detailRows(report, period) : []),
    [report, period, showFlux],
  );

  const fluxGroupingMode = useMemo(
    () => resolveFluxGroupingMode(period, report.periodLabel),
    [period, report.periodLabel],
  );

  const groupedRows = useMemo(
    () => (showFlux ? groupedDetailRows(report, period, fluxGroupingMode) : []),
    [report, period, showFlux, fluxGroupingMode],
  );

  const totalEt0 = useMemo(
    () => (showFlux ? sumKnown(rows.map((r) => r.et0)) : null),
    [rows, showFlux],
  );

  const totalWater = useMemo(
    () => (showFlux ? sumKnown(rows.map((r) => r.water)) : null),
    [rows, showFlux],
  );

  const days = useMemo(() => calendarDays(period), [period]);
  const [start, end] = periodBounds(period, report.timeZone);
  const safeSpan = Math.max(1, end - start);

  const left = showFlux ? 94 : 52;
  const right = showFlux ? 40 : 16;
  const top = showFlux ? (width < 380 ? 124 : 108) : 26;
  const bottom = height - (showFlux ? 26 : 38);
  const plotWidth = Math.max(1, width - left - right);
  const plotHeight = Math.max(1, bottom - top);

  const totalColWidth = width < 480 ? 54 : 68;
  const headerGroupsEnd = Math.max(left + 40, width - totalColWidth);
  const headerGroupsWidth = Math.max(1, headerGroupsEnd - left);
  const groupColWidth = headerGroupsWidth / Math.max(1, groupedRows.length);
  const compactGroupLabel = groupColWidth < 68;
  const tightGroupLabel = groupColWidth < 36;
  const headerPeriodLabel =
    fluxGroupingMode === "daily"
      ? "Data"
      : fluxGroupingMode === "every2days"
        ? "Período (2d)"
        : "Semana";

  const x = (instant: number) =>
    left + ((instant - start) / safeSpan) * plotWidth;

  const dayCenter = (day: string) =>
    x(
      (dayStart(day, report.timeZone) +
        dayStart(addDays(day, 1), report.timeZone)) /
        2,
    );

  // Faixas configuradas da sonda (comuns a todas as camadas)
  const firstLayer = layers[0];
  const ranges =
    firstLayer?.thresholds.filter(
      (r) => r.endsOn >= period.start && r.startsOn <= period.end,
    ) ?? [];

  const validValues = series.flatMap((s) =>
    s.samples
      .filter((p) => p.status === "valid" && p.value !== null)
      .map((p) => p.value!),
  );

  const domain = [...validValues, ...ranges.flatMap((r) => [r.low, r.high])];
  const lo = domain.length
    ? Math.max(
        0,
        Math.floor(domain.reduce((a, b) => Math.min(a, b), Infinity) - 2),
      )
    : 0;
  const hi = domain.length
    ? Math.min(
        100,
        Math.ceil(domain.reduce((a, b) => Math.max(a, b), -Infinity) + 2),
      )
    : 100;
  const safeYRange = Math.max(1, hi - lo);
  const y = (value: number) => top + ((hi - value) / safeYRange) * plotHeight;

  const mmMax = Math.max(
    10,
    Math.ceil(
      (Math.max(0, ...rows.flatMap((r) => [r.water ?? 0, r.et0 ?? 0])) * 1.2) /
        10,
    ) * 10,
  );
  const mmY = (value: number) => top + (value / mmMax) * plotHeight;

  const maxLabels = Math.max(2, Math.floor(plotWidth / (showFlux ? 58 : 70)));
  const step = Math.max(
    1,
    Math.ceil((days.length - 1) / Math.max(1, maxLabels - 1)),
  );
  const ticks = days.map((_, i) => i).filter((i) => i % step === 0);
  if (days.length > 1 && ticks[ticks.length - 1] !== days.length - 1) {
    if (
      ticks.length > 1 &&
      days.length - 1 - ticks[ticks.length - 1]! < step * 0.65
    ) {
      ticks.pop();
    }
    ticks.push(days.length - 1);
  }

  let et0Path = "";
  let open = false;
  for (const row of rows) {
    if (row.et0 === null) {
      open = false;
      continue;
    }
    et0Path += `${open ? "L" : "M"}${dayCenter(row.date).toFixed(2)},${mmY(row.et0).toFixed(2)} `;
    open = true;
  }

  const activeTime =
    inspectAt === null ? null : Math.max(start, Math.min(end - 1, inspectAt));
  const activeDate =
    activeTime === null
      ? null
      : localDay(new Date(activeTime).toISOString(), report.timeZone);
  const activeRow = rows.find((r) => r.date === activeDate);
  const activeReadings =
    activeTime === null
      ? []
      : series
          .filter((s) => !hidden.has(s.layer.depthCm))
          .map((s) => ({
            layer: s.layer,
            reading: nearestReading(
              s.samples,
              activeTime,
              Math.max(s.layer.expectedIntervalMinutes * 60_000 * 1.5, 3_600_000),
            ),
          }));

  function inspect(event: PointerEvent<SVGRectElement>) {
    const svg = event.currentTarget.ownerSVGElement;
    if (!svg) return;
    const bounds = svg.getBoundingClientRect();
    const px = ((event.clientX - bounds.left) * width) / bounds.width;
    setInspectAt(
      start + Math.max(0, Math.min(1, (px - left) / plotWidth)) * safeSpan,
    );
  }

  return (
    <Box
      ref={ref}
      minW="0"
      data-testid={showFlux ? "integrated-chart" : "soil-chart"}
    >
      {showFlux && (
        <Text className="brs-mobile-scroll-hint">
          Deslize para o lado para ver toda a tabela e o gráfico.
        </Text>
      )}
      <Box className={showFlux ? "brs-flux-chart-scroll" : undefined}>
        <svg
          viewBox={`0 0 ${width} ${height}`}
          width="100%"
          style={{
            display: "block",
            fontFamily: "Arial, Helvetica, sans-serif",
            fontSize: showFlux ? "11px" : "12px",
            color: colors.muted,
          }}
        role="img"
        aria-label={
          showFlux
            ? `Gráfico integrado de todas as profundidades; acima: resumo ${
                fluxGroupingMode === "daily"
                  ? "diário"
                  : fluxGroupingMode === "every2days"
                    ? "a cada 2 dias"
                    : "semanal"
              } de ET0 e Pluviometria em mm com total do período.`
            : "Evolução da umidade do solo em todas as profundidades monitoradas"
        }
      >
        <title>
          {showFlux
            ? "Solo (todas as profundidades), pluviometria e ET0"
            : "Umidade do solo em todas as profundidades"}
        </title>
        <defs>
          <clipPath id={clip}>
            <rect x={left} y={top} width={plotWidth} height={plotHeight} />
          </clipPath>
        </defs>

        {showFlux && (
          <g fill={colors.muted} data-testid="flux-header">
            <rect
              x={headerGroupsEnd}
              y="0"
              width={Math.max(0, width - headerGroupsEnd)}
              height="70"
              fill={light ? "#EEF4FA" : "#19243B"}
              rx="3"
            />
            <line
              x1="0"
              x2={width}
              y1="25"
              y2="25"
              stroke={colors.grid}
              strokeWidth="0.6"
            />
            <line
              x1="0"
              x2={width}
              y1="47"
              y2="47"
              stroke={colors.grid}
              strokeWidth="0.6"
            />
            <line
              x1="0"
              x2={width}
              y1="70"
              y2="70"
              stroke={colors.grid}
              strokeWidth="0.8"
            />
            <line
              x1={headerGroupsEnd}
              x2={headerGroupsEnd}
              y1="0"
              y2="70"
              stroke={colors.grid}
              strokeWidth="1"
            />

            <text x="0" y="16" fontWeight="600" fill={colors.text}>
              {headerPeriodLabel}
            </text>
            <text x="0" y="40">
              ET0 (mm)
            </text>
            <text x="0" y="62">
              Pluviometria
            </text>

            {groupedRows.map((group, idx) => {
              const colX = left + groupColWidth * idx;
              const colCenterX = colX + groupColWidth / 2;
              const valueFontSize = tightGroupLabel
                ? "8px"
                : compactGroupLabel
                  ? "9.5px"
                  : "10.5px";
              const isSingleDay = group.startDate === group.endDate;
              const useWeekShortCode =
                fluxGroupingMode === "weekly" && groupColWidth < 30;

              return (
                <g key={`${group.startDate}-${group.groupIndex}`} textAnchor="middle">
                  {idx > 0 && (
                    <line
                      x1={colX}
                      x2={colX}
                      y1="0"
                      y2="70"
                      stroke={colors.grid}
                      strokeWidth="0.5"
                      opacity="0.65"
                    />
                  )}
                  {useWeekShortCode ? (
                    <text data-row="date" x={colCenterX} y="16" fontSize="8px">
                      S{group.groupIndex}
                    </text>
                  ) : isSingleDay ? (
                    <text
                      data-row="date"
                      x={colCenterX}
                      y="16"
                      fontSize={tightGroupLabel ? "7.8px" : compactGroupLabel ? "9px" : "10.5px"}
                    >
                      {shortDate(group.startDate)}
                    </text>
                  ) : compactGroupLabel ? (
                    <>
                      <text
                        data-row="date"
                        x={colCenterX}
                        y="11"
                        fontSize={tightGroupLabel ? "7.8px" : "8.8px"}
                      >
                        {shortDate(group.startDate)}
                      </text>
                      <text
                        x={colCenterX}
                        y="21"
                        fontSize={tightGroupLabel ? "7.2px" : "8px"}
                        opacity="0.85"
                      >
                        {shortDate(group.endDate)}
                      </text>
                    </>
                  ) : (
                    <text
                      data-row="date"
                      x={colCenterX}
                      y="16"
                      fontSize={groupColWidth < 78 ? "9.5px" : "10.5px"}
                    >
                      {`${shortDate(group.startDate)}–${shortDate(group.endDate)}`}
                    </text>
                  )}
                  <text
                    data-row="et0"
                    x={colCenterX}
                    y="40"
                    fontSize={valueFontSize}
                  >
                    {number(group.et0)}
                  </text>
                  <text
                    data-row="water"
                    x={colCenterX}
                    y="62"
                    fontSize={valueFontSize}
                  >
                    {number(group.water)}
                  </text>
                </g>
              );
            })}

            <g
              textAnchor="middle"
              data-testid="flux-totals"
              fontWeight="700"
            >
              <text
                data-row="total-label"
                x={headerGroupsEnd + (width - headerGroupsEnd) / 2}
                y="16"
                fill={colors.text}
              >
                Total
              </text>
              <text
                data-row="total-et0"
                x={headerGroupsEnd + (width - headerGroupsEnd) / 2}
                y="40"
                fill={colors.et0}
              >
                {number(totalEt0)}
              </text>
              <text
                data-row="total-water"
                x={headerGroupsEnd + (width - headerGroupsEnd) / 2}
                y="62"
                fill={colors.water}
              >
                {number(totalWater)}
              </text>
            </g>
          </g>
        )}

        <text
          data-axis-label="moisture"
          x={left}
          y={showFlux ? (width < 380 ? 84 : 90) : 14}
          fill={colors.muted}
        >
          {width < 430 ? "Umidade (%)" : "Umidade (% v/v)"}
        </text>
        {showFlux && (
          <text
            data-axis-label="flux"
            x={width - right}
            y={width < 380 ? 102 : 90}
            fill={colors.muted}
            textAnchor="end"
          >
            mm/dia ↓
          </text>
        )}

        <g clipPath={`url(#${clip})`}>
          {ranges.map((range) => {
            const x0 = Math.max(
              left,
              x(dayStart(range.startsOn, report.timeZone)),
            );
            const x1 = Math.min(
              width - right,
              x(dayStart(addDays(range.endsOn, 1), report.timeZone)),
            );
            return (
              <g key={range.startsOn}>
                {[
                  [lo, range.low, colors.below],
                  [range.low, range.high, colors.target],
                  [range.high, hi, colors.above],
                ].map(([a, b, fill], i) => (
                  <rect
                    key={i}
                    x={x0}
                    y={y(Number(b))}
                    width={Math.max(0, x1 - x0)}
                    height={Math.max(0, y(Number(a)) - y(Number(b)))}
                    fill={String(fill)}
                  />
                ))}
              </g>
            );
          })}
        </g>

        {Array.from({ length: 5 }, (_, i) => {
          const v = lo + ((hi - lo) * i) / 4;
          return (
            <g key={i}>
              <line
                x1={left}
                x2={width - right}
                y1={y(v)}
                y2={y(v)}
                stroke={colors.grid}
                strokeWidth=".6"
              />
              <text
                x={left - 8}
                y={y(v) + 4}
                textAnchor="end"
                fill={colors.muted}
              >
                {number(v)}
              </text>
            </g>
          );
        })}

        {showFlux &&
          Array.from({ length: 5 }, (_, i) => (
            <text
              key={i}
              x={width - right + 7}
              y={mmY((mmMax * i) / 4) + 4}
              fill={colors.muted}
            >
              {number((mmMax * i) / 4, 0)}
            </text>
          ))}

        <g clipPath={`url(#${clip})`}>
          {showFlux &&
            groupedRows.slice(1).map((group) => {
              const gx = x(dayStart(group.startDate, report.timeZone));
              return (
                <line
                  key={`group-sep-${group.groupIndex}`}
                  x1={gx}
                  x2={gx}
                  y1={top}
                  y2={bottom}
                  stroke={colors.grid}
                  strokeWidth="0.7"
                  strokeDasharray="3 3"
                  opacity={fluxGroupingMode === "weekly" ? "0.75" : "0.5"}
                />
              );
            })}

          {showFlux &&
            rows
              .filter((r) => r.water !== null && r.water > 0)
              .map((row) => (
                <rect
                  key={row.date}
                  data-testid="rain-bar"
                  data-value={row.water!}
                  x={dayCenter(row.date) - 2}
                  y={top}
                  width="4"
                  height={Math.max(0, mmY(row.water!) - top)}
                  fill={colors.water}
                  opacity={row.complete ? 0.9 : 0.55}
                />
              ))}

          {series.map(
            ({ layer, samples }, idx) =>
              !hidden.has(layer.depthCm) && (
                <path
                  key={layer.depthCm}
                  data-depth={layer.depthCm}
                  d={readingPath(
                    samples,
                    layer.expectedIntervalMinutes,
                    x,
                    y,
                  )}
                  fill="none"
                  stroke={colors.series[idx % colors.series.length]}
                  strokeWidth="1.65"
                />
              ),
          )}

          {showFlux && et0Path && (
            <path
              data-testid="et0-line"
              d={et0Path}
              stroke={colors.et0}
              strokeWidth="1.6"
              strokeDasharray="6 4"
              fill="none"
            />
          )}

          {showFlux &&
            rows
              .filter((r) => r.et0 !== null)
              .map((row) => (
                <circle
                  key={row.date}
                  cx={dayCenter(row.date)}
                  cy={mmY(row.et0!)}
                  r="1.8"
                  fill={colors.et0}
                />
              ))}

          {interactive && activeTime !== null && (
            <line
              x1={x(activeTime)}
              x2={x(activeTime)}
              y1={top}
              y2={bottom}
              stroke={colors.muted}
              strokeWidth=".8"
            />
          )}
        </g>

        {ticks.map((i) => (
          <text
            key={i}
            x={dayCenter(days[i]!)}
            y={showFlux ? height - 8 : height - 14}
            fontSize={showFlux ? "10px" : undefined}
            textAnchor={
              i === 0 ? "start" : i === days.length - 1 ? "end" : "middle"
            }
            fill={colors.muted}
          >
            {shortDate(days[i]!)}
          </text>
        ))}

        {interactive && (
          <rect
            x={left}
            y={top}
            width={plotWidth}
            height={plotHeight}
            fill="transparent"
            onPointerMove={inspect}
            onPointerDown={inspect}
          />
        )}

        {!validValues.length && (
          <text
            x={left + plotWidth / 2}
            y={top + plotHeight / 2}
            textAnchor="middle"
            fill={colors.text}
          >
            Sem leituras válidas de umidade neste período
          </text>
        )}
      </svg>
      </Box>

      <Flex
        gap="3"
        rowGap="1"
        wrap="wrap"
        align="center"
        mt="2"
        mb="2"
        aria-label="Legenda do gráfico"
      >
        {layers.map((layer, idx) => (
          <Button
            key={layer.depthCm}
            size="xs"
            variant="unstyled"
            display="inline-flex"
            alignItems="center"
            gap="1.5"
            minH={interactive ? "26px" : "auto"}
            color={colors.muted}
            fontSize="11px"
            fontWeight="400"
            aria-pressed={!hidden.has(layer.depthCm)}
            isDisabled={!interactive}
            opacity={hidden.has(layer.depthCm) ? 0.45 : 1}
            _disabled={{ opacity: 1, cursor: "default" }}
            onClick={() =>
              setHidden((prev) => {
                const next = new Set(prev);
                if (next.has(layer.depthCm)) next.delete(layer.depthCm);
                else next.add(layer.depthCm);
                return next;
              })
            }
          >
            <Box
              as="span"
              display="inline-block"
              w="14px"
              h="2.5px"
              borderRadius="full"
              bg={colors.series[idx % colors.series.length]}
            />
            {layer.depthCm} cm
          </Button>
        ))}
        {showFlux && (
          <>
            <Text fontSize="11px" color={colors.muted}>
              ET0 · linha tracejada
            </Text>
            <Text fontSize="11px" color={colors.muted}>
              Pluviometria · barras azuis ↓
            </Text>
          </>
        )}
      </Flex>

      {interactive && days.length > 0 && (
        <>
          <Box
            as="label"
            display="block"
            fontSize="12px"
            color={colors.muted}
            mb="2"
          >
            Consultar dia:{" "}
            {activeDate
              ? fullDate(activeDate)
              : "mova o cursor sobre o gráfico ou use o controle"}
            <input
              aria-label="Consultar dia no gráfico"
              type="range"
              min="0"
              max={Math.max(0, days.length - 1)}
              value={activeDate ? Math.max(0, days.indexOf(activeDate)) : 0}
              onChange={(event) => {
                const day = days[Number(event.target.value)];
                if (day) {
                  setInspectAt(
                    (dayStart(day, report.timeZone) +
                      dayStart(addDays(day, 1), report.timeZone)) /
                      2,
                  );
                }
              }}
              style={{ width: "100%", accentColor: colors.water }}
            />
          </Box>

          {activeTime !== null && (
            <Text
              fontSize="12px"
              color={colors.muted}
              minH="20px"
              data-testid="chart-inspection"
            >
              {activeReadings
                .map(
                  ({ layer, reading }) =>
                    `${layer.depthCm} cm: ${
                      reading?.status === "valid"
                        ? `${number(reading.value)}% (${localClock(reading.measuredAt, report.timeZone)})`
                        : "sem dados"
                    }`,
                )
                .join(" · ")}
              {showFlux &&
                ` · ET0: ${number(activeRow?.et0)} mm · Pluv.: ${number(activeRow?.water)} mm`}
            </Text>
          )}

          {showFlux && (
            <Box as="details" mt="3">
              <Box
                as="summary"
                color={colors.muted}
                fontSize="12px"
                py="1.5"
                cursor="pointer"
              >
                {fluxGroupingMode === "daily"
                  ? "Ver valores diários por profundidade"
                  : fluxGroupingMode === "every2days"
                    ? "Ver valores agrupados a cada 2 dias por profundidade"
                    : "Ver valores semanais por profundidade"}
              </Box>
              <DataTable
                light={light}
                caption={
                  fluxGroupingMode === "daily"
                    ? "Valores diários de ET0, pluviometria e média de umidade por camada."
                    : fluxGroupingMode === "every2days"
                      ? "Agrupamento a cada 2 dias de ET0, pluviometria e média de umidade por camada."
                      : "Agrupamento semanal de ET0, pluviometria e média de umidade por camada."
                }
                headers={[
                  headerPeriodLabel,
                  ...(fluxGroupingMode === "weekly" ? ["Período"] : []),
                  "ET0 (mm)",
                  "Pluv. (mm)",
                  ...report.layers.map((l) => `${l.depthCm} cm (%)`),
                ]}
                rows={[
                  ...groupedRows.map((group) => [
                    group.label,
                    ...(fluxGroupingMode === "weekly"
                      ? [
                          group.startDate === group.endDate
                            ? shortDate(group.startDate)
                            : `${shortDate(group.startDate)} a ${shortDate(group.endDate)}`,
                        ]
                      : []),
                    number(group.et0),
                    number(group.water),
                    ...group.moisture.map((value) => number(value)),
                  ]),
                  [
                    <Text key="total-lbl" as="strong" fontWeight="700">
                      Total
                    </Text>,
                    ...(fluxGroupingMode === "weekly"
                      ? [`${shortDate(period.start)} a ${shortDate(period.end)}`]
                      : []),
                    <Text key="total-et0" as="strong" fontWeight="700">
                      {number(totalEt0)}
                    </Text>,
                    <Text key="total-water" as="strong" fontWeight="700">
                      {number(totalWater)}
                    </Text>,
                    ...report.layers.map((_, idx) => (
                      <Text key={`total-layer-${idx}`} as="span">
                        —
                      </Text>
                    )),
                  ],
                ]}
              />
            </Box>
          )}
        </>
      )}
    </Box>
  );
}
