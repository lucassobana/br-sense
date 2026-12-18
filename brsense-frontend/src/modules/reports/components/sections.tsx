import {
  Badge,
  Box,
  Flex,
  Grid,
  Heading,
  HStack,
  Image,
  Spinner,
  Text,
} from "@chakra-ui/react";
import { BINS as NDVI_BINS } from "../../ndvi/shared/ndvi";
import { rootActivityLevelLabel } from "../copilotRootActivity";
import {
  fullDate,
  layerMetrics,
  localClock,
  number,
  selectThreshold,
  shortDate,
  summarize,
} from "../domain";
import { reportBrand } from "../theme";
import type { SeasonReportData } from "../types";
import { MonthlyWaterChart } from "./MonthlyWaterChart";
import { SoilClimateChart } from "./SoilClimateChart";
import { DataTable, Note, Panel } from "./ui";

type Shared = { report: SeasonReportData; light?: boolean };

function formatDepthSpan(report: SeasonReportData): string {
  if (!report.layers.length) return "Sem camadas";
  const minD = Math.min(...report.layers.map((l) => l.depthCm));
  const maxD = Math.max(...report.layers.map((l) => l.depthCm));
  return minD === maxD ? `${minD} cm` : `${minD} a ${maxD} cm`;
}

export function ReportIdentification({ report }: Shared) {
  const dapInfo =
    report.currentDap !== null ? `${report.crop} (${report.currentDap} DAP)` : report.crop;
  const periodText = `${fullDate(report.period.start)} a ${fullDate(report.period.end)}`;
  const depthSpan = formatDepthSpan(report);

  return (
    <>
      {/* Layout em grade compacta para telas mobile (evita corte horizontal das colunas) */}
      <Box
        display={{ base: "block", md: "none" }}
        mb="3"
        sx={{ "@media print": { display: "none !important" } }}
      >
        <Text fontSize="10.5px" color="#52677D" mb="1.5">
          Identificação do relatório
        </Text>
        <Grid
          templateColumns="repeat(2, minmax(0, 1fr))"
          gap="2"
          bg="#F8FAFC"
          border="1px solid #DCE5ED"
          borderRadius="md"
          p="2.5"
        >
          <Box minW="0">
            <Text fontSize="9.5px" fontWeight="600" color="#52677D">
              Fazenda
            </Text>
            <Text fontSize="11px" color="#1A2E45" wordBreak="break-word">
              {report.farm.name}
            </Text>
          </Box>
          <Box minW="0">
            <Text fontSize="9.5px" fontWeight="600" color="#52677D">
              Sonda
            </Text>
            <Text fontSize="11px" color="#1A2E45" wordBreak="break-word">
              {report.point.name}
            </Text>
          </Box>
          <Box minW="0">
            <Text fontSize="9.5px" fontWeight="600" color="#52677D">
              Cultura / DAP
            </Text>
            <Text fontSize="11px" color="#1A2E45" wordBreak="break-word">
              {dapInfo}
            </Text>
          </Box>
          <Box minW="0">
            <Text fontSize="9.5px" fontWeight="600" color="#52677D">
              Profundidades
            </Text>
            <Text fontSize="11px" color="#1A2E45">
              {depthSpan}
            </Text>
          </Box>
          <Box gridColumn="1 / -1" minW="0" pt="1" borderTop="1px solid #DCE5ED">
            <Text fontSize="9.5px" fontWeight="600" color="#52677D">
              Período
            </Text>
            <Text fontSize="11px" color="#1A2E45">
              {periodText}
            </Text>
          </Box>
        </Grid>
      </Box>

      {/* Tabela completa no desktop e na impressão A4 */}
      <Box
        display={{ base: "none", md: "block" }}
        sx={{ "@media print": { display: "block !important" } }}
      >
        <DataTable
          light
          caption="Identificação do relatório"
          headers={["Fazenda", "Sonda", "Cultura / DAP", "Período", "Profundidades"]}
          rows={[
            [
              report.farm.name,
              report.point.name,
              dapInfo,
              periodText,
              depthSpan,
            ],
          ]}
        />
      </Box>
    </>
  );
}

