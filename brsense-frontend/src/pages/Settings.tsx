import {
  useState,
  useEffect,
  useCallback,
  useRef,
  useId,
} from "react";
import {
  AlertDialog,
  AlertDialogBody,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogOverlay,
  Badge,
  Box,
  Button,
  ButtonGroup,
  Container,
  Flex,
  FormControl,
  FormLabel,
  Heading,
  HStack,
  Icon,
  IconButton,
  Input,
  InputGroup,
  InputLeftElement,
  InputRightElement,
  Select,
  SimpleGrid,
  Spinner,
  Tab,
  Table,
  TableCaption,
  TableContainer,
  TabList,
  TabPanel,
  TabPanels,
  Tabs,
  Tbody,
  Td,
  Text,
  Th,
  Thead,
  Tooltip,
  Tr,
  useDisclosure,
  useToast,
  VisuallyHidden,
  VStack,
} from "@chakra-ui/react";
import {
  MdAdd,
  MdAgriculture,
  MdChevronLeft,
  MdChevronRight,
  MdClose,
  MdContentCopy,
  MdDelete,
  MdEdit,
  MdFilterAltOff,
  MdGridView,
  MdLocationOn,
  MdOpenInNew,
  MdPeople,
  MdRefresh,
  MdSearch,
  MdSensors,
  MdTune,
  MdViewList,
  MdWaterDrop,
} from "react-icons/md";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { COLORS } from "../colors/colors";
import { isUserAdmin } from "../services/auth";
import {
  deleteManualProbe,
  getAdminSettingsSummary,
  getPaginatedFarms,
  getPaginatedManualProbes,
  getPaginatedProbes,
  updateDeviceConfig,
  type AdminFarmItem,
  type AdminManualProbeItem,
  type AdminProbeItem,
  type AdminSettingsSummary,
} from "../services/api";
import type { Farm, ManualProbe, Probe } from "../types";

import { AddDeviceModal } from "../components/AddDeviceModal/AddDeviceModal";
import { CreateFarmModal } from "../components/CreateFarmModal/CreateFarmModal";
import { ManualProbeDetailsModal } from "../components/ManualProbeModals/ManualProbeDetailsModal";
import {
  MoistureRangeModal,
  type RangeSettings,
} from "../components/MoistureRangeModal/MoistureRangeModal";

type TabSlug = "fazendas" | "sondas" | "pins";
type ViewMode = "grid" | "table";

const TAB_SLUGS: TabSlug[] = ["fazendas", "sondas", "pins"];

const dateTimeFormatter = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

function formatShortDateTime(value?: string | null): string {
  if (!value) return "-";
  const normalized = value.includes("T") ? value : value.replace(" ", "T");
  const withUtc =
    normalized.endsWith("Z") || /[+-]\d{2}:\d{2}$/.test(normalized)
      ? normalized
      : `${normalized}Z`;
  const parsed = new Date(withUtc);
  if (Number.isNaN(parsed.getTime())) return "-";
  return dateTimeFormatter.format(parsed);
}

function getStatusMeta(code?: string) {
  switch (code) {
    case "status_critical":
      return { label: "Crítico", scheme: "red" };
    case "status_alert":
      return { label: "Atenção", scheme: "yellow" };
    case "status_ok":
      return { label: "Ideal", scheme: "green" };
    case "status_saturated":
      return { label: "Saturado", scheme: "cyan" };
    default:
      return { label: "Offline", scheme: "gray" };
  }
}

function getManualProbeTheme(val?: number) {
  const value = val || 0;
  if (value < 20) return { bg: "rgba(229, 62, 62, 0.18)", icon: "red.400" };
  if (value < 50) return { bg: "rgba(214, 158, 46, 0.18)", icon: "yellow.400" };
  if (value < 200) return { bg: "rgba(56, 161, 105, 0.18)", icon: "green.400" };
  return { bg: "rgba(49, 130, 206, 0.18)", icon: "blue.400" };
}

function buildPageNumbers(current: number, totalPages: number): Array<number | "ellipsis"> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages: Array<number | "ellipsis"> = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(totalPages - 1, current + 1);

  if (left > 2) pages.push("ellipsis");
  for (let p = left; p <= right; p += 1) pages.push(p);
  if (right < totalPages - 1) pages.push("ellipsis");
  pages.push(totalPages);
  return pages;
}

interface PaginationBarProps {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  isLoading: boolean;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange: (nextSize: number) => void;
}

function PaginationBar({
  page,
  pageSize,
  total,
  totalPages,
  isLoading,
  onPageChange,
  onPageSizeChange,
}: PaginationBarProps) {
  const pageSizeId = useId();
  if (total === 0) return null;

  const startItem = (page - 1) * pageSize + 1;
  const endItem = Math.min(total, page * pageSize);
  const pageItems = buildPageNumbers(page, totalPages);

  return (
    <Flex
      as="nav"
      aria-label="Paginação de registros"
      mt={5}
      pt={4}
      borderTop="1px solid"
      borderColor="whiteAlpha.100"
      direction={{ base: "column", md: "row" }}
      justify="space-between"
      align="center"
      gap={3}
    >
      <HStack spacing={3} wrap="wrap" justify="center">
        <Text fontSize="xs" color="gray.400" aria-live="polite">
          Mostrando <strong>{startItem}</strong>–<strong>{endItem}</strong> de{" "}
          <strong>{total}</strong> registro(s)
        </Text>

        <FormControl w="auto" display="flex" alignItems="center">
          <FormLabel htmlFor={pageSizeId} srOnly>
            Itens por página
          </FormLabel>
          <Select
            id={pageSizeId}
            size="xs"
            borderRadius="md"
            bg={COLORS.background}
            borderColor="#2D3748"
            color="gray.200"
            w="110px"
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
          >
            <option value={12} style={{ color: "black" }}>
              12 / página
            </option>
            <option value={24} style={{ color: "black" }}>
              24 / página
            </option>
            <option value={48} style={{ color: "black" }}>
              48 / página
            </option>
          </Select>
        </FormControl>
      </HStack>

      {totalPages > 1 && (
        <HStack spacing={1.5} wrap="wrap" justify="center">
          <Button
            size="xs"
            variant="outline"
            borderColor="#2D3748"
            color="gray.200"
            leftIcon={<MdChevronLeft size={16} />}
            isDisabled={page <= 1 || isLoading}
            _hover={{ bg: "whiteAlpha.100", color: "white" }}
            onClick={() => onPageChange(page - 1)}
          >
            Anterior
          </Button>

          {pageItems.map((item, idx) =>
            item === "ellipsis" ? (
              <Text
                key={`ellipsis-${idx}`}
                px={1.5}
                color="gray.500"
                fontSize="xs"
                aria-hidden="true"
              >
                …
              </Text>
            ) : (
              <Button
                key={item}
                size="xs"
                minW="28px"
                aria-label={`Ir para página ${item}`}
                aria-current={item === page ? "page" : undefined}
                bg={item === page ? COLORS.primary : "transparent"}
                color={item === page ? "white" : "gray.300"}
                border="1px solid"
                borderColor={item === page ? COLORS.primary : "#2D3748"}
                isDisabled={isLoading}
                _hover={{
                  bg: item === page ? COLORS.primaryDark : "whiteAlpha.100",
                  color: "white",
                }}
                onClick={() => onPageChange(item)}
              >
                {item}
              </Button>
            ),
          )}

          <Button
            size="xs"
            variant="outline"
            borderColor="#2D3748"
            color="gray.200"
            rightIcon={<MdChevronRight size={16} />}
            isDisabled={page >= totalPages || isLoading}
            _hover={{ bg: "whiteAlpha.100", color: "white" }}
            onClick={() => onPageChange(page + 1)}
          >
            Próxima
          </Button>
        </HStack>
      )}
    </Flex>
  );
}

