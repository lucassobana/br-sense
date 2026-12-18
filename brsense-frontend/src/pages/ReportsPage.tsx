import {
  Alert,
  AlertDescription,
  AlertIcon,
  Box,
  Button,
  Flex,
  FormControl,
  FormLabel,
  Grid,
  HStack,
  Select,
  Spinner,
  Text,
  VStack,
} from "@chakra-ui/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import brsenseLogo from "../assets/BRSense_logo.png";
import {
  getDeviceHistory,
  getFarms,
  getNdviAreas,
  getProbes,
  type ReadingHistory,
} from "../services/api";
import { fetchWeatherHistory } from "../services/weatherService";
import type { Farm, Probe } from "../types";
import {
  createHttpNdviApi,
  demoApi,
  type NdviArea,
} from "../modules/ndvi";
import { createWeatherLoader } from "../modules/soil/weather-client";
import {
  addDays,
  buildSeasonReportFromProbe,
  dayStart,
  daysBetweenIsoDates,
  fullDate,
  localDay,
  ReportPeriodFilter,
  SeasonReportPreview,
  type LocalPeriod,
  type NdviReportImage,
  type NdviReportState,
  type ReportTimeRange,
  type WeatherDailyEntry,
} from "../modules/reports";
import { reportBrand } from "../modules/reports/theme";

const TIME_ZONE = "America/Sao_Paulo";

function todayInSaoPaulo(): string {
  return localDay(new Date().toISOString(), TIME_ZONE);
}

function periodDaysCount(range: Exclude<ReportTimeRange, "Personalizado">): number {
  switch (range) {
    case "7d":
      return 7;
    case "15d":
      return 15;
    case "30d":
      return 30;
    case "60d":
      return 60;
    case "90d":
      return 90;
    case "120d":
      return 120;
  }
}

function computeLocalPeriod(
  range: ReportTimeRange,
  customStart: string,
  customEnd: string,
): LocalPeriod {
  const today = todayInSaoPaulo();
  if (range === "Personalizado" && customStart && customEnd && customStart <= customEnd) {
    return { start: customStart, end: customEnd };
  }
  const days = periodDaysCount(range === "Personalizado" ? "30d" : range);
  return {
    start: addDays(today, -days),
    end: today,
  };
}

function resolveProbeCoords(
  probe: Probe,
  history: ReadingHistory[],
): { lat: number; lng: number } | null {
  if (
    typeof probe.latitude === "number" &&
    typeof probe.longitude === "number" &&
    Number.isFinite(probe.latitude) &&
    Number.isFinite(probe.longitude) &&
    (probe.latitude !== 0 || probe.longitude !== 0)
  ) {
    return { lat: probe.latitude, lng: probe.longitude };
  }
  for (let i = history.length - 1; i >= 0; i--) {
    const r = history[i];
    if (
      r &&
      typeof r.latitude === "number" &&
      typeof r.longitude === "number" &&
      Number.isFinite(r.latitude) &&
      Number.isFinite(r.longitude) &&
      (r.latitude !== 0 || r.longitude !== 0)
    ) {
      return { lat: r.latitude, lng: r.longitude };
    }
  }
  return null;
}

const weatherLoader = createWeatherLoader();