/**
 * Página 1 (Visão Geral)
 * - Removidos os 2 boxes referentes a uma faixa/profundidade específica ("Na faixa a X cm" e "Cobertura a X cm").
 * - Gráfico com TODAS as profundidades.
 * - Condição hídrica de TODAS as profundidades e SEM a coluna "Sem dados".
 */
export function StatsGrid({ report, light = false }: Shared) {
  const summary = summarize(report);
  const stats = [
    [
      "Água no pluviômetro",
      number(summary.capturedMm),
      `mm · ${summary.pluvEt0Pct !== null ? `${number(summary.pluvEt0Pct)}% da ET0` : "acumulado no período"}`,
    ],
    [
      "Eventos registrados",
      number(summary.events.length, 0),
      "registros do pluviômetro",
    ],
    [
      "ET0 acumulada",
      number(summary.et0Mm),
      `mm · ${summary.et0Complete ? "histórico diário" : "histórico parcial"}`,
    ],
    [
      "Camadas monitoradas",
      number(report.layers.length, 0),
      formatDepthSpan(report),
    ],
  ];

  return (
    <Grid
      templateColumns={{ base: "repeat(2, minmax(0, 1fr))", md: "repeat(4, minmax(0, 1fr))" }}
      gap={{ base: "2.5", md: "3" }}
      mb="4"
      data-testid="summary-metrics"
      sx={{
        "@media print": {
          gridTemplateColumns: "repeat(4, minmax(0, 1fr)) !important",
        },
      }}
    >
      {stats.map(([label, value, unit]) => (
        <Box
          key={label}
          minW="0"
          bg={light ? "#F0F4F8" : reportBrand.panel}
          border={light ? "1px solid #DCE5ED" : `1px solid ${reportBrand.line}`}
          p={light ? { base: "2.5", md: "3" } : "4"}
          borderRadius={light ? "md" : "lg"}
        >
          <Text
            fontSize={light ? "10px" : "12px"}
            color={light ? "#52677D" : reportBrand.muted}
            lineHeight="1.3"
          >
            {label}
          </Text>
          <Text
            fontSize={light ? { base: "18px", md: "20px" } : "26px"}
            lineHeight="1.35"
            fontWeight="600"
            color={light ? "#1A2E45" : reportBrand.text}
            whiteSpace="nowrap"
            sx={{ fontVariantNumeric: "tabular-nums" }}
          >
            {value}
          </Text>
          <Text
            fontSize={light ? "10px" : "11px"}
            color={light ? "#52677D" : reportBrand.muted}
            lineHeight="1.3"
          >
            {unit}
          </Text>
        </Box>
      ))}
    </Grid>
  );
}

export function Distribution({ report, light = false }: Shared) {
  return (
    <Panel title="Condição hídrica por profundidade" light={light}>
      {/* Coluna "Sem dados" removida conforme especificação */}
      <DataTable
        light={light}
        headers={["Camada", "Abaixo da faixa", "Na faixa", "Acima da faixa"]}
        rows={report.layers.map((layer) => {
          const m = layerMetrics(layer);
          return [
            `${layer.depthCm} cm`,
            `${number(m.below)}%`,
            `${number(m.target)}%`,
            `${number(m.above)}%`,
          ];
        })}
      />
    </Panel>
  );
}

export function OverviewSection({ report, light = false }: Shared) {
  return (
    <>
      <StatsGrid report={report} light={light} />
      <Panel title="Evolução da umidade no solo (todas as profundidades)" light={light}>
        <SoilClimateChart
          report={report}
          period={report.period}
          showFlux={false}
          light={light}
          fixedWidth={light ? 700 : undefined}
          interactive={!light}
          height={light ? 205 : 270}
        />
      </Panel>
      <Distribution report={report} light={light} />
    </>
  );
}

/**
 * Original Página 2 (Solo) -> Nova Página 3
 * - Todas as profundidades no gráfico (sem trava de camada).
 * - Retirada a coluna "Cobertura" da tabela de faixas por camada.
 */
