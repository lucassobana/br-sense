import {
  useEffect,
  useState,
  useMemo,
  useCallback,
  useRef,
  lazy,
  Suspense,
} from "react";
import {
  Box,
  Flex,
  Text,
  useToast,
  Button,
  ButtonGroup,
  Container,
  Spinner,
  Heading,
  VStack,
  Icon,
  Menu,
  MenuButton,
  MenuList,
  MenuItem,
  useBreakpointValue,
  useDisclosure,
} from "@chakra-ui/react";
import {
  computeProbeStatus,
  countProbeFilterStats,
  getStoredMapDepthFilter,
  setStoredMapDepthFilter,
  getStoredSelectedDepthRefs,
  setStoredSelectedDepthRefs,
  isActiveProbeItem,
  DEPTH_CHANGE_EVENT,
} from "../utils/probeStatus";
import { useSearchParams, useNavigate } from "react-router-dom";
import { MdArrowBack, MdArrowDropDown } from "react-icons/md";
import { motion, AnimatePresence } from "framer-motion";
import { getProbes, getFarms, getDeviceHistory, getManualProbes, deleteManualProbe, getMapLayers, uploadMapLayer, deleteMapLayer } from "../services/api";
import type { Probe, Farm, ManualProbe, ManualIrrigationRecord, MapLayer } from "../types";
import type {
  RawApiData,
  TimeRange,
} from "../components/SoilMoistureChart/SoilMoistureChart";
import { COLORS } from "../colors/colors";
import type { MapPoint } from "../components/SatelliteMap/SatelliteMap";
import { ActiveProbesFilterButton } from "../components/SatelliteMap/ActiveProbesFilterButton";
import { isUserAdmin } from "../services/auth";
import { BatteryStatusChart } from "../components/BatteryStatus/BatteryStatusChart";
import { RainAccumulationCard } from "../components/RainAccumulationCard/RainAccumulationCard";
import {
  DeviceTable,
  type TableRowData,
  type SortKey,
} from "../components/DeviceTable/DeviceTable";
import { WeatherChart } from "../components/WeatherChart/WeatherChart";
import { ManualProbeHistory } from "../components/ManualProbeHistory/ManualProbeHistory";
import { PinBalanceFull } from "../modules/soil/PinBalanceFull";
import { useWeatherForecast } from "../hooks/useWeatherForecast";
import { ExportPdfButton } from "../components/ExportPdfButton/ExportPdfButton";
import { CreateManualProbeModal } from "../components/ManualProbeModals/CreateManualProbeModal";
import { ManualProbeDetailsModal } from "../components/ManualProbeModals/ManualProbeDetailsModal";
import { BatchManualIrrigationModal } from "../components/BatchManualIrrigationModal/BatchManualIrrigationModal";
import { IconButton } from "@chakra-ui/react";
import { MdAdd } from "react-icons/md";

const SoilMoistureChart = lazy(() =>
  import("../components/SoilMoistureChart/SoilMoistureChart").then(
    (module) => ({ default: module.SoilMoistureChart }),
  ),
);
const SatelliteMap = lazy(() =>
  import("../components/SatelliteMap/SatelliteMap").then((module) => ({
    default: module.SatelliteMap,
  })),
);

const dateTimeFormatter = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

const formatLastCommunication = (value?: string) => {
  if (!value) return "-";
  const normalizedValue = value.includes("T") ? value : value.replace(" ", "T");
  const parsed = new Date(normalizedValue);
  if (Number.isNaN(parsed.getTime())) return "-";

  const parts = dateTimeFormatter.formatToParts(parsed);
  const day = parts.find((p) => p.type === "day")?.value ?? "--";
  const month = parts.find((p) => p.type === "month")?.value ?? "--";
  const year = parts.find((p) => p.type === "year")?.value ?? "--";
  const hour = parts.find((p) => p.type === "hour")?.value ?? "--";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "--";

  return `${day}/${month}/${year} - ${hour}:${minute}`;
};

const getLastCommunicationTimestamp = (probe: Probe) => {
  const parseToUTC = (dateStr: string) => {
    const normalized = dateStr.includes("T")
      ? dateStr
      : dateStr.replace(" ", "T");
    const utcStr = normalized.endsWith("Z") ? normalized : normalized + "Z";
    return new Date(utcStr).getTime();
  };

  const latestReadingTimestamp = probe.readings
    ?.map((reading) => parseToUTC(reading.timestamp))
    .filter((ts) => !Number.isNaN(ts))
    .sort((a, b) => b - a)[0];

  const probeLastCommunication = probe.last_communication
    ? parseToUTC(probe.last_communication)
    : NaN;

  if (!Number.isNaN(probeLastCommunication)) return probeLastCommunication;
  if (latestReadingTimestamp !== undefined) return latestReadingTimestamp;
  return 0;
};

const getStatusColor = (statusCode: string) => {
  switch (statusCode) {
    case "status_critical":
      return "#E53E3E";
    case "status_alert":
      return "#D69E2E";
    case "status_ok":
      return "#38A169";
    case "status_saturated":
      return "#3182CE";
    default:
      return "#718096";
  }
};