export function ReportsPage() {
  const [searchParams] = useSearchParams();
  const queryProbeId = searchParams.get("probeId");
  const queryEsn = searchParams.get("esn");

  const [farms, setFarms] = useState<Farm[]>([]);
  const [probes, setProbes] = useState<Probe[]>([]);
  const [ndviAreas, setNdviAreas] = useState<NdviArea[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [selectedFarmId, setSelectedFarmId] = useState<string>("all");
  const [selectedProbeId, setSelectedProbeId] = useState<string>("");

  const [selectedPeriod, setSelectedPeriod] = useState<ReportTimeRange>("30d");
  const [customStart, setCustomStart] = useState<string>("");
  const [customEnd, setCustomEnd] = useState<string>("");

  const [history, setHistory] = useState<ReadingHistory[]>([]);
  const [weatherDaily, setWeatherDaily] = useState<WeatherDailyEntry[]>([]);
  const [loadingReport, setLoadingReport] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [fallbackPeriodHint, setFallbackPeriodHint] = useState<LocalPeriod | null>(null);

  const [ndviState, setNdviState] = useState<NdviReportState>({
    status: "idle",
    hasArea: false,
    totalScenesChecked: 0,
    images: [],
  });

  const ndviApi = useMemo(
    () =>
      import.meta.env.VITE_NDVI_MODE === "demo"
        ? demoApi
        : createHttpNdviApi(import.meta.env.VITE_NDVI_API_BASE ?? "/api/ndvi"),
    [],
  );

  // 1. Carregar catálogo inicial (fazendas, sondas e áreas NDVI)
  useEffect(() => {
    let active = true;
    setLoadingCatalog(true);
    setCatalogError(null);

    Promise.all([
      getFarms().catch(() => [] as Farm[]),
      getProbes().catch(() => [] as Probe[]),
      getNdviAreas().catch(() => [] as NdviArea[]),
    ])
      .then(([farmsData, probesData, areasData]) => {
        if (!active) return;
        setFarms(farmsData);
        setProbes(probesData);
        setNdviAreas(areasData);

        if (probesData.length > 0) {
          const matched =
            probesData.find(
              (p) =>
                (queryProbeId && String(p.id) === queryProbeId) ||
                (queryEsn && p.esn === queryEsn),
            ) ?? probesData[0]!;
          setSelectedProbeId(String(matched.id));
          if (matched.farm_id) {
            setSelectedFarmId(String(matched.farm_id));
          }
        }
      })
      .catch(() => {
        if (active) {
          setCatalogError("Não foi possível carregar as fazendas e sondas.");
        }
      })
      .finally(() => {
        if (active) setLoadingCatalog(false);
      });

    return () => {
      active = false;
    };
  }, [queryProbeId, queryEsn]);

  const filteredProbes = useMemo(() => {
    if (selectedFarmId === "all") return probes;
    return probes.filter((p) => String(p.farm_id ?? "") === selectedFarmId);
  }, [probes, selectedFarmId]);

  const selectedProbe = useMemo(
    () =>
      filteredProbes.find((p) => String(p.id) === selectedProbeId) ??
      filteredProbes[0] ??
      null,
    [filteredProbes, selectedProbeId],
  );

  const selectedFarm = useMemo(
    () =>
      selectedProbe?.farm_id
        ? farms.find((f) => f.id === selectedProbe.farm_id)
        : undefined,
    [farms, selectedProbe],
  );

  const period = useMemo(
    () => computeLocalPeriod(selectedPeriod, customStart, customEnd),
    [selectedPeriod, customStart, customEnd],
  );

  const handleFarmChange = (farmId: string) => {
    setSelectedFarmId(farmId);
    const nextProbes =
      farmId === "all"
        ? probes
        : probes.filter((p) => String(p.farm_id ?? "") === farmId);
    if (nextProbes.length > 0 && !nextProbes.some((p) => String(p.id) === selectedProbeId)) {
      setSelectedProbeId(String(nextProbes[0]!.id));
    }
  };

  const handlePeriodChange = useCallback(
    (nextPeriod: ReportTimeRange, start?: string, end?: string) => {
      setSelectedPeriod(nextPeriod);
      if (nextPeriod === "Personalizado" && start && end) {
        setCustomStart(start);
        setCustomEnd(end);
      } else if (nextPeriod !== "Personalizado") {
        setCustomStart("");
        setCustomEnd("");
      }
    },
    [],
  );

  // 2. Carregar histórico de leituras da sonda + clima (ET0) para o período escolhido
  useEffect(() => {
    if (!selectedProbe) return;
    let active = true;
    const controller = new AbortController();

    setLoadingReport(true);
    setReportError(null);
    setFallbackPeriodHint(null);

    // Puxa 1 dia antes do início para baseline pré-evento do pluviômetro no dia 1
    const startMs = dayStart(addDays(period.start, -1), TIME_ZONE);
    const endMs = dayStart(addDays(period.end, 1), TIME_ZONE) - 1;

    const loadCoreData = async () => {
      try {
        const histData = await getDeviceHistory(selectedProbe.esn, {
          start_date: new Date(startMs).toISOString(),
          end_date: new Date(endMs).toISOString(),
        });

        if (!active) return;
        const safeHist = Array.isArray(histData) ? histData : [];
        setHistory(safeHist);

        // Verifica se o backend retornou fallback de uma sonda inativa (datas fora da janela)
        const inRangeCount = safeHist.filter((item) => {
          if (!item.timestamp) return false;
          const d = localDay(
            item.timestamp.includes("Z") || /[+-]\d{2}:\d{2}$/.test(item.timestamp)
              ? item.timestamp
              : `${item.timestamp}Z`,
            TIME_ZONE,
          );
          return d >= period.start && d <= period.end;
        }).length;

        if (inRangeCount === 0 && safeHist.length > 0) {
          const dates = safeHist
            .map((item) => {
              const raw = item.timestamp;
              if (!raw) return null;
              const iso =
                raw.includes("Z") || /[+-]\d{2}:\d{2}$/.test(raw) ? raw : `${raw}Z`;
              return localDay(iso, TIME_ZONE);
            })
            .filter((d): d is string => Boolean(d))
            .sort();
          if (dates.length > 0) {
            setFallbackPeriodHint({
              start: dates[0]!,
              end: dates[dates.length - 1]!,
            });
          }
        }

        // Buscar ET0 diária (Open-Meteo via /api/weather com fallback direto para archive)
        const coords = resolveProbeCoords(selectedProbe, safeHist);
        if (coords) {
          let loadedWeather: WeatherDailyEntry[] = [];
          try {
            const series = await weatherLoader(
              { latitude: coords.lat, longitude: coords.lng },
              period.start,
              TIME_ZONE,
              controller.signal,
            );
            loadedWeather = series.days
              .filter((d) => d.date >= period.start && d.date <= period.end)
              .map((d) => {
                const rawPrecip = d.precipitationMm ?? d.forecastRainMm;
                return {
                  date: d.date,
                  et0Mm:
                    typeof d.etoMm === "number" && Number.isFinite(d.etoMm)
                      ? Number(d.etoMm.toFixed(2))
                      : null,
                  precipitationMm:
                    typeof rawPrecip === "number" && Number.isFinite(rawPrecip)
                      ? Number(rawPrecip.toFixed(2))
                      : null,
                  tempMinC:
                    typeof d.tMinC === "number" && Number.isFinite(d.tMinC)
                      ? Number(d.tMinC.toFixed(1))
                      : null,
                  tempMaxC:
                    typeof d.tMaxC === "number" && Number.isFinite(d.tMaxC)
                      ? Number(d.tMaxC.toFixed(1))
                      : null,
                  source: "Open-Meteo",
                };
              });
          } catch {
            try {
              const fallback = await fetchWeatherHistory(
                coords.lat,
                coords.lng,
                period.start,
                period.end,
              );
              loadedWeather = fallback.map((d) => ({
                date: d.date,
                et0Mm:
                  typeof d.et0 === "number" && Number.isFinite(d.et0)
                    ? Number(d.et0.toFixed(2))
                    : null,
                precipitationMm:
                  typeof d.precipSum === "number" && Number.isFinite(d.precipSum)
                    ? Number(d.precipSum.toFixed(2))
                    : null,
                tempMinC:
                  typeof d.tempMin === "number" && Number.isFinite(d.tempMin)
                    ? Number(d.tempMin.toFixed(1))
                    : null,
                tempMaxC:
                  typeof d.tempMax === "number" && Number.isFinite(d.tempMax)
                    ? Number(d.tempMax.toFixed(1))
                    : null,
                source: "Open-Meteo Archive",
              }));
            } catch {
              loadedWeather = [];
            }
          }
          if (active) setWeatherDaily(loadedWeather);
        } else if (active) {
          setWeatherDaily([]);
        }
      } catch (err) {
        if (!active) return;
        console.error("Erro ao carregar dados do relatório:", err);
        setReportError(
          "Não foi possível carregar o histórico de leituras desta sonda.",
        );
      } finally {
        if (active) setLoadingReport(false);
      }
    };

    loadCoreData();

    return () => {
      active = false;
      controller.abort();
    };
  }, [selectedProbe, period.start, period.end]);

  // 3. Carregar imagens NDVI da sonda no período (SOMENTE > 90% de visualização)
  useEffect(() => {
    if (!selectedProbe) return;
    let active = true;
    const controller = new AbortController();

    const matchedArea = ndviAreas.find(
      (a) =>
        a.deviceId === selectedProbe.id ||
        (a.deviceEsn && a.deviceEsn === selectedProbe.esn),
    );

    if (!matchedArea) {
      setNdviState({
        status: "ready",
        hasArea: false,
        totalScenesChecked: 0,
        images: [],
      });
      return;
    }

    setNdviState({
      status: "loading",
      hasArea: true,
      areaName: matchedArea.name,
      totalScenesChecked: 0,
      images: [],
    });

    const loadNdviImages = async () => {
      try {
        const today = todayInSaoPaulo();
        const lookbackDays = Math.min(
          180,
          Math.max(90, daysBetweenIsoDates(period.start, today) + 5),
        );

        const scenes = await ndviApi.listScenes(
          matchedArea,
          controller.signal,
          lookbackDays,
        );
        if (!active) return;

        // Filtra passagens dentro do período do relatório
        const inPeriodScenes = scenes.filter((s) => {
          const d = localDay(s.acquiredAt, TIME_ZONE);
          return d >= period.start && d <= period.end;
        });

        // Prioriza cenas com menor cobertura de nuvem no tile (descarta tiles > 80% nuvem)
        const candidates = inPeriodScenes
          .filter((s) => (s.tileCloudPct ?? 0) <= 80)
          .sort((a, b) => (a.tileCloudPct ?? 100) - (b.tileCloudPct ?? 100))
          .slice(0, 20);

        const validImages: NdviReportImage[] = [];
        const batchSize = 3;

        for (let i = 0; i < candidates.length; i += batchSize) {
          if (!active || controller.signal.aborted) return;
          const batch = candidates.slice(i, i + batchSize);
          const results = await Promise.all(
            batch.map(async (scene) => {
              try {
                const analysis = await ndviApi.analyzeScene(
                  matchedArea,
                  scene,
                  controller.signal,
                );
                // Regra estrita: trazer somente imagens acima de 90% de visualização
                if (analysis.validPct > 90 && analysis.pngUrl) {
                  return {
                    areaId: matchedArea.id,
                    areaName: matchedArea.name,
                    sceneId: scene.id,
                    acquiredAt: analysis.acquiredAt || scene.acquiredAt,
                    satellite: scene.satellite,
                    validPct: analysis.validPct,
                    mean: analysis.mean,
                    min: analysis.min,
                    max: analysis.max,
                    pngUrl: analysis.pngUrl,
                    histogram: analysis.histogram,
                  } satisfies NdviReportImage;
                }
                return null;
              } catch {
                return null;
              }
            }),
          );

          for (const img of results) {
            if (img) validImages.push(img);
          }
        }

        if (!active) return;
        validImages.sort(
          (a, b) => Date.parse(a.acquiredAt) - Date.parse(b.acquiredAt),
        );

        setNdviState({
          status: "ready",
          hasArea: true,
          areaName: matchedArea.name,
          totalScenesChecked: inPeriodScenes.length,
          images: validImages,
        });
      } catch (err) {
        if (!active || controller.signal.aborted) return;
        setNdviState({
          status: "error",
          hasArea: true,
          areaName: matchedArea.name,
          totalScenesChecked: 0,
          images: [],
          errorMessage:
            err instanceof Error
              ? err.message
              : "Não foi possível carregar as imagens NDVI.",
        });
      }
    };

    loadNdviImages();

    return () => {
      active = false;
      controller.abort();
    };
  }, [selectedProbe, ndviAreas, period.start, period.end, ndviApi]);

  const report = useMemo(() => {
    if (!selectedProbe) return null;
    return buildSeasonReportFromProbe({
      probe: selectedProbe,
      farm: selectedFarm,
      history,
      weatherDaily,
      period,
      periodLabel:
        selectedPeriod === "Personalizado"
          ? `${fullDate(period.start)} a ${fullDate(period.end)}`
          : selectedPeriod,
      ndvi: ndviState,
      timeZone: TIME_ZONE,
    });
  }, [
    selectedProbe,
    selectedFarm,
    history,
    weatherDaily,
    period,
    selectedPeriod,
    ndviState,
  ]);

  const toolbarControls = (
    <VStack align="stretch" spacing={3}>
      <Flex
        direction={{ base: "column", lg: "row" }}
        gap={{ base: 3, lg: 4 }}
        align={{ base: "stretch", lg: "flex-end" }}
        justify="space-between"
      >
      <Grid
        templateColumns={{
          base: "1fr",
          sm: "repeat(2, minmax(0, 1fr))",
          lg: "minmax(200px, 240px) minmax(240px, 280px)",
        }}
        gap={3}
        flex={{ lg: "1" }}
        minW={0}
      >
        <FormControl minW={0}>
          <FormLabel fontSize="xs" color={reportBrand.muted} mb={1}>
            Fazenda
          </FormLabel>
          <Select
            size="sm"
            w="full"
            value={selectedFarmId}
            onChange={(e) => handleFarmChange(e.target.value)}
            bg={reportBrand.bg}
            borderColor={reportBrand.line}
            color="white"
          >
            <option value="all">Todas as fazendas</option>
            {farms.map((farm) => (
              <option key={farm.id} value={String(farm.id)}>
                {farm.name}
              </option>
            ))}
          </Select>
        </FormControl>

        <FormControl minW={0}>
          <FormLabel fontSize="xs" color={reportBrand.muted} mb={1}>
            Sonda
          </FormLabel>
          <Select
            size="sm"
            w="full"
            value={selectedProbe ? String(selectedProbe.id) : ""}
            onChange={(e) => setSelectedProbeId(e.target.value)}
            bg={reportBrand.bg}
            borderColor={reportBrand.line}
            color="white"
            isDisabled={filteredProbes.length === 0}
          >
            {filteredProbes.map((probe) => (
              <option key={probe.id} value={String(probe.id)}>
                {probe.name || `Sonda ${probe.esn}`}
                {probe.cultura ? ` · ${probe.cultura}` : ""}
              </option>
            ))}
          </Select>
        </FormControl>
      </Grid>

      <Box flexShrink={0}>
        <Text fontSize="xs" color={reportBrand.muted} mb={1}>
          Período do relatório
        </Text>
        <ReportPeriodFilter
          selectedPeriod={selectedPeriod}
          customStart={customStart}
          customEnd={customEnd}
          onPeriodChange={handlePeriodChange}
        />
      </Box>
      </Flex>

      {fallbackPeriodHint && (
        <Alert
          status="info"
          variant="subtle"
          bg="#162944"
          color="white"
          borderRadius="md"
          py={2}
          px={3}
          fontSize="xs"
        >
          <AlertIcon color={reportBrand.cyan} />
          <Flex
            align="center"
            justify="space-between"
            wrap="wrap"
            gap={2}
            w="full"
          >
            <AlertDescription>
              Não há leituras no intervalo selecionado. Últimos dados disponíveis da sonda:{" "}
              <strong>
                {fullDate(fallbackPeriodHint.start)} a {fullDate(fallbackPeriodHint.end)}
              </strong>
              .
            </AlertDescription>
            <Button
              size="xs"
              colorScheme="blue"
              onClick={() =>
                handlePeriodChange(
                  "Personalizado",
                  fallbackPeriodHint.start,
                  fallbackPeriodHint.end,
                )
              }
            >
              Usar período com dados
            </Button>
          </Flex>
        </Alert>
      )}
    </VStack>
  );

  if (loadingCatalog) {
    return (
      <Flex
        minH="100vh"
        bg={reportBrand.bg}
        align="center"
        justify="center"
        direction="column"
        gap={3}
      >
        <Spinner size="lg" color={reportBrand.cyan} />
        <Text color={reportBrand.muted} fontSize="sm">
          Carregando fazendas e sondas para o relatório...
        </Text>
      </Flex>
    );
  }

  if (catalogError) {
    return (
      <Box minH="100vh" bg={reportBrand.bg} p={8}>
        <Alert status="error" borderRadius="md" maxW="640px" mx="auto">
          <AlertIcon />
          <AlertDescription>{catalogError}</AlertDescription>
        </Alert>
      </Box>
    );
  }

  if (!selectedProbe || !report) {
    return (
      <Flex
        minH="100vh"
        bg={reportBrand.bg}
        align="center"
        justify="center"
        p={8}
      >
        <VStack spacing={2}>
          <Text color="white" fontSize="lg" fontWeight="600">
            Nenhuma sonda disponível
          </Text>
          <Text color={reportBrand.muted} fontSize="sm">
            Cadastre ou vincule uma sonda para visualizar a prévia do relatório.
          </Text>
        </VStack>
      </Flex>
    );
  }

  if (loadingReport) {
    return (
      <Box minH="100vh" bg={reportBrand.bg} p={{ base: 4, lg: 7 }}>
        <Box maxW="1440px" mx="auto">
          <Box
            bg={reportBrand.panel}
            border={`1px solid ${reportBrand.line}`}
            borderRadius="xl"
            p={4}
            mb={6}
          >
            {toolbarControls}
          </Box>
          <Flex py={20} align="center" justify="center" direction="column" gap={3}>
            <HStack spacing={3}>
              <Spinner size="md" color={reportBrand.cyan} />
              <Text color={reportBrand.text} fontSize="sm">
                Montando a prévia do relatório de {selectedProbe.name}...
              </Text>
            </HStack>
          </Flex>
        </Box>
      </Box>
    );
  }

  if (reportError) {
    return (
      <Box minH="100vh" bg={reportBrand.bg} p={{ base: 4, lg: 7 }}>
        <Box maxW="1440px" mx="auto">
          <Box
            bg={reportBrand.panel}
            border={`1px solid ${reportBrand.line}`}
            borderRadius="xl"
            p={4}
            mb={6}
          >
            {toolbarControls}
          </Box>
          <Alert status="error" borderRadius="md">
            <AlertIcon />
            <AlertDescription>{reportError}</AlertDescription>
          </Alert>
        </Box>
      </Box>
    );
  }

  return (
    <SeasonReportPreview
      report={report}
      rawHistory={history}
      logoSrc={brsenseLogo}
      toolbarControls={toolbarControls}
    />
  );
}