export function SoilSection({ report, light = false }: Shared) {
  return (
    <>
      <Panel title="Manejo por profundidade" light={light}>
        <SoilClimateChart
          report={report}
          period={report.period}
          showFlux={false}
          light={light}
          fixedWidth={light ? 700 : undefined}
          interactive={!light}
          height={light ? 175 : 270}
        />
      </Panel>

      <Panel title="Faixas por camada" light={light}>
        <DataTable
          light={light}
          caption="Faixa ideal configurada na sonda e percentual de tempo válido dentro da faixa."
          headers={["Camada", "Faixa configurada (% v/v)", "Na faixa"]}
          rows={report.layers.map((l) => {
            const t = selectThreshold(l, report.period.end);
            const m = layerMetrics(l);
            return [
              `${l.depthCm} cm`,
              t ? `${number(t.low)} a ${number(t.high)}` : "Não configurada",
              `${number(m.target)}%`,
            ];
          })}
        />
      </Panel>

      <Panel
        title="Temperatura do solo"
        note="Síntese térmica (°C) por profundidade a partir das leituras válidas."
        light={light}
      >
        <DataTable
          light={light}
          headers={["Camada", "Mínima", "Média", "Máxima"]}
          rows={report.layers.map((l) => [
            `${l.depthCm} cm`,
            number(l.temperatureSummary?.minC),
            number(l.temperatureSummary?.meanC),
            number(l.temperatureSummary?.maxC),
          ])}
        />
      </Panel>
    </>
  );
}

/**
 * Original Página 3 (Pluviometria e ET0) -> Nova Página 4
 * - Na coluna de cobertura, substituído por porcentagem de Pluviometria / ET0 (%).
 * - Em eventos, removidas as colunas de Origem e Evidência, com agrupamento semanal.
 */
export function WaterSection({ report, light = false }: Shared) {
  const summary = summarize(report);

  return (
    <>
      <Panel
        title="Água registrada pelo pluviômetro"
        note={`${number(summary.capturedMm)} mm no período · ${summary.events.length} eventos · Pluviometria/ET0: ${summary.pluvEt0Pct !== null ? `${number(summary.pluvEt0Pct)}%` : "—"}`}
        light={light}
      >
        <MonthlyWaterChart
          report={report}
          light={light}
          fixedWidth={light ? 700 : undefined}
        />
      </Panel>

      <Panel title="Acumulados mensais" light={light}>
        <DataTable
          light={light}
          caption="Totais por mês no período selecionado e razão percentual Pluviometria / ET0."
          headers={[
            "Mês",
            "Pluviômetro (mm)",
            "ET0 (mm)",
            "Pluviometria / ET0 (%)",
          ]}
          rows={summary.months.map((m) => [
            `${m.month.slice(5)}/${m.month.slice(0, 4)}`,
            number(m.captured),
            number(m.et0),
            m.pluvEt0Pct !== null ? `${number(m.pluvEt0Pct)}%` : "—",
          ])}
        />
      </Panel>

      <Panel title="Eventos registrados por semana" light={light}>
        <DataTable
          light={light}
          caption="Agrupamento semanal das medições do pluviômetro no período."
          headers={[
            "Semana",
            "Período",
            "Eventos",
            "Pluviômetro (mm)",
            "ET0 (mm)",
            "Pluviometria / ET0 (%)",
          ]}
          rows={summary.weeks.map((w) => [
            w.label,
            `${shortDate(w.startDate)} a ${shortDate(w.endDate)}`,
            number(w.events.length, 0),
            number(w.captured),
            number(w.et0),
            w.pluvEt0Pct !== null ? `${number(w.pluvEt0Pct)}%` : "—",
          ])}
        />
      </Panel>
    </>
  );
}

/**
 * Original Página 4 (Raízes) -> Nova Página 5
 * - Removido o campo/bloco "Interpretação do perfil".
 * - Análise da atividade radicular calculada de acordo com o motor do Copiloto (root_zone.py)
 *   e atrelada às fases fenológicas (V1-V3, V4-V6...) conforme DAP e cultura.
 */