export function Dashboard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const probeIdParam = searchParams.get("probeId");
  const fromParam = searchParams.get("from");

  const navigate = useNavigate();
  const isMobile = useBreakpointValue({ base: true, md: false });

  const [probes, setProbes] = useState<Probe[]>([]);
  const [farms, setFarms] = useState<Farm[]>([]);
  const [selectedFarm] = useState<Farm | null>(null);
  const [selectedDepthRefs, setSelectedDepthRefs] = useState<
    Record<number, number | null>
  >(() => getStoredSelectedDepthRefs());
  const [mapDepthFilter, setMapDepthFilter] = useState<number>(() => getStoredMapDepthFilter());

  useEffect(() => {
    const handleDepthSync = () => {
      setSelectedDepthRefs(getStoredSelectedDepthRefs());
      setMapDepthFilter(getStoredMapDepthFilter());
    };
    window.addEventListener(DEPTH_CHANGE_EVENT, handleDepthSync);
    window.addEventListener("storage", handleDepthSync);
    return () => {
      window.removeEventListener(DEPTH_CHANGE_EVENT, handleDepthSync);
      window.removeEventListener("storage", handleDepthSync);
    };
  }, []);

  const handleSelectDepthRef = useCallback(
    (probeId: number, depth: number | null) => {
      setSelectedDepthRefs((prev) => {
        const next = { ...prev, [probeId]: depth };
        setStoredSelectedDepthRefs(next);
        return next;
      });
    },
    [],
  );

  const handleMapDepthFilterChange = useCallback((depth: number) => {
    setMapDepthFilter(depth);
    setStoredMapDepthFilter(depth);
  }, []);

  const [manualProbes, setManualProbes] = useState<ManualProbe[]>([]);
  const [mapLayers, setMapLayers] = useState<MapLayer[]>([]);
  const [isAddingManualProbe, setIsAddingManualProbe] = useState(false);
  const [createManualProbeCoords, setCreateManualProbeCoords] = useState<{lat: number, lng: number} | null>(null);
  const [selectedManualProbe, setSelectedManualProbe] = useState<ManualProbe | null>(null);
  const { isOpen: isBatchOpen, onOpen: onBatchOpen, onClose: onBatchClose } = useDisclosure();

  const refreshManualProbes = useCallback(() => {
    if (farms.length > 0) {
      Promise.all(farms.map(f => getManualProbes(f.id)))
        .then(results => {
          if (isMountedRef.current) setManualProbes(results.flat());
        })
        .catch(console.error);
    }
  }, [farms]);


  const [sortConfig, setSortConfig] = useState<{
    key: SortKey;
    direction: "asc" | "desc";
  }>({
    key: "status",
    direction: "asc",
  });

  const [selectedPeriod, setSelectedPeriod] = useState<TimeRange>("30d");
  const [customRange, setCustomRange] = useState<{
    start?: string;
    end?: string;
  }>({});

  const [chartData, setChartData] = useState<RawApiData[]>([]);
  const [batteryData, setBatteryData] = useState<RawApiData[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadingChart, setLoadingChart] = useState(false);
  const toast = useToast();
  const isMountedRef = useRef(true);
  const userIsAdmin = isUserAdmin();
  const [direction, setDirection] = useState(1);
  const [deviceFilter, setDeviceFilter] = useState<"sondas" | "manuais" | null>(null);
  const [onlyActiveProbes, setOnlyActiveProbes] = useState<boolean>(false);

  const selectedProbe = useMemo(() => {
    if (!probeIdParam) return null;
    if (probeIdParam.startsWith("manual_")) {
      const id = Number(probeIdParam.replace("manual_", ""));
      const mp = manualProbes.find((p) => p.id === id);
      if (mp) {
        return {
          id: mp.id,
          esn: `manual_${mp.id}`,
          name: mp.name,
          farm_id: mp.farm_id,
          latitude: mp.latitude,
          longitude: mp.longitude,
          status: "Manual",
          isManualProbe: true,
          irrigation_value_mm: mp.irrigation_value_mm,
          cultura: mp.cultura,
          data_plantio: mp.data_plantio,
          irrigation_records: mp.irrigation_records,
          readings: [],
          created_at: mp.created_at,
          updated_at: mp.updated_at
        } as unknown as TableRowData;
      }
    }
    return probes.find((p) => String(p.id) === probeIdParam) || null;
  }, [probes, manualProbes, probeIdParam]);

  const { forecast, loading: loadingForecast } = useWeatherForecast(
    selectedProbe?.latitude ? Number(selectedProbe.latitude) : undefined,
    selectedProbe?.longitude ? Number(selectedProbe.longitude) : undefined,
  );

  const viewMode = selectedProbe ? "chart" : "map";

  useEffect(() => {
    if (selectedProbe) {
      setSelectedPeriod("30d");
      setCustomRange({});
    }
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, [selectedProbe]);

  const filteredProbes = useMemo(() => {
    if (!selectedFarm) return probes;
    return probes.filter((probe) => (probe.farm_id ?? 18) === selectedFarm.id);
  }, [selectedFarm, probes]);

  const handleMapGraphClick = (deviceId: number | string) => {
    setDirection(1);
    setSearchParams({ probeId: String(deviceId), from: "map" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleBackToMap = () => {
    setDirection(-1);
    setSearchParams({});
    setChartData([]);
    setBatteryData([]);
    window.scrollTo({ top: 0, behavior: "auto" });
  };

  const handleDeleteManualProbe = async (id: number) => {
    try {
      await deleteManualProbe(id);
      toast({ title: "Pin Manual excluído", status: "success", duration: 3000 });
      refreshManualProbes();
    } catch (error) {
      console.error(error);
      toast({ title: "Erro ao excluir", status: "error", duration: 3000 });
    }
  };

  const handleEditManualProbe = (id: number) => {
    const probe = manualProbes.find(p => p.id === id);
    if (probe) {
      setSelectedManualProbe(probe);
    }
  };

  const handleSort = (key: SortKey) => {
    setSortConfig((current) => ({
      key,
      direction:
        current.key === key && current.direction === "asc" ? "desc" : "asc",
    }));
  };

  const mapPoints: MapPoint[] = useMemo(() => {
    const realPoints = filteredProbes.map((probe) => {
      const hasLocation =
        probe.latitude != null &&
        probe.longitude != null &&
        Number.isFinite(Number(probe.latitude)) &&
        Number.isFinite(Number(probe.longitude)) &&
        !(Number(probe.latitude) === 0 && Number(probe.longitude) === 0);

      const finalLat = hasLocation ? Number(probe.latitude) : -15.793889;
      const finalLng = hasLocation ? Number(probe.longitude) : -47.882778;

      const { statusCode } = computeProbeStatus(probe, selectedDepthRefs, mapDepthFilter);
      const pLimits = probe as Probe & { config_min?: number; config_max?: number };
      const v1 = pLimits.config_moisture_v1 ?? (pLimits.config_min ? pLimits.config_min - 10 : 30);
      const v2 = pLimits.config_moisture_v2 ?? (pLimits.config_min ?? 45);
      const v3 = pLimits.config_moisture_v3 ?? (pLimits.config_max ?? 60);
      const currentStatusCode = statusCode;

      return {
        id: probe.id,
        esn: probe.esn,
        name: probe.name,
        lat: finalLat,
        lng: finalLng,
        statusCode: currentStatusCode,
        readings: probe.readings || [],
        last_communication: probe.last_communication,
        config_moisture_v1: v1,
        config_moisture_v2: v2,
        config_moisture_v3: v3,
        rain_1h: probe.rain_1h,
        rain_24h: probe.rain_24h,
        rain_7d: probe.rain_7d,
        rain_15d: probe.rain_15d,
        rain_30d: probe.rain_30d,
      };
    });
    
    const manualPoints: MapPoint[] = manualProbes.map((probe) => {
      const now = Date.now();
      let r24h = 0, r7d = 0, r15d = 0, r30d = 0;
      
      if (probe.irrigation_records) {
        probe.irrigation_records.forEach((r) => {
          const t = new Date(r.date).getTime();
          const diffDays = (now - t) / (1000 * 60 * 60 * 24);
          if (diffDays <= 1) r24h += r.irrigation_value_mm;
          if (diffDays <= 7) r7d += r.irrigation_value_mm;
          if (diffDays <= 15) r15d += r.irrigation_value_mm;
          if (diffDays <= 30) r30d += r.irrigation_value_mm;
        });
      }

      const hasLocation =
        probe.latitude != null &&
        probe.longitude != null &&
        Number.isFinite(Number(probe.latitude)) &&
        Number.isFinite(Number(probe.longitude)) &&
        !(Number(probe.latitude) === 0 && Number(probe.longitude) === 0);

      return {
        id: probe.id,
        esn: `manual_${probe.id}`,
        name: probe.name,
        lat: hasLocation ? Number(probe.latitude) : -15.793889,
        lng: hasLocation ? Number(probe.longitude) : -47.882778,
        statusCode: "status_ok",
        readings: [],
        isManualProbe: true,
        irrigation_value_mm: probe.irrigation_value_mm,
        rain_1h: 0,
        rain_24h: r24h,
        rain_7d: r7d,
        rain_15d: r15d,
        rain_30d: r30d,
        data_plantio: probe.data_plantio,
        cultura: probe.cultura,
      };
    });

    return [...realPoints, ...manualPoints];
  }, [filteredProbes, selectedDepthRefs, mapDepthFilter, manualProbes]);

  const initialMapPosition = useMemo(() => {
    if (viewMode !== "map") return null;
    if (probes.length === 0) return null;
    const validProbes = probes.filter(
      (p) =>
        p.latitude !== undefined &&
        p.latitude !== null &&
        p.longitude !== undefined &&
        p.longitude !== null,
    );
    if (validProbes.length === 0) return null;
    const sortedProbes = [...validProbes].sort((a, b) => a.id - b.id);
    const firstProbe = sortedProbes[0];
    return {
      lat: Number(firstProbe.latitude),
      lng: Number(firstProbe.longitude),
    };
  }, [probes, viewMode]);

  const probeFilterStats = useMemo(() => {
    const allItems = [
      ...filteredProbes.map((p) => ({ esn: p.esn, isManualProbe: false })),
      ...manualProbes.map((mp) => ({ esn: `manual_${mp.id}`, isManualProbe: true })),
    ];
    return countProbeFilterStats(allItems);
  }, [filteredProbes, manualProbes]);

  const handleToggleOnlyActiveProbes = () => {
    setOnlyActiveProbes((prev) => {
      const next = !prev;
      if (next && deviceFilter === "manuais") {
        setDeviceFilter(null);
      }
      return next;
    });
  };

  const processedTableData = useMemo(() => {
    const farmNameById = new Map<number | undefined, string>(
      farms.map((farm) => [farm.id, farm.name]),
    );

    const mapped: TableRowData[] = filteredProbes.map((probe) => {
      const statusInfo = computeProbeStatus(probe, selectedDepthRefs, mapDepthFilter);
      const farmName = farmNameById.get(probe.farm_id) ?? "-";

      const batteryReading = probe.readings
        ?.filter(
          (r) => r.battery_status !== null && r.battery_status !== undefined,
        )
        .sort(
          (a, b) =>
            new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
        )[0];

      const lastCommunicationTimestamp = getLastCommunicationTimestamp(probe);

      return {
        ...probe,
        farmName,
        status: statusInfo.statusCode,
        referenceDepth: statusInfo.activeDepth,
        isCustomDepth: statusInfo.isCustomDepth,
        batteryLevel: batteryReading?.battery_status ?? undefined,
        batteryDate: batteryReading
          ? new Date(batteryReading.timestamp).toLocaleDateString()
          : "",
        lastCommunicationFormatted: lastCommunicationTimestamp
          ? formatLastCommunication(
            new Date(lastCommunicationTimestamp).toISOString(),
          )
          : "-",
        lastCommunicationTimestamp,
      };
    });

    const sortedManualProbes = [...manualProbes].sort((a, b) => 
      (a.name ?? "").localeCompare(b.name ?? "", "pt-BR", { sensitivity: "base" })
    );

    const mappedManuals: TableRowData[] = sortedManualProbes.map((probe) => {
      const farmName = farmNameById.get(probe.farm_id) ?? "-";

      let lastTimestamp = 0;
      let lastDateString = "-";
      let sortedRecords: ManualIrrigationRecord[] = [];
      let sum7d = 0;

      if (probe.irrigation_records && probe.irrigation_records.length > 0) {
        sortedRecords = [...probe.irrigation_records].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        const dateObj = new Date(sortedRecords[0].date);
        lastTimestamp = dateObj.getTime();
        lastDateString = formatLastCommunication(dateObj.toISOString());
        
        const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
        sum7d = probe.irrigation_records
          .filter(r => new Date(r.date).getTime() >= sevenDaysAgo)
          .reduce((acc, r) => acc + r.irrigation_value_mm, 0);
      }

      return {
        id: probe.id,
        esn: `manual_${probe.id}`,
        name: probe.name,
        farmName,
        status: "Manual",
        batteryLevel: undefined,
        batteryDate: "",
        lastCommunicationFormatted: lastDateString,
        lastCommunicationTimestamp: lastTimestamp,
        isManualProbe: true,
        latitude: probe.latitude,
        longitude: probe.longitude,
        irrigation_value_mm: sum7d,
        created_at: probe.created_at,
        updated_at: probe.updated_at,
        irrigation_records: sortedRecords,
        cultura: probe.cultura,
        data_plantio: probe.data_plantio,
        potencia_cv: probe.potencia_cv
      } as unknown as TableRowData;
    });

    let combined = [...mapped, ...mappedManuals];
    if (userIsAdmin && onlyActiveProbes) {
      combined = combined.filter(isActiveProbeItem);
    } else if (deviceFilter === "sondas") {
      combined = combined.filter(item => !item.isManualProbe);
    } else if (deviceFilter === "manuais") {
      combined = combined.filter(item => item.isManualProbe);
    }

    const statusWeight: Record<string, number> = {
      status_critical: 1,
      status_alert: 2,
      status_ok: 3,
      status_saturated: 4,
      status_offline: 5,
    };

    return combined.sort((a, b) => {
      if (sortConfig.key === "status") {
        const weightA = statusWeight[a.status] || 99;
        const weightB = statusWeight[b.status] || 99;
        if (weightA < weightB) return sortConfig.direction === "asc" ? -1 : 1;
        if (weightA > weightB) return sortConfig.direction === "asc" ? 1 : -1;
        return 0;
      }

      const valA = a[sortConfig.key as keyof TableRowData];
      const valB = b[sortConfig.key as keyof TableRowData];

      if (valA === valB) return 0;
      if (valA === undefined || valA === null) return 1;
      if (valB === undefined || valB === null) return -1;
      if (valA < valB) return sortConfig.direction === "asc" ? -1 : 1;
      if (valA > valB) return sortConfig.direction === "asc" ? 1 : -1;
      return 0;
    });
  }, [filteredProbes, farms, manualProbes, sortConfig, deviceFilter, userIsAdmin, onlyActiveProbes, selectedDepthRefs, mapDepthFilter]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [probesData, farmsData] = await Promise.all([
        getProbes(),
        getFarms(),
      ]);
      if (isMountedRef.current) {
        setProbes(probesData);
        setFarms(farmsData);
        if (farmsData.length > 0) {
          Promise.all(farmsData.map(f => getManualProbes(f.id)))
            .then(results => {
              if (isMountedRef.current) setManualProbes(results.flat());
            })
            .catch(console.error);
          Promise.all(farmsData.map(f => getMapLayers(f.id)))
            .then(results => {
              if (isMountedRef.current) setMapLayers(results.flat());
            })
            .catch(console.error);
        }
      }
    } catch (error) {
      console.error(error);
      if (isMountedRef.current) {
        toast({
          title: "Erro ao carregar dados",
          status: "error",
          duration: 3000,
        });
      }
    } finally {
      if (isMountedRef.current) setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (viewMode !== "chart" || !selectedProbe || !userIsAdmin) return;
    if ((selectedProbe as unknown as { isManualProbe?: boolean }).isManualProbe) return; // pins manuais não têm histórico de bateria

    const fetchBatteryData = async () => {
      const now = new Date();
      const target = new Date(now);
      target.setDate(now.getDate() - 30);

      try {
        const history = await getDeviceHistory(selectedProbe.esn, {
          start_date: target.toISOString(),
          end_date: now.toISOString(),
          limit: 50000,
        });

        if (isMountedRef.current) {
          const formatted: RawApiData[] = history.map((r) => ({
            timestamp: r.timestamp,
            depth_cm: r.depth_cm,
            moisture_pct: r.moisture_pct,
            temperature_c: r.temperature_c,
            rain_cm: r.rain_cm,
            battery_status: r.battery_status,
            solar_status: r.solar_status,
            latitude: r.latitude,
            longitude: r.longitude,
            reading_type: r.reading_type,
          }));
          setBatteryData(formatted);
        }
      } catch (error) {
        console.error("Erro ao carregar histórico de bateria", error);
      }
    };

    fetchBatteryData();
  }, [selectedProbe, viewMode, userIsAdmin]);

  const fetchHistory = useCallback(
    async (period: TimeRange, startDateStr?: string, endDateStr?: string) => {
      if (!selectedProbe) return;
      if ((selectedProbe as unknown as { isManualProbe?: boolean }).isManualProbe) {
        // Sondas manuais não têm histórico de sensor — limpa o gráfico e sai
        setChartData([]);
        setLoadingChart(false);
        return;
      }

      try {
        setLoadingChart(true);

        let finalStart: string | undefined;
        let finalEnd: string | undefined;

        if (period === "Personalizado" && startDateStr && endDateStr) {
          const [sYear, sMonth, sDay] = startDateStr.split("-").map(Number);
          const startObj =
            sYear && sMonth && sDay
              ? new Date(sYear, sMonth - 1, sDay, 0, 0, 0, 0)
              : new Date(startDateStr);
          finalStart = startObj.toISOString();

          const [eYear, eMonth, eDay] = endDateStr.split("-").map(Number);
          const endObj =
            eYear && eMonth && eDay
              ? new Date(eYear, eMonth - 1, eDay, 23, 59, 59, 999)
              : new Date(endDateStr);
          if (!(eYear && eMonth && eDay)) {
            endObj.setHours(23, 59, 59, 999);
          }
          finalEnd = endObj.toISOString();
        } else if (period !== "Personalizado") {
          const now = new Date();
          const target = new Date(now);

          switch (period) {
            case "24h":
              target.setHours(now.getHours() - 24);
              break;
            case "7d":
              target.setDate(now.getDate() - 7);
              break;
            case "15d":
              target.setDate(now.getDate() - 15);
              break;
            case "30d":
              target.setDate(now.getDate() - 30);
              break;
            case "60d":
              target.setDate(now.getDate() - 60);
              break;
            case "90d":
              target.setDate(now.getDate() - 90);
              break;
            case "120d":
              target.setDate(now.getDate() - 120);
              break;
          }
          finalStart = target.toISOString();
          finalEnd = now.toISOString();
        } else {
          setLoadingChart(false);
          return;
        }

        const history = await getDeviceHistory(selectedProbe.esn, {
          start_date: finalStart,
          end_date: finalEnd,
          limit: 500000,
        });

        if (!isMountedRef.current) return;

        const sortedHistory = [...history].sort(
          (a, b) =>
            new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime(),
        );

        const formattedData: RawApiData[] = sortedHistory.map((r) => ({
          timestamp: r.timestamp,
          depth_cm: r.depth_cm,
          moisture_pct: r.moisture_pct,
          temperature_c: r.temperature_c,
          rain_cm: r.rain_cm,
          battery_status: r.battery_status,
          solar_status: r.solar_status,
          latitude: r.latitude,
          longitude: r.longitude,
          reading_type: r.reading_type,
        }));

        setChartData(formattedData);
      } catch (error) {
        console.error("Erro ao carregar histórico", error);
        if (isMountedRef.current) {
          toast({ title: "Erro ao carregar histórico", status: "error" });
        }
      } finally {
        if (isMountedRef.current) {
          setLoadingChart(false);
        }
      }
    },
    [selectedProbe, toast],
  );

  const handlePeriodChange = (
    period: TimeRange,
    start?: string,
    end?: string,
  ) => {
    setSelectedPeriod(period);
    if (period === "Personalizado" && start && end) {
      setCustomRange({ start, end });
    } else if (period !== "Personalizado") {
      setCustomRange({});
    }
  };

  useEffect(() => {
    if (viewMode !== "chart" || !selectedProbe) return;
    if (selectedPeriod === "Personalizado") {
      if (customRange.start && customRange.end) {
        fetchHistory("Personalizado", customRange.start, customRange.end);
      }
    } else {
      fetchHistory(selectedPeriod);
    }
  }, [selectedProbe, viewMode, selectedPeriod, customRange, fetchHistory]);

  if (loading) {
    return (
      <Flex h="100vh" align="center" justify="center" bg={COLORS.background}>
        <Spinner size="xl" color={COLORS.primary} />
      </Flex>
    );
  }

  const handleProbeSelect = (probeId: number | string) => {
    const nextParams: Record<string, string> = { probeId: String(probeId) };
    if (fromParam) nextParams.from = fromParam;
    setSearchParams(nextParams);
  };

  const MotionBox = motion.create(Box);

  const pageVariants = {
    initial: (direction: number) => ({
      x: direction > 0 ? 100 : -100,
      opacity: 0,
    }),
    animate: { x: 0, opacity: 1 },
    exit: (direction: number) => ({
      x: direction > 0 ? -100 : 100,
      opacity: 0,
    }),
  };

  return (
    <Box
      w="100%"
      bg={COLORS.background}
      pb={{ base: viewMode === "map" ? 0 : 20, md: 10 }}
      h={{
        base:
          viewMode === "map"
            ? "calc(100dvh - 65px - env(safe-area-inset-bottom))"
            : "auto",
        md: "auto",
      }}
      maxH={{
        base:
          viewMode === "map"
            ? "calc(100dvh - 65px - env(safe-area-inset-bottom))"
            : "none",
        md: "none",
      }}
      overflow={{
        base: viewMode === "map" ? "hidden" : "visible",
        md: "visible",
      }}
    >
      <AnimatePresence mode="wait" custom={direction}>
        {viewMode === "map" && (
          <MotionBox
            key="map"
            custom={direction}
            variants={pageVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={{ duration: 0.4, ease: "easeInOut" }}
            position="relative"
            w="100%"
            bg={COLORS.background}
            h={{
              base: "calc(100dvh - 65px - env(safe-area-inset-bottom))",
              md: "auto",
            }}
            minH={{
              base: "calc(100dvh - 65px - env(safe-area-inset-bottom))",
              md: "100vh",
            }}
            overflow={{ base: "hidden", md: "visible" }}
          >
            <Box
              w="100%"
              mt={{ base: 0, md: 6 }}
              px={{ base: 0, md: 6 }}
              borderRadius={{ base: "none", md: "xl" }}
              overflow="hidden"
              boxShadow={{ base: "none", md: "2xl" }}
            >
              <Box
                w="100%"
                h={{
                  base: "calc(100dvh - 65px - env(safe-area-inset-bottom))",
                  md: "90vh",
                }}
                position="relative"
                bg="black"
              >
                <Suspense
                  fallback={
                    <Flex justify="center" align="center" h="100%">
                      <Spinner size="xl" color="blue.500" />
                    </Flex>
                  }
                >
                  <SatelliteMap
                    points={mapPoints}
                    onViewGraph={handleMapGraphClick}
                    initialCenter={initialMapPosition}
                    selectedDepthRefs={selectedDepthRefs}
                    onSelectDepthRef={handleSelectDepthRef}
                    mapDepthFilter={mapDepthFilter}
                    onMapDepthFilterChange={handleMapDepthFilterChange}
                    isAddingManualProbe={isAddingManualProbe}
                    onBatchUpdateClick={onBatchOpen}
                    onDeleteManualProbe={handleDeleteManualProbe}
                    onEditManualProbe={handleEditManualProbe}
                    onMapClick={(lat, lng) => {
                        setCreateManualProbeCoords({lat, lng});
                        setIsAddingManualProbe(false);
                    }}
                    onManualProbeUpdated={refreshManualProbes}
                    mapLayers={mapLayers}
                    farms={farms}
                    isAdmin={userIsAdmin}
                    onFarmCreated={(newFarm) => {
                        setFarms(prev => [...prev, newFarm]);
                    }}
                    onUploadMapLayer={async (file, name, targetFarmId) => {
                        const finalFarmId = targetFarmId || (farms.length > 0 ? farms[0].id : null);
                        if (!finalFarmId) {
                            toast({ title: "Nenhuma fazenda informada", status: "warning", duration: 3000 });
                            return;
                        }
                        try {
                            const newLayer = await uploadMapLayer(finalFarmId, file, name);
                            setMapLayers(prev => [newLayer, ...prev]);
                            toast({ title: "Camada importada!", status: "success", duration: 3000 });
                        } catch {
                            toast({ title: "Erro ao importar camada", status: "error", duration: 3000 });
                            throw new Error("Falha no upload");
                        }
                    }}
                    onDeleteMapLayer={async (id) => {
                        try {
                            await deleteMapLayer(id);
                            setMapLayers(prev => prev.filter(l => l.id !== id));
                            toast({ title: "Camada removida", status: "success", duration: 2000 });
                        } catch {
                            toast({ title: "Erro ao remover camada", status: "error", duration: 3000 });
                        }
                    }}
                    onMapLayersVisibilitySaved={(updatedLayers) => {
                        // Sincroniza a lista com o estado persistido retornado pelo backend
                        const byId = new Map(updatedLayers.map(l => [l.id, l]));
                        setMapLayers(prev => prev.map(l => byId.get(l.id) ?? l));
                    }}
                  />
                  {/* FAB para adicionar Pin Manual */}
                  <IconButton
                    aria-label="Adicionar Pin Manual"
                    icon={<MdAdd size={28} />}
                    position="absolute"
                    bottom={{ base: "16px", md: "32px" }}
                    right={{ base: "16px", md: "32px" }}
                    colorScheme={isAddingManualProbe ? "red" : "blue"}
                    size="lg"
                    isRound
                    boxShadow="2xl"
                    zIndex={1000}
                    onClick={() => setIsAddingManualProbe(!isAddingManualProbe)}
                    sx={{
                      transform: isAddingManualProbe ? "rotate(45deg)" : "none",
                      transition: "transform 0.2s ease-in-out"
                    }}
                  />
                  {isAddingManualProbe && (
                      <Box
                        position="absolute"
                        bottom={{ base: "80px", md: "96px" }}
                        right={{ base: "16px", md: "32px" }}
                        bg="blue.500"
                        color="white"
                        px={4}
                        py={2}
                        borderRadius="md"
                        boxShadow="lg"
                        zIndex={1000}
                        pointerEvents="none"
                      >
                          <Text fontWeight="bold" fontSize="sm">Clique no mapa para adicionar</Text>
                      </Box>
                  )}
                </Suspense>
              </Box>
            </Box>

            {/* Cards e Tabela do Monitoramento Detalhado (Somente Desktop — no celular fica exclusivo na aba Sondas) */}
            {!isMobile && (
              <Container
                display={{ base: "none", md: "block" }}
                maxW="full"
                mt={8}
                mb={10}
                px={{ base: 4, lg: 12 }}
              >
                <Flex
                  justify="space-between"
                  align="center"
                  mb={6}
                  wrap="wrap"
                  gap={4}
                >
                  <Flex align="center" gap={4} wrap="wrap">
                    <Heading
                      size={{ base: "sm", md: "md" }}
                      color={COLORS.textPrimary}
                      borderLeft="4px solid"
                      borderColor="blue.500"
                      pl={3}
                      isTruncated
                    >
                      Monitoramento Detalhado
                    </Heading>

                    {userIsAdmin && (
                        <Flex align="center" gap={2} wrap="wrap">
                            <ButtonGroup size="sm" isAttached variant="outline" colorScheme="blue">
                                <Button 
                                    onClick={() => setDeviceFilter(prev => prev === "sondas" ? null : "sondas")}
                                    bg={deviceFilter === "sondas" ? "blue.600" : "transparent"}
                                    color="white"
                                    _hover={{ bg: deviceFilter === "sondas" ? "blue.700" : "blue.500" }}
                                    _active={{ bg: "blue.700" }}
                                >
                                    Sondas
                                </Button>
                                <Button 
                                    onClick={() => {
                                        setDeviceFilter((prev) => {
                                            const next = prev === "manuais" ? null : "manuais";
                                            if (next === "manuais") setOnlyActiveProbes(false);
                                            return next;
                                        });
                                    }}
                                    bg={deviceFilter === "manuais" ? "blue.600" : "transparent"}
                                    color="white"
                                    _hover={{ bg: deviceFilter === "manuais" ? "blue.700" : "blue.500" }}
                                    _active={{ bg: "blue.700" }}
                                >
                                    Pins Manuais
                                </Button>
                            </ButtonGroup>

                            <ActiveProbesFilterButton
                                variant="dark"
                                isActive={onlyActiveProbes}
                                onToggle={handleToggleOnlyActiveProbes}
                                activeCount={probeFilterStats.activeCount}
                                totalCount={probeFilterStats.totalCount}
                                manualCount={probeFilterStats.manualCount}
                                genericProbeCount={probeFilterStats.genericProbeCount}
                            />
                        </Flex>
                    )}
                  </Flex>

                  <ExportPdfButton data={processedTableData} />
                </Flex>

                <DeviceTable
                  data={processedTableData}
                  onRowClick={handleMapGraphClick}
                  sortConfig={sortConfig}
                  onSort={handleSort}
                  isAdmin={userIsAdmin}
                />
              </Container>
            )}
          </MotionBox>
        )}

        {viewMode === "chart" && selectedProbe && (
          <MotionBox
            key={selectedProbe.id}
            w="100%"
            px={{ base: 2, md: 6 }}
            py={6}
            minH="100vh"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.4 }}
            custom={direction}
          >
            <Button
              leftIcon={<MdArrowBack />}
              variant="outline"
              colorScheme="blue"
              size="sm"
              mb={4}
              onClick={() => {
                if (isMobile && fromParam !== "map") {
                  navigate("/probes");
                } else {
                  handleBackToMap();
                }
              }}
            >
              {isMobile && fromParam !== "map"
                ? "Voltar às Sondas"
                : "Voltar ao Mapa"}
            </Button>

            <MotionBox mb={6}>
              <Flex
                justify="space-between"
                align={{ base: "flex-start", md: "center" }}
                wrap="wrap"
                gap={3}
              >
                <Menu>
                  <MenuButton
                    as={Button}
                    variant="unstyled"
                    display="flex"
                    alignItems="center"
                    _hover={{ color: "gray.300" }}
                    _active={{ color: "gray.400" }}
                    sx={{ textAlign: "left", height: "auto", p: 0, minW: 0 }}
                  >
                    <Heading
                      size="lg"
                      color="white"
                      display="flex"
                      alignItems="center"
                      flexWrap="wrap"
                      columnGap={2}
                      rowGap={0.5}
                    >
                      <Text as="span">
                        {selectedProbe.name?.trim() || selectedProbe.esn}
                      </Text>
                      {!selectedProbe.isManualProbe &&
                        selectedProbe.name?.trim() &&
                        selectedProbe.esn &&
                        selectedProbe.name.trim() !== selectedProbe.esn && (
                          <Text
                            as="span"
                            fontSize="sm"
                            fontWeight="medium"
                            fontFamily="mono"
                            color="gray.400"
                          >
                            {selectedProbe.esn}
                          </Text>
                        )}
                      <motion.div
                        animate={{ rotate: selectedProbe ? 0 : 180 }}
                        transition={{ duration: 0.4 }}
                      >
                        <Icon as={MdArrowDropDown} boxSize={8} />
                      </motion.div>
                    </Heading>
                  </MenuButton>

                  <MenuList
                    bg="gray.800"
                    borderColor="gray.600"
                    minW="260px"
                    maxW="360px"
                    maxH="300px"
                    overflowY="auto"
                    zIndex={10}
                  >
                    {processedTableData
                      .filter(
                        (probe) =>
                          !probe.isManualProbe &&
                          Boolean(probe.esn && probe.esn.trim().startsWith("0-"))
                      )
                      .map((probe) => {
                        const probeKey = probe.id;
                        const selectedKey = selectedProbe.isManualProbe ? selectedProbe.esn : selectedProbe.id;
                        const isSelected = probeKey === selectedKey;
                        const probeName = probe.name?.trim();
                        const hasDistinctName = Boolean(probeName && probeName !== probe.esn);

                        return (
                          <MenuItem
                            key={probeKey}
                            onClick={() => handleProbeSelect(probeKey)}
                            py={2}
                            bg={isSelected ? COLORS.primary : "gray.800"}
                            color="white"
                            _hover={{
                              bg: isSelected ? COLORS.primaryDark : "gray.700",
                            }}
                            _focus={{
                              bg: isSelected ? COLORS.primaryDark : "gray.700",
                            }}
                          >
                            <Flex align="center" gap={3} w="100%" minW={0}>
                              <Box
                                w="10px"
                                h="10px"
                                borderRadius="full"
                                bg={getStatusColor(probe.status)}
                                flexShrink={0}
                              />
                              <Box flex="1" minW={0}>
                                <Text
                                  fontWeight="semibold"
                                  fontSize="sm"
                                  color="white"
                                  lineHeight="short"
                                  isTruncated
                                >
                                  {probeName || probe.esn}
                                </Text>
                                {hasDistinctName && (
                                  <Text
                                    fontSize="xs"
                                    fontFamily="mono"
                                    color={isSelected ? "whiteAlpha.800" : "gray.400"}
                                    lineHeight="short"
                                    isTruncated
                                  >
                                    {probe.esn}
                                  </Text>
                                )}
                              </Box>
                            </Flex>
                          </MenuItem>
                        );
                      })}
                  </MenuList>
                </Menu>
              </Flex>
              <Text color="gray.400" mt={1}>
                {farms.find((f) => f.id === selectedProbe?.farm_id)?.name ||
                  "Fazenda não identificada"}
              </Text>
            </MotionBox>

            <Box p={{ base: 0, md: 2 }}>
              {loadingChart ? (
                <Flex justify="center" align="center" h="300px">
                  <Spinner size="xl" color="blue.500" />
                </Flex>
              ) : (
                <VStack
                  spacing={8}
                  align="stretch"
                  as={motion.div}
                  initial="hidden"
                  animate="visible"
                  variants={{
                    hidden: {},
                    visible: { transition: { staggerChildren: 0.15 } },
                  }}
                >
                  <MotionBox
                    p={0}
                    variants={{
                      hidden: { opacity: 0, y: 30 },
                      visible: { opacity: 1, y: 0 },
                    }}
                    transition={{ duration: 0.4 }}
                    mb={6}
                  >
                    {selectedProbe.isManualProbe ? (
                      <VStack spacing={6} align="stretch">
                        <PinBalanceFull
                          pin={{
                            id: selectedProbe.id,
                            name: selectedProbe.name || selectedProbe.esn,
                            latitude: selectedProbe.latitude != null ? Number(selectedProbe.latitude) : NaN,
                            longitude: selectedProbe.longitude != null ? Number(selectedProbe.longitude) : NaN,
                          }}
                          cultura={(selectedProbe as TableRowData).cultura}
                          dataPlantio={(selectedProbe as TableRowData).data_plantio}
                          irrigationRecords={(selectedProbe as TableRowData).irrigation_records}
                        />
                        <ManualProbeHistory probeId={selectedProbe.id} />
                      </VStack>
                    ) : (
                      <>
                        <RainAccumulationCard
                          readings={chartData}
                          isLoading={loadingChart}
                          cardTitle={`Pluviometria`}
                          esn={selectedProbe.esn}
                        />
                        <WeatherChart data={forecast} isLoading={loadingForecast} lat={selectedProbe?.latitude} lng={selectedProbe?.longitude} />
                        <Suspense
                          fallback={
                            <Flex h="300px" justify="center" align="center">
                              <Spinner size="lg" color="blue.500" />
                            </Flex>
                          }
                        >
                          {chartData.length > 0 ? (
                            <SoilMoistureChart
                              data={chartData}
                              title="Perfil de Umidade (%)"
                              cultura={selectedProbe.cultura ?? "Sem cultura"}
                              dap={
                                selectedProbe.data_plantio
                                  ? Math.floor(
                                    (Date.now() -
                                      new Date(
                                        selectedProbe.data_plantio,
                                      ).getTime()) /
                                    (1000 * 60 * 60 * 24),
                                  )
                                  : undefined
                              }
                              unit="%"
                              yDomain={[0, 100]}
                              showZones={true}
                              metric="moisture"
                              isAdmin={userIsAdmin}
                              esn={selectedProbe.esn}
                              initialV1={selectedProbe.config_moisture_v1 ?? 30}
                              initialV2={selectedProbe.config_moisture_v2 ?? 45}
                              initialV3={selectedProbe.config_moisture_v3 ?? 60}
                              intensity={
                                selectedProbe.config_gradient_intensity ?? 50
                              }
                              onConfigUpdate={() => loadData()}
                              selectedPeriod={selectedPeriod}
                              customStartDate={customRange.start}
                              customEndDate={customRange.end}
                              onPeriodChange={handlePeriodChange}
                              selectedDepthRef={
                                selectedDepthRefs[selectedProbe.id] ?? null
                              }
                              onSelectDepthRef={(depth) =>
                                handleSelectDepthRef(selectedProbe.id, depth)
                              }
                            />
                          ) : (
                            <Flex h="300px" justify="center" align="center">
                              <Text color="gray.500">
                                Sem dados de umidade para este período.
                              </Text>
                            </Flex>
                          )}
                        </Suspense>
                      </>
                    )}
                  </MotionBox>

                  {!selectedProbe.isManualProbe && (
                    <MotionBox
                      p={0}
                      variants={{
                        hidden: { opacity: 0, y: 30 },
                        visible: { opacity: 1, y: 0 },
                      }}
                      transition={{ duration: 0.4 }}
                    >
                      <Suspense
                        fallback={
                          <Flex h="300px" justify="center" align="center">
                            <Spinner size="lg" color="blue.500" />
                          </Flex>
                        }
                      >
                        {chartData.length > 0 ? (
                          <SoilMoistureChart
                            data={chartData}
                            title="Perfil de Temperatura (°C)"
                            unit="°C"
                            yDomain={["auto", "auto"]}
                            showZones={true}
                            metric="temperature"
                            selectedPeriod={selectedPeriod}
                            customStartDate={customRange.start}
                            customEndDate={customRange.end}
                            onPeriodChange={handlePeriodChange}
                          />
                        ) : (
                          <Flex h="300px" justify="center" align="center">
                            <Text color="gray.500">
                              Sem dados de temperatura para este período.
                            </Text>
                          </Flex>
                        )}
                      </Suspense>
                    </MotionBox>
                  )}

                  {userIsAdmin && !selectedProbe.isManualProbe && (
                    <MotionBox
                      p={0}
                      variants={{
                        hidden: { opacity: 0, y: 30 },
                        visible: { opacity: 1, y: 0 },
                      }}
                      transition={{ duration: 0.4 }}
                    >
                      <BatteryStatusChart
                        data={batteryData}
                        selectedPeriod={selectedPeriod}
                        onPeriodChange={handlePeriodChange}
                        deviceLat={selectedProbe?.latitude ?? null}
                        deviceLon={selectedProbe?.longitude ?? null}
                      />
                    </MotionBox>
                  )}
                </VStack>
              )}
            </Box>
          </MotionBox>
        )}
      </AnimatePresence>

      {createManualProbeCoords && farms.length > 0 && (
        <CreateManualProbeModal
          isOpen={!!createManualProbeCoords}
          onClose={() => setCreateManualProbeCoords(null)}
          farms={farms.map(f => ({ id: f.id, name: f.name }))}
          latitude={createManualProbeCoords.lat}
          longitude={createManualProbeCoords.lng}
          onCreated={refreshManualProbes}
        />
      )}

      <BatchManualIrrigationModal
        isOpen={isBatchOpen}
        onClose={onBatchClose}
        manualProbes={manualProbes}
        onSuccess={refreshManualProbes}
      />
      
      {selectedManualProbe && (
          <ManualProbeDetailsModal
            isOpen={!!selectedManualProbe}
            onClose={() => setSelectedManualProbe(null)}
            probe={selectedManualProbe}
            onUpdated={refreshManualProbes}
          />
      )}
    </Box>
  );
}