export function Settings() {
  const isAdmin = isUserAdmin();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const searchInputId = useId();
  const farmFilterSelectId = useId();
  const cancelDeleteRef = useRef<HTMLButtonElement>(null);
  const panelTopRef = useRef<HTMLDivElement>(null);

  // Resumo leve para os cards de topo e dropdown de fazendas
  const [summary, setSummary] = useState<AdminSettingsSummary>({
    total_farms: 0,
    empty_farms: 0,
    total_probes: 0,
    total_manual_probes: 0,
    total_manual_mm: 0,
    farm_options: [],
  });
  const [summaryLoading, setSummaryLoading] = useState(true);

  // Estado de navegação e filtros
  const rawTabParam = searchParams.get("tab") as TabSlug | null;
  const initialTabIndex =
    rawTabParam && TAB_SLUGS.includes(rawTabParam)
      ? TAB_SLUGS.indexOf(rawTabParam)
      : 0;

  const [tabIndex, setTabIndex] = useState<number>(initialTabIndex);
  const [viewMode, setViewMode] = useState<ViewMode>("grid");

  // Busca com debounce (300ms) para não disparar requisições a cada tecla
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedFarmFilter, setSelectedFarmFilter] = useState<string>("all");

  // Paginação por aba (carrega apenas a página atual da aba aberta)
  const [pageSize, setPageSize] = useState<number>(12);
  const [farmsPage, setFarmsPage] = useState<number>(1);
  const [probesPage, setProbesPage] = useState<number>(1);
  const [pinsPage, setPinsPage] = useState<number>(1);

  // Dados paginados da página atual de cada aba
  const [farmsData, setFarmsData] = useState<{
    items: AdminFarmItem[];
    total: number;
    totalPages: number;
  }>({ items: [], total: 0, totalPages: 1 });

  const [probesData, setProbesData] = useState<{
    items: AdminProbeItem[];
    total: number;
    totalPages: number;
  }>({ items: [], total: 0, totalPages: 1 });

  const [pinsData, setPinsData] = useState<{
    items: AdminManualProbeItem[];
    total: number;
    totalPages: number;
  }>({ items: [], total: 0, totalPages: 1 });

  const [tabLoading, setTabLoading] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  // Modais
  const farmModal = useDisclosure();
  const probeModal = useDisclosure();
  const manualProbeModal = useDisclosure();
  const rangeModal = useDisclosure();
  const deleteDialog = useDisclosure();

  const [selectedFarm, setSelectedFarm] = useState<Farm | null>(null);
  const [preselectedFarmIdForProbe, setPreselectedFarmIdForProbe] = useState<
    number | null
  >(null);
  const [selectedProbe, setSelectedProbe] = useState<Probe | null>(null);
  const [probeForRanges, setProbeForRanges] = useState<AdminProbeItem | null>(
    null,
  );
  const [selectedManualProbe, setSelectedManualProbe] =
    useState<ManualProbe | null>(null);
  const [manualProbeToDelete, setManualProbeToDelete] =
    useState<AdminManualProbeItem | null>(null);
  const [isDeletingPin, setIsDeletingPin] = useState(false);

  // Debounce da busca
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setFarmsPage(1);
      setProbesPage(1);
      setPinsPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Carrega resumo leve (COUNTs + lista enxuta de nomes de fazendas)
  const loadSummary = useCallback(async () => {
    try {
      const data = await getAdminSettingsSummary();
      setSummary(data);
    } catch (error) {
      console.error("Erro ao carregar resumo administrativo:", error);
    } finally {
      setSummaryLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAdmin) {
      loadSummary();
    }
  }, [isAdmin, loadSummary, refreshTick]);

  const activeTabSlug = TAB_SLUGS[tabIndex] || "fazendas";

  // Carrega APENAS a página atual da aba ativa (sob demanda)
  useEffect(() => {
    if (!isAdmin) return;

    let cancelled = false;
    const fetchCurrentTabPage = async () => {
      setTabLoading(true);
      try {
        if (activeTabSlug === "fazendas") {
          const res = await getPaginatedFarms({
            page: farmsPage,
            page_size: pageSize,
            search: debouncedSearch || undefined,
            occupancy: "all",
          });
          if (!cancelled) {
            setFarmsData({
              items: res.items,
              total: res.total,
              totalPages: res.total_pages,
            });
            if (res.page !== farmsPage) setFarmsPage(res.page);
          }
        } else if (activeTabSlug === "sondas") {
          const res = await getPaginatedProbes({
            page: probesPage,
            page_size: pageSize,
            search: debouncedSearch || undefined,
            farm_id:
              selectedFarmFilter !== "all" ? selectedFarmFilter : undefined,
          });
          if (!cancelled) {
            setProbesData({
              items: res.items,
              total: res.total,
              totalPages: res.total_pages,
            });
            if (res.page !== probesPage) setProbesPage(res.page);
          }
        } else if (activeTabSlug === "pins") {
          const res = await getPaginatedManualProbes({
            page: pinsPage,
            page_size: pageSize,
            search: debouncedSearch || undefined,
            farm_id:
              selectedFarmFilter !== "all" ? selectedFarmFilter : undefined,
          });
          if (!cancelled) {
            setPinsData({
              items: res.items,
              total: res.total,
              totalPages: res.total_pages,
            });
            if (res.page !== pinsPage) setPinsPage(res.page);
          }
        }
      } catch (error) {
        if (!cancelled) {
          console.error(error);
          toast({
            title: "Erro ao carregar página de dados",
            status: "error",
            duration: 3500,
            isClosable: true,
          });
        }
      } finally {
        if (!cancelled) setTabLoading(false);
      }
    };

    fetchCurrentTabPage();
    return () => {
      cancelled = true;
    };
  }, [
    isAdmin,
    activeTabSlug,
    farmsPage,
    probesPage,
    pinsPage,
    pageSize,
    debouncedSearch,
    selectedFarmFilter,
    refreshTick,
    toast,
  ]);

  const handleTabChange = useCallback(
    (index: number) => {
      setTabIndex(index);
      const slug = TAB_SLUGS[index] || "fazendas";
      setSearchParams({ tab: slug }, { replace: true });
    },
    [setSearchParams],
  );

  if (!isAdmin) return <Navigate to="/" replace />;

  const triggerRefresh = () => {
    setRefreshTick((prev) => prev + 1);
  };

  const scrollToPanelTop = () => {
    panelTopRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
    });
  };

  const hasActiveFilters =
    searchInput.trim() !== "" || selectedFarmFilter !== "all";

  const clearAllFilters = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setSelectedFarmFilter("all");
    setFarmsPage(1);
    setProbesPage(1);
    setPinsPage(1);
  };

  // Navegação cruzada (1 clique entre Fazenda -> Sondas / Pins)
  const jumpToFarmProbes = (farmId: number) => {
    setSelectedFarmFilter(String(farmId));
    setSearchInput("");
    setDebouncedSearch("");
    setProbesPage(1);
    handleTabChange(1);
  };

  const jumpToFarmPins = (farmId: number) => {
    setSelectedFarmFilter(String(farmId));
    setSearchInput("");
    setDebouncedSearch("");
    setPinsPage(1);
    handleTabChange(2);
  };

  // Ações de modais
  const handleCreateFarm = () => {
    setSelectedFarm(null);
    farmModal.onOpen();
  };

  const handleEditFarm = (farm: AdminFarmItem) => {
    setSelectedFarm({
      id: farm.id,
      name: farm.name,
      location: farm.location,
      user_id: farm.user_id,
    });
    farmModal.onOpen();
  };

  const closeFarmModal = () => {
    setSelectedFarm(null);
    farmModal.onClose();
  };

  const handleCreateProbe = (farmId?: number) => {
    setSelectedProbe(null);
    setPreselectedFarmIdForProbe(farmId ?? null);
    probeModal.onOpen();
  };

  const handleEditProbe = (item: AdminProbeItem) => {
    setPreselectedFarmIdForProbe(null);
    setSelectedProbe({
      id: item.id,
      esn: item.esn,
      name: item.name,
      location: item.location,
      farm_id: item.farm_id,
      latitude: item.latitude,
      longitude: item.longitude,
      cultura: item.cultura,
      data_plantio: item.data_plantio,
      potencia_cv: item.potencia_cv,
      config_moisture_v1: item.config_moisture_v1,
      config_moisture_v2: item.config_moisture_v2,
      config_moisture_v3: item.config_moisture_v3,
      config_gradient_intensity: item.config_gradient_intensity,
      status: item.computed_status,
      last_communication: item.latest_timestamp || "",
      readings: [],
    });
    probeModal.onOpen();
  };

  const closeProbeModal = () => {
    setSelectedProbe(null);
    setPreselectedFarmIdForProbe(null);
    probeModal.onClose();
  };

  const handleOpenMoistureRanges = (probe: AdminProbeItem) => {
    setProbeForRanges(probe);
    rangeModal.onOpen();
  };

  const handleSaveMoistureRanges = async (ranges: RangeSettings) => {
    if (!probeForRanges) return;
    try {
      await updateDeviceConfig(probeForRanges.esn, ranges);
      toast({
        title: "Zonas de umidade atualizadas",
        description: `Limites V1 (${ranges.v1}%), V2 (${ranges.v2}%) e V3 (${ranges.v3}%) salvos para ${probeForRanges.name || probeForRanges.esn}.`,
        status: "success",
        duration: 3500,
        isClosable: true,
      });
      triggerRefresh();
    } catch (err) {
      console.error(err);
      toast({
        title: "Erro ao salvar zonas de umidade",
        status: "error",
        duration: 4000,
        isClosable: true,
      });
    }
  };

  const handleEditManualProbe = (item: AdminManualProbeItem) => {
    setSelectedManualProbe({
      id: item.id,
      farm_id: item.farm_id,
      name: item.name,
      latitude: item.latitude,
      longitude: item.longitude,
      irrigation_value_mm: item.irrigation_value_mm,
      cultura: item.cultura,
      data_plantio: item.data_plantio,
      potencia_cv: item.potencia_cv,
      created_at: item.created_at,
      updated_at: item.updated_at,
    });
    manualProbeModal.onOpen();
  };

  const closeManualProbeModal = () => {
    setSelectedManualProbe(null);
    manualProbeModal.onClose();
  };

  const requestDeleteManualProbe = (probe: AdminManualProbeItem) => {
    setManualProbeToDelete(probe);
    deleteDialog.onOpen();
  };

  const confirmDeleteManualProbe = async () => {
    if (!manualProbeToDelete) return;
    try {
      setIsDeletingPin(true);
      await deleteManualProbe(manualProbeToDelete.id);
      toast({
        title: "Pin Manual excluído",
        description: `"${manualProbeToDelete.name}" foi removido com sucesso.`,
        status: "success",
        duration: 3000,
        isClosable: true,
      });
      deleteDialog.onClose();
      setManualProbeToDelete(null);
      triggerRefresh();
    } catch (error) {
      console.error("Erro ao excluir Pin Manual:", error);
      toast({
        title: "Erro ao excluir Pin Manual",
        status: "error",
        duration: 3000,
        isClosable: true,
      });
    } finally {
      setIsDeletingPin(false);
    }
  };

  const handleCopyEsn = async (esn: string) => {
    try {
      await navigator.clipboard.writeText(esn);
      toast({
        title: "ESN copiado",
        description: esn,
        status: "info",
        duration: 2000,
      });
    } catch {
      toast({
        title: `ESN: ${esn}`,
        status: "info",
        duration: 3000,
      });
    }
  };

  const tabButtonStyles = {
    position: "relative" as const,
    minW: 0,
    w: "100%",
    justifyContent: "center",
    px: { base: 1, sm: 4 },
    py: { base: 2.5, md: 3 },
    color: "gray.400",
    bg: "transparent",
    border: "none",
    borderRadius: "lg",
    fontWeight: "semibold",
    fontSize: { base: "11px", sm: "sm" },
    whiteSpace: "nowrap" as const,
    transition: "color 0.15s ease, background-color 0.15s ease",
    _hover: {
      color: "white",
      bg: "whiteAlpha.100",
    },
    _focusVisible: {
      outline: "2px solid #53a6ea",
      outlineOffset: "-2px",
    },
    _selected: {
      color: "white",
      bg: "rgba(48, 132, 201, 0.14)",
      _after: {
        content: '""',
        position: "absolute",
        left: { base: "6px", sm: "12px" },
        right: { base: "6px", sm: "12px" },
        bottom: "0px",
        borderBottom: "3px solid #53a6ea",
        borderRadius: "full",
      },
    },
  };

  return (
    <Box
      minH="100vh"
      bg={COLORS.background}
      p={{ base: 4, md: 8 }}
      pb={{ base: "96px", md: 10 }}
    >
      <Container maxW="container.xl" p={0}>
        {/* CABEÇALHO E AÇÕES RÁPIDAS */}
        <Flex
          as="header"
          direction={{ base: "column", lg: "row" }}
          justify="space-between"
          align={{ base: "flex-start", lg: "center" }}
          gap={4}
          mb={5}
        >
          <Box>
            <HStack spacing={3} mb={1} wrap="wrap">
              <Heading as="h1" color={COLORS.textPrimary} size="lg">
                Central de Configurações
              </Heading>
              <Badge
                bg="rgba(48, 132, 201, 0.18)"
                color="#63b3ed"
                border="1px solid rgba(99, 179, 237, 0.35)"
                px={2.5}
                py={0.5}
                borderRadius="full"
                fontSize="xs"
                textTransform="uppercase"
                letterSpacing="wider"
              >
                Admin
              </Badge>
            </HStack>
            <Text color={COLORS.textSecondary} fontSize="sm">
              Gerenciamento otimizado e paginado de fazendas, sondas satelitais e pins manuais.
            </Text>
          </Box>

          <HStack spacing={2} wrap="wrap" w={{ base: "100%", lg: "auto" }}>
            <Tooltip label="Atualizar página atual" hasArrow>
              <IconButton
                aria-label="Atualizar dados da página atual"
                icon={<MdRefresh size={18} />}
                variant="outline"
                borderColor="#2D3748"
                color="gray.300"
                isLoading={tabLoading && !summaryLoading}
                _hover={{ bg: "whiteAlpha.100", color: "white" }}
                onClick={triggerRefresh}
                size={{ base: "sm", md: "md" }}
              />
            </Tooltip>
            <Button
              leftIcon={<MdAdd />}
              variant="outline"
              borderColor={COLORS.primary}
              color="white"
              _hover={{ bg: "rgba(48, 132, 201, 0.18)" }}
              onClick={handleCreateFarm}
              size={{ base: "sm", md: "md" }}
            >
              Nova Fazenda
            </Button>
            <Button
              leftIcon={<MdSensors />}
              bg={COLORS.primary}
              color="white"
              _hover={{ bg: COLORS.primaryDark }}
              onClick={() => handleCreateProbe()}
              size={{ base: "sm", md: "md" }}
            >
              Vincular Sonda
            </Button>
          </HStack>
        </Flex>

        {/* CARDS RESUMO LADO A LADO NO CELULAR E DESKTOP */}
        <SimpleGrid columns={3} spacing={{ base: 2, md: 3.5 }} mb={{ base: 4, md: 6 }}>
          {/* KPI 1: Fazendas */}
          <Box
            as="button"
            type="button"
            textAlign="left"
            onClick={() => {
              clearAllFilters();
              handleTabChange(0);
            }}
            bg={
              activeTabSlug === "fazendas"
                ? "rgba(48, 132, 201, 0.14)"
                : COLORS.surface
            }
            border="1px solid"
            borderColor={
              activeTabSlug === "fazendas" ? COLORS.primary : "#232D3F"
            }
            borderRadius="xl"
            p={{ base: 2.5, md: 4 }}
            transition="all 0.18s ease"
            _hover={{
              borderColor: COLORS.primary,
              transform: "translateY(-1px)",
            }}
            _focusVisible={{
              outline: "2px solid #53a6ea",
              outlineOffset: "2px",
            }}
          >
            <Flex justify="space-between" align="center" mb={{ base: 1, md: 2 }} gap={1}>
              <Text fontSize={{ base: "11px", md: "xs" }} color="gray.400" fontWeight="medium" noOfLines={1}>
                Fazendas
              </Text>
              <Flex
                w={{ base: "22px", md: "30px" }}
                h={{ base: "22px", md: "30px" }}
                borderRadius={{ base: "md", md: "lg" }}
                bg="rgba(48, 132, 201, 0.18)"
                align="center"
                justify="center"
                flexShrink={0}
              >
                <Icon as={MdAgriculture} color="blue.300" boxSize={{ base: 3.5, md: 4 }} />
              </Flex>
            </Flex>
            <Text
              fontSize={{ base: "xl", md: "2xl" }}
              fontWeight="bold"
              color="white"
              lineHeight="1.1"
            >
              {summaryLoading ? "…" : summary.total_farms}
            </Text>
            <Text
              fontSize="xs"
              color="gray.500"
              mt={1}
              noOfLines={1}
              display={{ base: "none", sm: "block" }}
            >
              {summary.empty_farms > 0
                ? `${summary.empty_farms} sem dispositivos`
                : "Propriedades cadastradas"}
            </Text>
          </Box>

          {/* KPI 2: Sondas Satelitais */}
          <Box
            as="button"
            type="button"
            textAlign="left"
            onClick={() => {
              clearAllFilters();
              handleTabChange(1);
            }}
            bg={
              activeTabSlug === "sondas"
                ? "rgba(48, 132, 201, 0.14)"
                : COLORS.surface
            }
            border="1px solid"
            borderColor={
              activeTabSlug === "sondas" ? COLORS.primary : "#232D3F"
            }
            borderRadius="xl"
            p={{ base: 2.5, md: 4 }}
            transition="all 0.18s ease"
            _hover={{
              borderColor: COLORS.primary,
              transform: "translateY(-1px)",
            }}
            _focusVisible={{
              outline: "2px solid #53a6ea",
              outlineOffset: "2px",
            }}
          >
            <Flex justify="space-between" align="center" mb={{ base: 1, md: 2 }} gap={1}>
              <Text fontSize={{ base: "11px", md: "xs" }} color="gray.400" fontWeight="medium" noOfLines={1}>
                Sondas<Text as="span" display={{ base: "none", md: "inline" }}> Satelitais</Text>
              </Text>
              <Flex
                w={{ base: "22px", md: "30px" }}
                h={{ base: "22px", md: "30px" }}
                borderRadius={{ base: "md", md: "lg" }}
                bg="rgba(34, 197, 94, 0.16)"
                align="center"
                justify="center"
                flexShrink={0}
              >
                <Icon as={MdSensors} color="green.300" boxSize={{ base: 3.5, md: 4 }} />
              </Flex>
            </Flex>
            <Text
              fontSize={{ base: "xl", md: "2xl" }}
              fontWeight="bold"
              color="white"
              lineHeight="1.1"
            >
              {summaryLoading ? "…" : summary.total_probes}
            </Text>
            <Text
              fontSize="xs"
              color="gray.500"
              mt={1}
              noOfLines={1}
              display={{ base: "none", sm: "block" }}
            >
              Carregadas por página
            </Text>
          </Box>

          {/* KPI 3: Pins Manuais */}
          <Box
            as="button"
            type="button"
            textAlign="left"
            onClick={() => {
              clearAllFilters();
              handleTabChange(2);
            }}
            bg={
              activeTabSlug === "pins"
                ? "rgba(48, 132, 201, 0.14)"
                : COLORS.surface
            }
            border="1px solid"
            borderColor={
              activeTabSlug === "pins" ? COLORS.primary : "#232D3F"
            }
            borderRadius="xl"
            p={{ base: 2.5, md: 4 }}
            transition="all 0.18s ease"
            _hover={{
              borderColor: COLORS.primary,
              transform: "translateY(-1px)",
            }}
            _focusVisible={{
              outline: "2px solid #53a6ea",
              outlineOffset: "2px",
            }}
          >
            <Flex justify="space-between" align="center" mb={{ base: 1, md: 2 }} gap={1}>
              <Text fontSize={{ base: "11px", md: "xs" }} color="gray.400" fontWeight="medium" noOfLines={1}>
                Pins<Text as="span" display={{ base: "none", md: "inline" }}> Manuais</Text>
              </Text>
              <Flex
                w={{ base: "22px", md: "30px" }}
                h={{ base: "22px", md: "30px" }}
                borderRadius={{ base: "md", md: "lg" }}
                bg="rgba(6, 182, 212, 0.18)"
                align="center"
                justify="center"
                flexShrink={0}
              >
                <Icon as={MdWaterDrop} color="cyan.300" boxSize={{ base: 3.5, md: 4 }} />
              </Flex>
            </Flex>
            <Text
              fontSize={{ base: "xl", md: "2xl" }}
              fontWeight="bold"
              color="white"
              lineHeight="1.1"
            >
              {summaryLoading ? "…" : summary.total_manual_probes}
            </Text>
            <Text
              fontSize="xs"
              color="gray.500"
              mt={1}
              noOfLines={1}
              display={{ base: "none", sm: "block" }}
            >
              {summary.total_manual_mm.toFixed(0)} mm acumulados
            </Text>
          </Box>
        </SimpleGrid>

        {/* Âncora para scroll suave ao paginar */}
        <Box ref={panelTopRef} />

        {/* NAVEGAÇÃO POR ABAS (SEM SCROLL LATERAL, 3 COLUNAS LADO A LADO) */}
        <Tabs
          index={tabIndex}
          onChange={handleTabChange}
          variant="unstyled"
          isLazy
        >
          <TabList
            aria-label="Seções de configurações administrativas"
            display="grid"
            gridTemplateColumns="repeat(3, minmax(0, 1fr))"
            bg={COLORS.surface}
            p={1}
            borderRadius="xl"
            border="1px solid #232D3F"
            overflow="hidden"
            gap={{ base: 1, sm: 1.5 }}
            mb={3}
          >
            <Tab sx={tabButtonStyles}>
              <HStack spacing={{ base: 1, sm: 2 }} justify="center">
                <Icon
                  as={MdAgriculture}
                  aria-hidden="true"
                  display={{ base: "none", sm: "inline-block" }}
                />
                <span>Fazendas</span>
                <Badge
                  borderRadius="full"
                  px={{ base: 1.5, sm: 2 }}
                  bg="whiteAlpha.200"
                  color="gray.200"
                  fontSize={{ base: "10px", sm: "xs" }}
                >
                  {summary.total_farms}
                </Badge>
              </HStack>
            </Tab>
            <Tab sx={tabButtonStyles}>
              <HStack spacing={{ base: 1, sm: 2 }} justify="center">
                <Icon
                  as={MdSensors}
                  aria-hidden="true"
                  display={{ base: "none", sm: "inline-block" }}
                />
                <span>Sondas</span>
                <Badge
                  borderRadius="full"
                  px={{ base: 1.5, sm: 2 }}
                  bg="whiteAlpha.200"
                  color="gray.200"
                  fontSize={{ base: "10px", sm: "xs" }}
                >
                  {summary.total_probes}
                </Badge>
              </HStack>
            </Tab>
            <Tab sx={tabButtonStyles}>
              <HStack spacing={{ base: 1, sm: 2 }} justify="center">
                <Icon
                  as={MdWaterDrop}
                  aria-hidden="true"
                  display={{ base: "none", sm: "inline-block" }}
                />
                <span>Pins Manuais</span>
                <Badge
                  borderRadius="full"
                  px={{ base: 1.5, sm: 2 }}
                  bg="whiteAlpha.200"
                  color="gray.200"
                  fontSize={{ base: "10px", sm: "xs" }}
                >
                  {summary.total_manual_probes}
                </Badge>
              </HStack>
            </Tab>
          </TabList>

          {/* BARRA COMPACTA DE BUSCA + BOTÃO GRADE/LISTA NA MESMA LINHA */}
          <Box
            bg={COLORS.surface}
            border="1px solid #232D3F"
            borderRadius="xl"
            p={{ base: 2.5, md: 3.5 }}
            mb={4}
          >
            <Flex
              direction={{ base: "column", md: "row" }}
              gap={2.5}
              align="stretch"
            >
              {/* Linha principal: Campo de Busca + Alternador Grade/Lista lado a lado */}
              <HStack spacing={2} flex="1">
                <FormControl flex="1">
                  <FormLabel htmlFor={searchInputId} srOnly>
                    Buscar registros na aba atual
                  </FormLabel>
                  <InputGroup size="sm">
                    <InputLeftElement pointerEvents="none" h="36px">
                      <Icon as={MdSearch} color="gray.400" boxSize={4} />
                    </InputLeftElement>
                    <Input
                      id={searchInputId}
                      h="36px"
                      borderRadius="lg"
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      placeholder={
                        activeTabSlug === "fazendas"
                          ? "Buscar fazenda, cidade/UF ou proprietário..."
                          : activeTabSlug === "sondas"
                            ? "Buscar sonda, ESN, fazenda ou cultura..."
                            : "Buscar pin, fazenda ou cultura..."
                      }
                      bg={COLORS.background}
                      border="1px solid #2D3748"
                      color="white"
                      _placeholder={{ color: "gray.500" }}
                      _focusVisible={{
                        borderColor: "#53a6ea",
                        boxShadow: "0 0 0 1px #53a6ea",
                      }}
                    />
                    {searchInput && (
                      <InputRightElement h="36px">
                        <IconButton
                          aria-label="Limpar busca"
                          icon={<MdClose />}
                          size="xs"
                          variant="ghost"
                          color="gray.400"
                          _hover={{ color: "white", bg: "whiteAlpha.200" }}
                          onClick={() => setSearchInput("")}
                        />
                      </InputRightElement>
                    )}
                  </InputGroup>
                </FormControl>

                <ButtonGroup
                  size="sm"
                  isAttached
                  variant="outline"
                  aria-label="Modo de exibição"
                  flexShrink={0}
                >
                  <Tooltip label="Visualização em grade" hasArrow>
                    <IconButton
                      aria-label="Exibir em grade"
                      aria-pressed={viewMode === "grid"}
                      icon={<MdGridView size={17} />}
                      h="36px"
                      minW="36px"
                      borderColor="#2D3748"
                      bg={viewMode === "grid" ? COLORS.primary : "transparent"}
                      color="white"
                      _hover={{
                        bg:
                          viewMode === "grid"
                            ? COLORS.primaryDark
                            : "whiteAlpha.100",
                      }}
                      onClick={() => setViewMode("grid")}
                    />
                  </Tooltip>
                  <Tooltip label="Visualização em lista" hasArrow>
                    <IconButton
                      aria-label="Exibir em lista"
                      aria-pressed={viewMode === "table"}
                      icon={<MdViewList size={17} />}
                      h="36px"
                      minW="36px"
                      borderColor="#2D3748"
                      bg={viewMode === "table" ? COLORS.primary : "transparent"}
                      color="white"
                      _hover={{
                        bg:
                          viewMode === "table"
                            ? COLORS.primaryDark
                            : "whiteAlpha.100",
                      }}
                      onClick={() => setViewMode("table")}
                    />
                  </Tooltip>
                </ButtonGroup>
              </HStack>

              {/* Filtro de fazenda (exibido apenas em Sondas e Pins Manuais) */}
              {(activeTabSlug === "sondas" || activeTabSlug === "pins") && (
                <HStack spacing={2} w={{ base: "100%", md: "auto" }}>
                  <FormControl w={{ base: "100%", md: "230px" }}>
                    <FormLabel htmlFor={farmFilterSelectId} srOnly>
                      Filtrar por fazenda
                    </FormLabel>
                    <Select
                      id={farmFilterSelectId}
                      h="36px"
                      borderRadius="lg"
                      value={selectedFarmFilter}
                      onChange={(e) => {
                        setSelectedFarmFilter(e.target.value);
                        setProbesPage(1);
                        setPinsPage(1);
                      }}
                      bg={COLORS.background}
                      border="1px solid #2D3748"
                      color="white"
                      size="sm"
                    >
                      <option value="all" style={{ color: "black" }}>
                        Todas as fazendas
                      </option>
                      <option value="unassigned" style={{ color: "black" }}>
                        Sem fazenda vinculada
                      </option>
                      {summary.farm_options.map((f) => (
                        <option
                          key={f.id}
                          value={String(f.id)}
                          style={{ color: "black" }}
                        >
                          {f.name}
                        </option>
                      ))}
                    </Select>
                  </FormControl>

                  {hasActiveFilters && (
                    <IconButton
                      aria-label="Limpar filtros"
                      icon={<MdFilterAltOff size={16} />}
                      h="36px"
                      minW="36px"
                      size="sm"
                      variant="outline"
                      borderColor="#2D3748"
                      color="blue.300"
                      _hover={{ bg: "whiteAlpha.100", color: "white" }}
                      onClick={clearAllFilters}
                    />
                  )}
                </HStack>
              )}
            </Flex>
          </Box>

          <TabPanels>
            {/* =========================================================
                ABA 1: FAZENDAS (PAGINADA NO BACKEND)
               ========================================================= */}
            <TabPanel p={0}>
              <Box
                bg={COLORS.surface}
                border="1px solid #232D3F"
                borderRadius="xl"
                p={{ base: 3, md: 5 }}
                position="relative"
              >
                <VisuallyHidden as="h2">Lista de Fazendas</VisuallyHidden>

                {tabLoading && farmsData.items.length === 0 ? (
                  <Flex justify="center" align="center" py={14}>
                    <Spinner size="lg" color={COLORS.primary} />
                  </Flex>
                ) : farmsData.items.length === 0 ? (
                  <VStack py={10} spacing={3}>
                    <Text color="gray.400" fontSize="sm">
                      Nenhuma fazenda encontrada com os filtros atuais.
                    </Text>
                    {hasActiveFilters && (
                      <Button
                        size="sm"
                        variant="outline"
                        borderColor="#2D3748"
                        color="gray.200"
                        onClick={clearAllFilters}
                      >
                        Limpar filtros
                      </Button>
                    )}
                  </VStack>
                ) : (
                  <Box
                    opacity={tabLoading ? 0.6 : 1}
                    transition="opacity 0.15s ease"
                  >
                    {viewMode === "grid" ? (
                      <SimpleGrid
                        columns={{ base: 1, md: 2, lg: 3 }}
                        spacing={4}
                      >
                        {farmsData.items.map((farm) => (
                          <Box
                            key={farm.id}
                            bg="rgba(255,255,255,0.02)"
                            p={5}
                            borderRadius="xl"
                            border="1px solid"
                            borderColor="#263145"
                            transition="border-color 0.18s ease"
                            _hover={{ borderColor: "#3B82F6" }}
                            display="flex"
                            flexDirection="column"
                            justifyContent="space-between"
                          >
                            <Box>
                              <Flex
                                justify="space-between"
                                align="flex-start"
                                mb={4}
                                gap={2}
                              >
                                <HStack spacing={3} minW={0}>
                                  <Flex
                                    w="36px"
                                    h="36px"
                                    borderRadius="lg"
                                    bg="rgba(48, 132, 201, 0.2)"
                                    align="center"
                                    justify="center"
                                    flexShrink={0}
                                  >
                                    <Icon
                                      as={MdAgriculture}
                                      color="blue.300"
                                      boxSize={5}
                                    />
                                  </Flex>
                                  <Box minW={0}>
                                    <Text
                                      fontWeight="bold"
                                      color="white"
                                      lineHeight="1.25"
                                      noOfLines={1}
                                    >
                                      {farm.name}
                                    </Text>
                                    <Text fontSize="xs" color="gray.500">
                                      ID #{farm.id}
                                    </Text>
                                  </Box>
                                </HStack>

                                <HStack spacing={1} flexShrink={0}>
                                  <Tooltip
                                    label="Abrir monitoramento desta fazenda"
                                    hasArrow
                                  >
                                    <IconButton
                                      aria-label={`Abrir monitoramento da fazenda ${farm.name}`}
                                      icon={<MdOpenInNew />}
                                      size="sm"
                                      variant="ghost"
                                      color="gray.400"
                                      _hover={{
                                        color: "white",
                                        bg: "whiteAlpha.100",
                                      }}
                                      onClick={() =>
                                        navigate(`/probes?farmId=${farm.id}`)
                                      }
                                    />
                                  </Tooltip>
                                  <Tooltip label="Editar fazenda" hasArrow>
                                    <IconButton
                                      aria-label={`Editar fazenda ${farm.name}`}
                                      icon={<MdEdit />}
                                      size="sm"
                                      colorScheme="blue"
                                      variant="ghost"
                                      onClick={() => handleEditFarm(farm)}
                                    />
                                  </Tooltip>
                                </HStack>
                              </Flex>

                              <VStack align="stretch" spacing={2.5} mb={4}>
                                <HStack justify="space-between">
                                  <HStack spacing={1.5}>
                                    <Icon
                                      as={MdLocationOn}
                                      color="gray.500"
                                      fontSize="sm"
                                    />
                                    <Text fontSize="xs" color="gray.400">
                                      Localização
                                    </Text>
                                  </HStack>
                                  <Text
                                    fontSize="sm"
                                    color="gray.200"
                                    textAlign="right"
                                    noOfLines={1}
                                  >
                                    {farm.location || "-"}
                                  </Text>
                                </HStack>

                                <HStack justify="space-between">
                                  <HStack spacing={1.5}>
                                    <Icon
                                      as={MdPeople}
                                      color="gray.500"
                                      fontSize="sm"
                                    />
                                    <Text fontSize="xs" color="gray.400">
                                      Proprietário
                                    </Text>
                                  </HStack>
                                  <Badge
                                    colorScheme="blue"
                                    variant="subtle"
                                    borderRadius="full"
                                    px={2.5}
                                    textTransform="none"
                                    maxW="180px"
                                    overflow="hidden"
                                    textOverflow="ellipsis"
                                  >
                                    {farm.owner_name}
                                  </Badge>
                                </HStack>
                              </VStack>
                            </Box>

                            <Flex
                              pt={3}
                              borderTop="1px solid"
                              borderColor="whiteAlpha.100"
                              justify="space-between"
                              align="center"
                              gap={2}
                              wrap="wrap"
                            >
                              <HStack spacing={2}>
                                <Button
                                  size="xs"
                                  variant="ghost"
                                  bg="whiteAlpha.100"
                                  color={
                                    farm.probe_count > 0
                                      ? "blue.200"
                                      : "gray.500"
                                  }
                                  leftIcon={<MdSensors />}
                                  _hover={{
                                    bg: "rgba(48, 132, 201, 0.25)",
                                    color: "white",
                                  }}
                                  onClick={() => jumpToFarmProbes(farm.id)}
                                >
                                  {farm.probe_count} Sonda(s)
                                </Button>
                                {farm.manual_probe_count > 0 && (
                                  <Button
                                    size="xs"
                                    variant="ghost"
                                    bg="whiteAlpha.100"
                                    color="cyan.200"
                                    leftIcon={<MdWaterDrop />}
                                    _hover={{
                                      bg: "rgba(6, 182, 212, 0.25)",
                                      color: "white",
                                    }}
                                    onClick={() => jumpToFarmPins(farm.id)}
                                  >
                                    {farm.manual_probe_count} Pin(s)
                                  </Button>
                                )}
                              </HStack>

                              <Button
                                size="xs"
                                variant="outline"
                                borderColor="#2D3748"
                                color="gray.300"
                                leftIcon={<MdAdd />}
                                _hover={{
                                  borderColor: COLORS.primary,
                                  color: "white",
                                }}
                                onClick={() => handleCreateProbe(farm.id)}
                              >
                                Sonda
                              </Button>
                            </Flex>
                          </Box>
                        ))}
                      </SimpleGrid>
                    ) : (
                      <TableContainer>
                        <Table variant="simple" size="sm">
                          <TableCaption srOnly>
                            Tabela paginada de fazendas cadastradas
                          </TableCaption>
                          <Thead>
                            <Tr>
                              <Th scope="col" color="gray.400" borderColor="#232D3F">
                                Fazenda
                              </Th>
                              <Th scope="col" color="gray.400" borderColor="#232D3F">
                                Localização
                              </Th>
                              <Th scope="col" color="gray.400" borderColor="#232D3F">
                                Proprietário
                              </Th>
                              <Th scope="col" color="gray.400" borderColor="#232D3F">
                                Dispositivos
                              </Th>
                              <Th
                                scope="col"
                                color="gray.400"
                                borderColor="#232D3F"
                                isNumeric
                              >
                                Ações
                              </Th>
                            </Tr>
                          </Thead>
                          <Tbody>
                            {farmsData.items.map((farm) => (
                              <Tr
                                key={farm.id}
                                _hover={{ bg: "whiteAlpha.50" }}
                              >
                                <Td borderColor="#1E293B" py={3}>
                                  <Text
                                    color="white"
                                    fontWeight="semibold"
                                    fontSize="sm"
                                  >
                                    {farm.name}
                                  </Text>
                                  <Text fontSize="xs" color="gray.500">
                                    ID #{farm.id}
                                  </Text>
                                </Td>
                                <Td borderColor="#1E293B" color="gray.300">
                                  {farm.location || "-"}
                                </Td>
                                <Td borderColor="#1E293B">
                                  <Badge
                                    colorScheme="blue"
                                    variant="subtle"
                                    borderRadius="full"
                                    px={2.5}
                                    textTransform="none"
                                  >
                                    {farm.owner_name}
                                  </Badge>
                                </Td>
                                <Td borderColor="#1E293B">
                                  <HStack spacing={2}>
                                    <Button
                                      size="xs"
                                      variant="ghost"
                                      bg="whiteAlpha.100"
                                      color="blue.200"
                                      onClick={() => jumpToFarmProbes(farm.id)}
                                    >
                                      {farm.probe_count} sondas
                                    </Button>
                                    {farm.manual_probe_count > 0 && (
                                      <Button
                                        size="xs"
                                        variant="ghost"
                                        bg="whiteAlpha.100"
                                        color="cyan.200"
                                        onClick={() => jumpToFarmPins(farm.id)}
                                      >
                                        {farm.manual_probe_count} pins
                                      </Button>
                                    )}
                                  </HStack>
                                </Td>
                                <Td borderColor="#1E293B" isNumeric>
                                  <HStack spacing={1} justify="flex-end">
                                    <Tooltip
                                      label="Vincular sonda nesta fazenda"
                                      hasArrow
                                    >
                                      <IconButton
                                        aria-label={`Vincular sonda na fazenda ${farm.name}`}
                                        icon={<MdAdd />}
                                        size="sm"
                                        variant="ghost"
                                        color="gray.300"
                                        onClick={() =>
                                          handleCreateProbe(farm.id)
                                        }
                                      />
                                    </Tooltip>
                                    <Tooltip
                                      label="Ver monitoramento da fazenda"
                                      hasArrow
                                    >
                                      <IconButton
                                        aria-label={`Abrir monitoramento da fazenda ${farm.name}`}
                                        icon={<MdOpenInNew />}
                                        size="sm"
                                        variant="ghost"
                                        color="gray.300"
                                        onClick={() =>
                                          navigate(`/probes?farmId=${farm.id}`)
                                        }
                                      />
                                    </Tooltip>
                                    <Tooltip label="Editar fazenda" hasArrow>
                                      <IconButton
                                        aria-label={`Editar fazenda ${farm.name}`}
                                        icon={<MdEdit />}
                                        size="sm"
                                        colorScheme="blue"
                                        variant="ghost"
                                        onClick={() => handleEditFarm(farm)}
                                      />
                                    </Tooltip>
                                  </HStack>
                                </Td>
                              </Tr>
                            ))}
                          </Tbody>
                        </Table>
                      </TableContainer>
                    )}

                    <PaginationBar
                      page={farmsPage}
                      pageSize={pageSize}
                      total={farmsData.total}
                      totalPages={farmsData.totalPages}
                      isLoading={tabLoading}
                      onPageChange={(next) => {
                        setFarmsPage(next);
                        scrollToPanelTop();
                      }}
                      onPageSizeChange={(nextSize) => {
                        setPageSize(nextSize);
                        setFarmsPage(1);
                      }}
                    />
                  </Box>
                )}
              </Box>
            </TabPanel>

            {/* =========================================================
                ABA 2: SONDAS SATELITAIS (PAGINADA NO BACKEND)
               ========================================================= */}
            <TabPanel p={0}>
              <Box
                bg={COLORS.surface}
                border="1px solid #232D3F"
                borderRadius="xl"
                p={{ base: 3, md: 5 }}
              >
                <VisuallyHidden as="h2">
                  Lista de Sondas Satelitais
                </VisuallyHidden>

                {tabLoading && probesData.items.length === 0 ? (
                  <Flex justify="center" align="center" py={14}>
                    <Spinner size="lg" color={COLORS.primary} />
                  </Flex>
                ) : probesData.items.length === 0 ? (
                  <VStack py={10} spacing={3}>
                    <Text color="gray.400" fontSize="sm">
                      Nenhuma sonda encontrada com os filtros selecionados.
                    </Text>
                    {hasActiveFilters && (
                      <Button
                        size="sm"
                        variant="outline"
                        borderColor="#2D3748"
                        color="gray.200"
                        onClick={clearAllFilters}
                      >
                        Limpar filtros
                      </Button>
                    )}
                  </VStack>
                ) : (
                  <Box
                    opacity={tabLoading ? 0.6 : 1}
                    transition="opacity 0.15s ease"
                  >
                    {viewMode === "grid" ? (
                      <SimpleGrid
                        columns={{ base: 1, md: 2, lg: 3 }}
                        spacing={4}
                      >
                        {probesData.items.map((probe) => {
                          const statusMeta = getStatusMeta(
                            probe.computed_status,
                          );
                          const v1 = probe.config_moisture_v1 ?? 30;
                          const v2 = probe.config_moisture_v2 ?? 45;
                          const v3 = probe.config_moisture_v3 ?? 60;

                          return (
                            <Box
                              key={probe.esn}
                              bg="rgba(255,255,255,0.02)"
                              p={5}
                              borderRadius="xl"
                              border="1px solid"
                              borderColor="#263145"
                              transition="border-color 0.18s ease"
                              _hover={{ borderColor: "#3B82F6" }}
                              display="flex"
                              flexDirection="column"
                              justifyContent="space-between"
                            >
                              <Box>
                                <Flex
                                  justify="space-between"
                                  align="flex-start"
                                  mb={3.5}
                                  gap={2}
                                >
                                  <HStack spacing={3} minW={0}>
                                    <Flex
                                      w="36px"
                                      h="36px"
                                      borderRadius="lg"
                                      bg="rgba(48, 132, 201, 0.16)"
                                      align="center"
                                      justify="center"
                                      flexShrink={0}
                                    >
                                      <Icon
                                        as={MdSensors}
                                        color={COLORS.primary}
                                        boxSize={5}
                                      />
                                    </Flex>
                                    <Box minW={0}>
                                      <Text
                                        fontWeight="bold"
                                        color="white"
                                        lineHeight="1.25"
                                        noOfLines={1}
                                      >
                                        {probe.name || `Sonda ${probe.esn}`}
                                      </Text>
                                      <HStack spacing={1} mt={0.5}>
                                        <Text
                                          fontSize="xs"
                                          color="gray.400"
                                          fontFamily="monospace"
                                        >
                                          {probe.esn}
                                        </Text>
                                        <Tooltip label="Copiar ESN" hasArrow>
                                          <IconButton
                                            aria-label={`Copiar ESN ${probe.esn}`}
                                            icon={<MdContentCopy size={12} />}
                                            size="xs"
                                            variant="ghost"
                                            color="gray.500"
                                            minW="22px"
                                            h="22px"
                                            _hover={{
                                              color: "white",
                                              bg: "whiteAlpha.200",
                                            }}
                                            onClick={() =>
                                              handleCopyEsn(probe.esn)
                                            }
                                          />
                                        </Tooltip>
                                      </HStack>
                                    </Box>
                                  </HStack>

                                  <Badge
                                    colorScheme={statusMeta.scheme}
                                    variant="solid"
                                    borderRadius="full"
                                    px={2.5}
                                    py={0.5}
                                    fontSize="11px"
                                    flexShrink={0}
                                  >
                                    {statusMeta.label}
                                  </Badge>
                                </Flex>

                                <VStack align="stretch" spacing={2} mb={4}>
                                  <HStack justify="space-between">
                                    <Text fontSize="xs" color="gray.400">
                                      Fazenda
                                    </Text>
                                    {probe.farm_id ? (
                                      <Button
                                        variant="link"
                                        size="xs"
                                        color="blue.300"
                                        fontWeight="medium"
                                        onClick={() => {
                                          setSelectedFarmFilter(
                                            String(probe.farm_id),
                                          );
                                          setProbesPage(1);
                                        }}
                                      >
                                        {probe.farm_name}
                                      </Button>
                                    ) : (
                                      <Badge
                                        colorScheme="orange"
                                        variant="subtle"
                                        fontSize="10px"
                                      >
                                        Não vinculada
                                      </Badge>
                                    )}
                                  </HStack>

                                  <HStack justify="space-between">
                                    <Text fontSize="xs" color="gray.400">
                                      Última Umidade
                                    </Text>
                                    <Text
                                      fontSize="xs"
                                      color="white"
                                      fontWeight="semibold"
                                    >
                                      {probe.latest_moisture_pct != null
                                        ? `${Number(probe.latest_moisture_pct).toFixed(1)}% (${probe.latest_depth_cm ?? "-"}cm)`
                                        : "-"}
                                    </Text>
                                  </HStack>

                                  <HStack justify="space-between">
                                    <Text fontSize="xs" color="gray.400">
                                      Zonas (V1 / V2 / V3)
                                    </Text>
                                    <Text
                                      fontSize="xs"
                                      color="gray.300"
                                      fontFamily="monospace"
                                    >
                                      {v1}% / {v2}% / {v3}%
                                    </Text>
                                  </HStack>

                                  <HStack justify="space-between">
                                    <Text fontSize="xs" color="gray.400">
                                      Cultura · Últ. Sinal
                                    </Text>
                                    <Text
                                      fontSize="xs"
                                      color="gray.300"
                                      noOfLines={1}
                                    >
                                      {probe.cultura || "-"} ·{" "}
                                      {formatShortDateTime(
                                        probe.latest_timestamp,
                                      )}
                                    </Text>
                                  </HStack>
                                </VStack>
                              </Box>

                              <Flex
                                pt={3}
                                borderTop="1px solid"
                                borderColor="whiteAlpha.100"
                                justify="space-between"
                                align="center"
                                gap={2}
                              >
                                <Button
                                  size="xs"
                                  variant="ghost"
                                  bg="whiteAlpha.100"
                                  color="gray.200"
                                  leftIcon={<MdOpenInNew />}
                                  _hover={{
                                    bg: "rgba(48, 132, 201, 0.25)",
                                    color: "white",
                                  }}
                                  onClick={() =>
                                    navigate(`/dashboard?probeId=${probe.id}`)
                                  }
                                >
                                  Gráficos
                                </Button>

                                <HStack spacing={1}>
                                  <Tooltip
                                    label="Ajustar limites de umidade (V1/V2/V3)"
                                    hasArrow
                                  >
                                    <IconButton
                                      aria-label={`Configurar zonas de umidade da sonda ${probe.name || probe.esn}`}
                                      icon={<MdTune />}
                                      size="sm"
                                      variant="ghost"
                                      color="cyan.300"
                                      _hover={{ bg: "whiteAlpha.100" }}
                                      onClick={() =>
                                        handleOpenMoistureRanges(probe)
                                      }
                                    />
                                  </Tooltip>
                                  <Tooltip
                                    label="Editar cadastro e vínculo da sonda"
                                    hasArrow
                                  >
                                    <IconButton
                                      aria-label={`Editar sonda ${probe.name || probe.esn}`}
                                      icon={<MdEdit />}
                                      size="sm"
                                      colorScheme="blue"
                                      variant="ghost"
                                      onClick={() => handleEditProbe(probe)}
                                    />
                                  </Tooltip>
                                </HStack>
                              </Flex>
                            </Box>
                          );
                        })}
                      </SimpleGrid>
                    ) : (
                      <TableContainer>
                        <Table variant="simple" size="sm">
                          <TableCaption srOnly>
                            Tabela paginada de sondas satelitais
                          </TableCaption>
                          <Thead>
                            <Tr>
                              <Th scope="col" color="gray.400" borderColor="#232D3F">
                                Sonda / ESN
                              </Th>
                              <Th scope="col" color="gray.400" borderColor="#232D3F">
                                Fazenda
                              </Th>
                              <Th scope="col" color="gray.400" borderColor="#232D3F">
                                Status & Umidade
                              </Th>
                              <Th scope="col" color="gray.400" borderColor="#232D3F">
                                Limites (V1/V2/V3)
                              </Th>
                              <Th scope="col" color="gray.400" borderColor="#232D3F">
                                Última Leitura
                              </Th>
                              <Th
                                scope="col"
                                color="gray.400"
                                borderColor="#232D3F"
                                isNumeric
                              >
                                Ações
                              </Th>
                            </Tr>
                          </Thead>
                          <Tbody>
                            {probesData.items.map((probe) => {
                              const statusMeta = getStatusMeta(
                                probe.computed_status,
                              );
                              return (
                                <Tr
                                  key={probe.esn}
                                  _hover={{ bg: "whiteAlpha.50" }}
                                >
                                  <Td borderColor="#1E293B" py={3}>
                                    <Text
                                      color="white"
                                      fontWeight="semibold"
                                      fontSize="sm"
                                    >
                                      {probe.name || `Sonda ${probe.esn}`}
                                    </Text>
                                    <HStack spacing={1}>
                                      <Text
                                        fontSize="xs"
                                        color="gray.400"
                                        fontFamily="monospace"
                                      >
                                        {probe.esn}
                                      </Text>
                                      <IconButton
                                        aria-label={`Copiar ESN ${probe.esn}`}
                                        icon={<MdContentCopy size={11} />}
                                        size="xs"
                                        variant="ghost"
                                        color="gray.500"
                                        minW="20px"
                                        h="20px"
                                        onClick={() =>
                                          handleCopyEsn(probe.esn)
                                        }
                                      />
                                    </HStack>
                                  </Td>
                                  <Td borderColor="#1E293B" color="gray.300">
                                    {probe.farm_id ? (
                                      <VStack align="start" spacing={0}>
                                        <Text fontSize="sm" color="white">
                                          {probe.farm_name}
                                        </Text>
                                        {probe.cultura && (
                                          <Text fontSize="xs" color="gray.500">
                                            {probe.cultura}
                                          </Text>
                                        )}
                                      </VStack>
                                    ) : (
                                      <Badge
                                        colorScheme="orange"
                                        variant="subtle"
                                      >
                                        Sem fazenda
                                      </Badge>
                                    )}
                                  </Td>
                                  <Td borderColor="#1E293B">
                                    <HStack spacing={2}>
                                      <Badge
                                        colorScheme={statusMeta.scheme}
                                        variant="solid"
                                        borderRadius="full"
                                        px={2.5}
                                      >
                                        {statusMeta.label}
                                      </Badge>
                                      {probe.latest_moisture_pct != null && (
                                        <Text fontSize="xs" color="gray.300">
                                          {Number(
                                            probe.latest_moisture_pct,
                                          ).toFixed(1)}
                                          %
                                        </Text>
                                      )}
                                    </HStack>
                                  </Td>
                                  <Td
                                    borderColor="#1E293B"
                                    color="gray.300"
                                    fontFamily="monospace"
                                    fontSize="xs"
                                  >
                                    {probe.config_moisture_v1 ?? 30}% /{" "}
                                    {probe.config_moisture_v2 ?? 45}% /{" "}
                                    {probe.config_moisture_v3 ?? 60}%
                                  </Td>
                                  <Td
                                    borderColor="#1E293B"
                                    color="gray.400"
                                    fontSize="xs"
                                  >
                                    {formatShortDateTime(probe.latest_timestamp)}
                                  </Td>
                                  <Td borderColor="#1E293B" isNumeric>
                                    <HStack spacing={1} justify="flex-end">
                                      <Tooltip
                                        label="Abrir gráficos da sonda"
                                        hasArrow
                                      >
                                        <IconButton
                                          aria-label={`Abrir gráficos da sonda ${probe.name || probe.esn}`}
                                          icon={<MdOpenInNew />}
                                          size="sm"
                                          variant="ghost"
                                          color="gray.300"
                                          onClick={() =>
                                            navigate(
                                              `/dashboard?probeId=${probe.id}`,
                                            )
                                          }
                                        />
                                      </Tooltip>
                                      <Tooltip
                                        label="Ajustar zonas V1/V2/V3"
                                        hasArrow
                                      >
                                        <IconButton
                                          aria-label={`Configurar zonas de umidade da sonda ${probe.name || probe.esn}`}
                                          icon={<MdTune />}
                                          size="sm"
                                          variant="ghost"
                                          color="cyan.300"
                                          onClick={() =>
                                            handleOpenMoistureRanges(probe)
                                          }
                                        />
                                      </Tooltip>
                                      <Tooltip label="Editar sonda" hasArrow>
                                        <IconButton
                                          aria-label={`Editar sonda ${probe.name || probe.esn}`}
                                          icon={<MdEdit />}
                                          size="sm"
                                          colorScheme="blue"
                                          variant="ghost"
                                          onClick={() => handleEditProbe(probe)}
                                        />
                                      </Tooltip>
                                    </HStack>
                                  </Td>
                                </Tr>
                              );
                            })}
                          </Tbody>
                        </Table>
                      </TableContainer>
                    )}

                    <PaginationBar
                      page={probesPage}
                      pageSize={pageSize}
                      total={probesData.total}
                      totalPages={probesData.totalPages}
                      isLoading={tabLoading}
                      onPageChange={(next) => {
                        setProbesPage(next);
                        scrollToPanelTop();
                      }}
                      onPageSizeChange={(nextSize) => {
                        setPageSize(nextSize);
                        setProbesPage(1);
                      }}
                    />
                  </Box>
                )}
              </Box>
            </TabPanel>

            {/* =========================================================
                ABA 3: PINS MANUAIS (PAGINADA NO BACKEND)
               ========================================================= */}
            <TabPanel p={0}>
              <Box
                bg={COLORS.surface}
                border="1px solid #232D3F"
                borderRadius="xl"
                p={{ base: 3, md: 5 }}
              >
                <VisuallyHidden as="h2">Lista de Pins Manuais</VisuallyHidden>

                {tabLoading && pinsData.items.length === 0 ? (
                  <Flex justify="center" align="center" py={14}>
                    <Spinner size="lg" color={COLORS.primary} />
                  </Flex>
                ) : pinsData.items.length === 0 ? (
                  <VStack py={10} spacing={3}>
                    <Text color="gray.400" fontSize="sm">
                      Nenhum Pin Manual encontrado.
                    </Text>
                    {hasActiveFilters && (
                      <Button
                        size="sm"
                        variant="outline"
                        borderColor="#2D3748"
                        color="gray.200"
                        onClick={clearAllFilters}
                      >
                        Limpar filtros
                      </Button>
                    )}
                  </VStack>
                ) : (
                  <Box
                    opacity={tabLoading ? 0.6 : 1}
                    transition="opacity 0.15s ease"
                  >
                    {viewMode === "grid" ? (
                      <SimpleGrid
                        columns={{ base: 1, md: 2, lg: 3 }}
                        spacing={4}
                      >
                        {pinsData.items.map((probe) => {
                          const theme = getManualProbeTheme(
                            probe.irrigation_value_mm,
                          );
                          return (
                            <Box
                              key={probe.id}
                              bg="rgba(255,255,255,0.02)"
                              p={5}
                              borderRadius="xl"
                              border="1px solid"
                              borderColor="#263145"
                              transition="border-color 0.18s ease"
                              _hover={{ borderColor: "#3B82F6" }}
                              display="flex"
                              flexDirection="column"
                              justifyContent="space-between"
                            >
                              <Box>
                                <Flex
                                  justify="space-between"
                                  align="flex-start"
                                  mb={4}
                                >
                                  <HStack spacing={3} minW={0}>
                                    <Flex
                                      w="36px"
                                      h="36px"
                                      borderRadius="lg"
                                      bg={theme.bg}
                                      align="center"
                                      justify="center"
                                      flexShrink={0}
                                    >
                                      <Icon
                                        as={MdWaterDrop}
                                        color={theme.icon}
                                        boxSize={5}
                                      />
                                    </Flex>
                                    <Box minW={0}>
                                      <Text
                                        fontWeight="bold"
                                        color="white"
                                        lineHeight="1.25"
                                        noOfLines={1}
                                      >
                                        {probe.name}
                                      </Text>
                                      <Text fontSize="xs" color="gray.500">
                                        {probe.cultura
                                          ? `${probe.cultura} · Pin #${probe.id}`
                                          : `Pin Manual #${probe.id}`}
                                      </Text>
                                    </Box>
                                  </HStack>

                                  <Badge
                                    colorScheme="cyan"
                                    variant="subtle"
                                    borderRadius="full"
                                    px={2.5}
                                  >
                                    {(probe.irrigation_value_mm || 0).toFixed(1)}{" "}
                                    mm
                                  </Badge>
                                </Flex>

                                <VStack align="stretch" spacing={2} mb={4}>
                                  <HStack justify="space-between">
                                    <Text fontSize="xs" color="gray.400">
                                      Fazenda
                                    </Text>
                                    <Text
                                      fontSize="xs"
                                      color="white"
                                      noOfLines={1}
                                    >
                                      {probe.farm_name}
                                    </Text>
                                  </HStack>
                                  <HStack justify="space-between">
                                    <Text fontSize="xs" color="gray.400">
                                      Coordenadas
                                    </Text>
                                    <Text
                                      fontSize="xs"
                                      color="gray.400"
                                      fontFamily="monospace"
                                    >
                                      {probe.latitude.toFixed(4)},{" "}
                                      {probe.longitude.toFixed(4)}
                                    </Text>
                                  </HStack>
                                </VStack>
                              </Box>

                              <Flex
                                pt={3}
                                borderTop="1px solid"
                                borderColor="whiteAlpha.100"
                                justify="space-between"
                                align="center"
                              >
                                <Button
                                  size="xs"
                                  variant="ghost"
                                  bg="whiteAlpha.100"
                                  color="gray.200"
                                  leftIcon={<MdOpenInNew />}
                                  _hover={{
                                    bg: "rgba(48, 132, 201, 0.25)",
                                    color: "white",
                                  }}
                                  onClick={() =>
                                    navigate(
                                      `/dashboard?probeId=manual_${probe.id}`,
                                    )
                                  }
                                >
                                  Abrir no Mapa
                                </Button>

                                <HStack spacing={1}>
                                  <Tooltip
                                    label="Editar Pin e parâmetros FAO-56"
                                    hasArrow
                                  >
                                    <IconButton
                                      aria-label={`Editar pin manual ${probe.name}`}
                                      icon={<MdEdit />}
                                      size="sm"
                                      colorScheme="blue"
                                      variant="ghost"
                                      onClick={() =>
                                        handleEditManualProbe(probe)
                                      }
                                    />
                                  </Tooltip>
                                  <Tooltip label="Excluir Pin Manual" hasArrow>
                                    <IconButton
                                      aria-label={`Excluir pin manual ${probe.name}`}
                                      icon={<MdDelete />}
                                      size="sm"
                                      colorScheme="red"
                                      variant="ghost"
                                      onClick={() =>
                                        requestDeleteManualProbe(probe)
                                      }
                                    />
                                  </Tooltip>
                                </HStack>
                              </Flex>
                            </Box>
                          );
                        })}
                      </SimpleGrid>
                    ) : (
                      <TableContainer>
                        <Table variant="simple" size="sm">
                          <TableCaption srOnly>
                            Tabela paginada de pins manuais de irrigação
                          </TableCaption>
                          <Thead>
                            <Tr>
                              <Th scope="col" color="gray.400" borderColor="#232D3F">
                                Nome do Pin
                              </Th>
                              <Th scope="col" color="gray.400" borderColor="#232D3F">
                                Fazenda
                              </Th>
                              <Th scope="col" color="gray.400" borderColor="#232D3F">
                                Cultura
                              </Th>
                              <Th
                                scope="col"
                                color="gray.400"
                                borderColor="#232D3F"
                                isNumeric
                              >
                                Acumulado (mm)
                              </Th>
                              <Th
                                scope="col"
                                color="gray.400"
                                borderColor="#232D3F"
                                isNumeric
                              >
                                Ações
                              </Th>
                            </Tr>
                          </Thead>
                          <Tbody>
                            {pinsData.items.map((probe) => (
                              <Tr
                                key={probe.id}
                                _hover={{ bg: "whiteAlpha.50" }}
                              >
                                <Td borderColor="#1E293B" py={3}>
                                  <Text
                                    color="white"
                                    fontWeight="semibold"
                                    fontSize="sm"
                                  >
                                    {probe.name}
                                  </Text>
                                  <Text
                                    fontSize="xs"
                                    color="gray.500"
                                    fontFamily="monospace"
                                  >
                                    {probe.latitude.toFixed(4)},{" "}
                                    {probe.longitude.toFixed(4)}
                                  </Text>
                                </Td>
                                <Td borderColor="#1E293B" color="gray.300">
                                  {probe.farm_name}
                                </Td>
                                <Td borderColor="#1E293B" color="gray.300">
                                  {probe.cultura || "-"}
                                </Td>
                                <Td
                                  borderColor="#1E293B"
                                  isNumeric
                                  color="cyan.300"
                                  fontWeight="bold"
                                >
                                  {(probe.irrigation_value_mm || 0).toFixed(1)}{" "}
                                  mm
                                </Td>
                                <Td borderColor="#1E293B" isNumeric>
                                  <HStack spacing={1} justify="flex-end">
                                    <IconButton
                                      aria-label={`Abrir no mapa pin manual ${probe.name}`}
                                      icon={<MdOpenInNew />}
                                      size="sm"
                                      variant="ghost"
                                      color="gray.300"
                                      onClick={() =>
                                        navigate(
                                          `/dashboard?probeId=manual_${probe.id}`,
                                        )
                                      }
                                    />
                                    <IconButton
                                      aria-label={`Editar pin manual ${probe.name}`}
                                      icon={<MdEdit />}
                                      size="sm"
                                      colorScheme="blue"
                                      variant="ghost"
                                      onClick={() =>
                                        handleEditManualProbe(probe)
                                      }
                                    />
                                    <IconButton
                                      aria-label={`Excluir pin manual ${probe.name}`}
                                      icon={<MdDelete />}
                                      size="sm"
                                      colorScheme="red"
                                      variant="ghost"
                                      onClick={() =>
                                        requestDeleteManualProbe(probe)
                                      }
                                    />
                                  </HStack>
                                </Td>
                              </Tr>
                            ))}
                          </Tbody>
                        </Table>
                      </TableContainer>
                    )}

                    <PaginationBar
                      page={pinsPage}
                      pageSize={pageSize}
                      total={pinsData.total}
                      totalPages={pinsData.totalPages}
                      isLoading={tabLoading}
                      onPageChange={(next) => {
                        setPinsPage(next);
                        scrollToPanelTop();
                      }}
                      onPageSizeChange={(nextSize) => {
                        setPageSize(nextSize);
                        setPinsPage(1);
                      }}
                    />
                  </Box>
                )}
              </Box>
            </TabPanel>
          </TabPanels>
        </Tabs>

        {/* MODAIS DE EDIÇÃO E CRIAÇÃO */}
        <CreateFarmModal
          isOpen={farmModal.isOpen}
          onClose={closeFarmModal}
          onSuccess={triggerRefresh}
          initialData={selectedFarm}
        />

        <AddDeviceModal
          isOpen={probeModal.isOpen}
          onClose={closeProbeModal}
          onSuccess={triggerRefresh}
          farmId={preselectedFarmIdForProbe}
          initialData={selectedProbe}
        />

        <ManualProbeDetailsModal
          isOpen={manualProbeModal.isOpen}
          onClose={closeManualProbeModal}
          probe={selectedManualProbe}
          onUpdated={triggerRefresh}
        />

        <MoistureRangeModal
          isOpen={rangeModal.isOpen}
          onClose={() => {
            setProbeForRanges(null);
            rangeModal.onClose();
          }}
          initialRanges={{
            v1: probeForRanges?.config_moisture_v1 ?? 30,
            v2: probeForRanges?.config_moisture_v2 ?? 45,
            v3: probeForRanges?.config_moisture_v3 ?? 60,
            intensity: probeForRanges?.config_gradient_intensity ?? 50,
          }}
          onSave={handleSaveMoistureRanges}
        />

        {/* CONFIRMAÇÃO ACESSÍVEL DE EXCLUSÃO DE PIN MANUAL */}
        <AlertDialog
          isOpen={deleteDialog.isOpen}
          leastDestructiveRef={cancelDeleteRef}
          onClose={deleteDialog.onClose}
          isCentered
        >
          <AlertDialogOverlay backdropFilter="blur(4px)" bg="blackAlpha.700">
            <AlertDialogContent
              bg={COLORS.surface}
              border="1px solid #2D3748"
              color="white"
              mx={4}
            >
              <AlertDialogHeader fontSize="lg" fontWeight="bold">
                Excluir Pin Manual
              </AlertDialogHeader>

              <AlertDialogBody color="gray.300" fontSize="sm">
                Tem certeza que deseja remover o pin manual{" "}
                <strong>{manualProbeToDelete?.name}</strong>? Essa ação não
                poderá ser desfeita.
              </AlertDialogBody>

              <AlertDialogFooter gap={2}>
                <Button
                  ref={cancelDeleteRef}
                  variant="ghost"
                  color="gray.300"
                  _hover={{ bg: "whiteAlpha.100" }}
                  onClick={deleteDialog.onClose}
                >
                  Cancelar
                </Button>
                <Button
                  bg="#E53E3E"
                  color="white"
                  _hover={{ bg: "#C53030" }}
                  isLoading={isDeletingPin}
                  onClick={confirmDeleteManualProbe}
                >
                  Excluir Pin
                </Button>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialogOverlay>
        </AlertDialog>
      </Container>
    </Box>
  );
}