export function RootSection({ report, light = false }: Shared) {
  const root = report.rootActivity;

  return (
    <Panel
      title="Atividade radicular estimada (Copiloto)"
      note={`Cultura: ${root.cropLabel}${root.currentDap !== null ? ` · ${root.currentDap} DAP no fim do período` : ""} · Escala de 0 a 100 conforme o algoritmo do Copiloto BR Sense.`}
      light={light}
    >
      {root.rows.length === 0 || root.phases.length === 0 ? (
        <Note light={light}>
          Não há leituras de umidade suficientes nas janelas diurnas do Copiloto neste período.
        </Note>
      ) : (
        <>
          <DataTable
            light={light}
            caption="Matriz de atividade radicular por profundidade e fase fenológica (DAP / Cultura)"
            headers={[
              "Camada",
              ...root.phases.map((p) => (
                <Box key={`${p.code}-${p.dapRangeLabel}`} textAlign="center">
                  <Text fontWeight="600" lineHeight="1.2">
                    {p.label}
                  </Text>
                  <Text
                    fontSize="9.5px"
                    fontWeight="400"
                    color={light ? "#52677D" : reportBrand.muted}
                  >
                    {p.dapRangeLabel}
                  </Text>
                </Box>
              )),
            ]}
            rows={root.rows.map((row) => [
              `${row.depthCm} cm`,
              ...row.values.map((value, i) => {
                const level = row.levels[i] ?? "nao_identificada";
                const intensityBg =
                  value === null
                    ? "transparent"
                    : level === "alta"
                      ? light
                        ? "rgba(23, 120, 189, 0.34)"
                        : "rgba(0, 173, 224, 0.38)"
                      : level === "moderada"
                        ? light
                          ? "rgba(49, 130, 206, 0.22)"
                          : "rgba(0, 173, 224, 0.24)"
                        : level === "baixa"
                          ? light
                            ? "rgba(49, 130, 206, 0.11)"
                            : "rgba(0, 173, 224, 0.12)"
                          : "transparent";

                return (
                  <Box
                    key={i}
                    py="1"
                    px="1.5"
                    textAlign="center"
                    bg={intensityBg}
                    borderRadius="sm"
                    title={
                      value === null
                        ? "Menos de 2 dias válidos na fase"
                        : `${value} (${rootActivityLevelLabel(level)})`
                    }
                  >
                    <Text fontWeight={value !== null && value >= 40 ? "600" : "400"}>
                      {number(value, 0)}
                    </Text>
                  </Box>
                );
              }),
            ])}
          />

          <Flex gap="4" wrap="wrap" mb="3" fontSize="11px" color={light ? "#52677D" : reportBrand.muted}>
            <HStack spacing="1.5">
              <Box w="10px" h="10px" borderRadius="xs" bg="rgba(23, 120, 189, 0.34)" />
              <Text>Alta (≥ 70)</Text>
            </HStack>
            <HStack spacing="1.5">
              <Box w="10px" h="10px" borderRadius="xs" bg="rgba(49, 130, 206, 0.22)" />
              <Text>Moderada (40–69)</Text>
            </HStack>
            <HStack spacing="1.5">
              <Box w="10px" h="10px" borderRadius="xs" bg="rgba(49, 130, 206, 0.11)" />
              <Text>Baixa (15–39)</Text>
            </HStack>
            <HStack spacing="1.5">
              <Box w="10px" h="10px" borderRadius="xs" border="1px solid #CBD5E0" />
              <Text>Não identificada (&lt; 15 ou &lt; 2 dias)</Text>
            </HStack>
          </Flex>
        </>
      )}
    </Panel>
  );
}

/**
 * Substitui Original Página 6 (Conclusões removida) -> Nova Página 6 (Imagens NDVI)
 * - Traz SOMENTE as imagens NDVI com visualização acima de 90% (validPct > 90).
 */
export function NdviSection({ report, light = false }: Shared) {
  const ndvi = report.ndvi;
  const filteredImages = ndvi.images.filter((img) => img.validPct > 90);

  return (
    <Panel
      title="Imagens NDVI"
      note={ndvi.areaName ? `Área vinculada: ${ndvi.areaName}` : undefined}
      light={light}
    >
      {/* Escala cromática NDVI */}
      <Flex gap="3" wrap="wrap" mb="3" fontSize="10.5px" color={light ? "#52677D" : reportBrand.muted}>
        {NDVI_BINS.map((bin) => (
          <HStack key={bin.id} spacing="1.5">
            <Box w="10px" h="10px" borderRadius="xs" bg={bin.color} />
            <Text>
              {bin.label} ({bin.rangeLabel})
            </Text>
          </HStack>
        ))}
      </Flex>

      {ndvi.status === "loading" && (
        <Flex align="center" gap="3" py="6">
          <Spinner size="sm" color="#3182CE" />
          <Text fontSize="12px" color={light ? "#52677D" : reportBrand.muted}>
            Consultando e filtrando imagens acima de 90% de visualização...
          </Text>
        </Flex>
      )}

      {ndvi.status === "error" && (
        <Note light={light}>
          {ndvi.errorMessage ||
            "Não foi possível consultar as imagens NDVI para esta sonda neste momento."}
        </Note>
      )}

      {ndvi.status === "ready" && !ndvi.hasArea && (
        <Note light={light}>
          Nenhuma área NDVI (polígono/pivô) está vinculada a esta sonda. Cadastre o contorno na aba
          Imagens NDVI para incluí-las neste relatório.
        </Note>
      )}

      {ndvi.status === "ready" && ndvi.hasArea && filteredImages.length === 0 && (
        <Note light={light}>
          Nenhuma imagem com visualização acima de 90% foi encontrada para o período
          selecionado ({ndvi.totalScenesChecked} passagem(ns) verificada(s)).
        </Note>
      )}

      {filteredImages.length > 0 && (
        <Grid
          templateColumns={{ base: "1fr", sm: "repeat(2, minmax(0, 1fr))" }}
          gap="3"
          sx={{
            "@media print": {
              gridTemplateColumns: "repeat(2, minmax(0, 1fr)) !important",
            },
          }}
        >
          {filteredImages.map((img) => {
            const totalBins = img.histogram.reduce((sum, b) => sum + b.count, 0);
            return (
              <Box
                key={`${img.areaId}-${img.sceneId}`}
                border="1px solid"
                borderColor={light ? "#DCE5ED" : reportBrand.line}
                borderRadius="md"
                overflow="hidden"
                bg={light ? "#F8FAFC" : reportBrand.header}
                sx={{ breakInside: "avoid" }}
              >
                <Flex
                  justify="space-between"
                  align="center"
                  px="2.5"
                  py="1.5"
                  borderBottom="1px solid"
                  borderColor={light ? "#DCE5ED" : reportBrand.line}
                >
                  <Box>
                    <Text fontSize="11px" fontWeight="600" color={light ? "#1A2E45" : reportBrand.text}>
                      {fullDate(img.acquiredAt.slice(0, 10))}
                    </Text>
                    <Text fontSize="9.5px" color={light ? "#52677D" : reportBrand.muted}>
                      {img.satellite} · {img.areaName}
                    </Text>
                  </Box>
                  <Badge
                    colorScheme="green"
                    variant={light ? "subtle" : "solid"}
                    fontSize="10px"
                    px="1.5"
                    py="0.5"
                  >
                    {number(img.validPct)}% visível
                  </Badge>
                </Flex>

                <Flex
                  align="center"
                  justify="center"
                  bg={light ? "#0E1726" : "#070D19"}
                  p="2"
                  h={light ? "136px" : "180px"}
                >
                  <Image
                    src={img.pngUrl}
                    alt={`NDVI ${img.areaName} em ${fullDate(img.acquiredAt.slice(0, 10))}`}
                    maxH="100%"
                    maxW="100%"
                    objectFit="contain"
                  />
                </Flex>

                <Box px="2.5" py="2">
                  <Flex
                    justify="space-between"
                    fontSize="10.5px"
                    color={light ? "#24384F" : reportBrand.text}
                    mb="1.5"
                    sx={{ fontVariantNumeric: "tabular-nums" }}
                  >
                    <Text>
                      Médio: <strong>{number(img.mean, 2)}</strong>
                    </Text>
                    <Text>
                      Mín: {number(img.min, 2)} · Máx: {number(img.max, 2)}
                    </Text>
                  </Flex>
                  {totalBins > 0 && (
                    <Flex h="6px" borderRadius="full" overflow="hidden" bg="#CBD5E0">
                      {img.histogram.map((bin) => (
                        <Box
                          key={bin.id}
                          w={`${(bin.count / totalBins) * 100}%`}
                          bg={bin.color}
                        />
                      ))}
                    </Flex>
                  )}
                </Box>
              </Box>
            );
          })}
        </Grid>
      )}
    </Panel>
  );
}

/**
 * Original Página 5 (Respostas do pluviômetro / água) -> Nova Página 7 (última página)
 * - Traz TODAS as respostas do pluviômetro (sem truncar em 3!).
 * - Agrupa as respostas por semana.
 * - Sem colunas "Origem" e "Evidência".
 * - Coluna de cobertura substituída por "Pluviometria / ET0 (%)".
 */
export function EventsSection({ report, light = false }: Shared) {
  const summary = summarize(report);
  const weeksWithEvents = summary.weeks.filter(
    (w) => w.analyses.length > 0 || w.events.length > 0,
  );

  return (
    <>
      <Panel
        title="Resumo semanal do pluviômetro"
        note={`Total de ${summary.events.length} evento(s) no período · ${number(summary.capturedMm)} mm captados · Pluviometria/ET0: ${summary.pluvEt0Pct !== null ? `${number(summary.pluvEt0Pct)}%` : "—"}.`}
        light={light}
      >
        <DataTable
          light={light}
          headers={[
            "Semana",
            "Período",
            "Eventos",
            "Pluviômetro (mm)",
            "ET0 (mm)",
            "Pluviometria / ET0 (%)",
          ]}
          rows={summary.weeks.map((w) => [
            w.label,
            `${shortDate(w.startDate)} a ${shortDate(w.endDate)}`,
            number(w.events.length, 0),
            number(w.captured),
            number(w.et0),
            w.pluvEt0Pct !== null ? `${number(w.pluvEt0Pct)}%` : "—",
          ])}
        />
      </Panel>

      <Panel
        title="Todas as respostas do perfil aos eventos do pluviômetro"
        note="Agrupadas por semana, contemplando todas as profundidades monitoradas."
        light={light}
      >
        {weeksWithEvents.length === 0 && (
          <Note light={light}>
            Nenhum evento de pluviômetro foi registrado para este período.
          </Note>
        )}

        {weeksWithEvents.map((week) => (
          <Box
            key={week.weekIndex}
            mb="4"
            p={light ? "2.5" : "3"}
            border="1px solid"
            borderColor={light ? "#DCE5ED" : reportBrand.line}
            borderRadius="md"
          >
            <Flex
              justify="space-between"
              align="center"
              wrap="wrap"
              gap="2"
              mb="2.5"
              pb="1.5"
              borderBottom="1px solid"
              borderColor={light ? "#DCE5ED" : reportBrand.line}
            >
              <Heading
                as="h3"
                fontWeight="600"
                fontSize={light ? "12.5px" : "14px"}
                color={light ? "#1A2E45" : reportBrand.text}
              >
                {week.label} ({shortDate(week.startDate)} a {shortDate(week.endDate)})
              </Heading>
              <Text
                fontSize={light ? "10.5px" : "12px"}
                color={light ? "#52677D" : reportBrand.muted}
                sx={{ fontVariantNumeric: "tabular-nums" }}
              >
                {week.events.length} evento(s) · {number(week.captured)} mm · Pluv./ET0:{" "}
                {week.pluvEt0Pct !== null ? `${number(week.pluvEt0Pct)}%` : "—"}
              </Text>
            </Flex>

            {week.analyses.map((analysis) => (
              <Box key={analysis.eventId} mb="3" sx={{ breakInside: "avoid" }}>
                <Text
                  fontWeight="600"
                  fontSize={light ? "11.5px" : "13px"}
                  color={light ? "#24384F" : reportBrand.text}
                  mb="1"
                >
                  {localClock(analysis.startedAt, report.timeZone)} ·{" "}
                  {number(analysis.capturedMm)} mm
                </Text>
                <DataTable
                  light={light}
                  headers={[
                    "Camada",
                    "Antes (% v/v)",
                    "Depois (% v/v)",
                    "Variação (p.p.)",
                  ]}
                  rows={analysis.layers.map((l) => [
                    `${l.depthCm} cm`,
                    number(l.before),
                    number(l.after),
                    l.variationPp !== null
                      ? `${l.variationPp > 0 ? "+" : ""}${number(l.variationPp)}`
                      : "—",
                  ])}
                />
              </Box>
            ))}
          </Box>
        ))}
      </Panel>
    </>
  );
}
