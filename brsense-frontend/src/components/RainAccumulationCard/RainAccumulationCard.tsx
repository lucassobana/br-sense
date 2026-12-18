import { useState, useMemo, useEffect, useRef } from "react";
import {
  Box,
  Flex,
  Text,
  HStack,
  VStack,
  Button,
  Icon,
  Skeleton,
  Popover,
  PopoverTrigger,
  PopoverContent,
  PopoverArrow,
  PopoverBody,
  FormControl,
  FormLabel,
  Input,
  useDisclosure
} from "@chakra-ui/react";
import { motion, AnimatePresence } from "framer-motion";
import { MdWaterDrop, MdCalendarToday, MdDateRange } from "react-icons/md";
import { COLORS } from "../../colors/colors";
import { getDeviceHistory } from "../../services/api";

export type RainPeriod = "1h" | "24h" | "7d" | "15d" | "30d" | "Personalizado";

export interface RainReadingData {
  timestamp: string;
  rain_cm?: number | null;
}

interface RainAccumulationCardProps {
  readings?: RainReadingData[];
  statusCode?: string;
  isLoading?: boolean;
  cardTitle?: string;
  esn?: string;
}

const parseUtcTimestamp = (ts: string): Date => {
  const hasTz = ts.includes("Z") || /[+-]\d{2}:?\d{2}$/.test(ts);
  return new Date(hasTz ? ts : `${ts}Z`);
};

const parseLocalYmd = (ymd: string, endOfDay = false): Date => {
  const [year, month, day] = ymd.split("-").map(Number);
  if (!year || !month || !day) return new Date(ymd);
  return endOfDay
    ? new Date(year, month - 1, day, 23, 59, 59, 999)
    : new Date(year, month - 1, day, 0, 0, 0, 0);
};

const formatYmdBr = (ymd: string): string => {
  const parts = ymd.split("-");
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return ymd;
};

const LAST_RAIN_FORMATTER = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const FilterButton = ({
  label,
  value,
  currentPeriod,
  onSelect,
}: {
  label: string;
  value: RainPeriod;
  currentPeriod: RainPeriod;
  onSelect: (val: RainPeriod) => void;
}) => (
  <Button
    size="xs"
    height="26px"
    fontSize="11px"
    variant={currentPeriod === value ? "solid" : "ghost"}
    bg={currentPeriod === value ? COLORS.primaryDark : "transparent"}
    color={currentPeriod === value ? "white" : COLORS.primary}
    onClick={() => onSelect(value)}
    _hover={{ bg: currentPeriod === value ? COLORS.primaryDark : "white" }}
    borderRadius="md"
    px={2}
    flexShrink={0}
  >
    {label}
  </Button>
);

export function RainAccumulationCard({
  readings: initialReadings = [],
  isLoading: externalIsLoading = false,
  cardTitle = "Chuva Acumulada",
  esn,
}: RainAccumulationCardProps) {
  const [period, setPeriod] = useState<RainPeriod>("30d");
  const { isOpen, onOpen, onClose } = useDisclosure();
  const endDateRef = useRef<HTMLInputElement>(null);

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [tempStartDate, setTempStartDate] = useState('');
  const [tempEndDate, setTempEndDate] = useState('');

  const [fetchedReadings, setFetchedReadings] = useState<RainReadingData[]>([]);
  const [isFetching, setIsFetching] = useState(false);

  useEffect(() => {
    if (!esn) return;

    let cancelled = false;

    const fetchRainData = async () => {
      setIsFetching(true);
      try {
        let finalStart: string | undefined;
        let finalEnd: string | undefined;

        if (period === "Personalizado" && startDate && endDate) {
          finalStart = parseLocalYmd(startDate, false).toISOString();
          finalEnd = parseLocalYmd(endDate, true).toISOString();
        } else if (period !== "Personalizado") {
          const now = new Date();
          const target = new Date(now);
          switch (period) {
            case "1h": target.setHours(now.getHours() - 1); break;
            case "24h": target.setHours(now.getHours() - 24); break;
            case "7d": target.setDate(now.getDate() - 7); break;
            case "15d": target.setDate(now.getDate() - 15); break;
            case "30d": target.setDate(now.getDate() - 30); break;
          }
          finalStart = target.toISOString();
          finalEnd = now.toISOString();
        } else {
          if (!cancelled) setIsFetching(false);
          return;
        }

        const history = await getDeviceHistory(esn, {
          start_date: finalStart,
          end_date: finalEnd,
          limit: 500000,
        });

        if (cancelled) return;

        setFetchedReadings(
          history.map((r) => ({ timestamp: r.timestamp, rain_cm: r.rain_cm }))
        );
      } catch (error) {
        if (!cancelled) {
          console.error("Erro ao carregar dados de chuva", error);
        }
      } finally {
        if (!cancelled) {
          setIsFetching(false);
        }
      }
    };

    fetchRainData();

    return () => {
      cancelled = true;
    };
  }, [esn, period, startDate, endDate]);

  const activeReadings = esn ? fetchedReadings : initialReadings;
  const showLoading = esn ? isFetching : externalIsLoading;

  const handleApplyFilters = () => {
    setStartDate(tempStartDate);
    setEndDate(tempEndDate);
    setPeriod("Personalizado");
    onClose();
  };

  const { totalRain, lastRainDate } = useMemo(() => {
    if (!activeReadings || activeReadings.length === 0) {
      return { totalRain: 0, lastRainDate: null as Date | null };
    }

    let filteredReadings = activeReadings;

    if (period === "Personalizado" && startDate && endDate) {
      const sTime = parseLocalYmd(startDate, false).getTime();
      const eTime = parseLocalYmd(endDate, true).getTime();

      filteredReadings = activeReadings.filter((r) => {
        const t = parseUtcTimestamp(r.timestamp).getTime();
        return !isNaN(t) && t >= sTime && t <= eTime;
      });
    } else if (!esn && period !== "Personalizado") {
      // Quando não há busca própria por ESN, filtra localmente sobre initialReadings
      // usando timestamps UTC normalizados. Quando há ESN, o backend já retorna a janela
      // exata (inclusive fallback de sondas inativas, alinhado ao gráfico).
      const now = Date.now();
      const periodOffsets: Record<Exclude<RainPeriod, "Personalizado">, number> = {
        "1h": 60 * 60 * 1000,
        "24h": 24 * 60 * 60 * 1000,
        "7d": 7 * 24 * 60 * 60 * 1000,
        "15d": 15 * 24 * 60 * 60 * 1000,
        "30d": 30 * 24 * 60 * 60 * 1000,
      };

      const startTime = now - periodOffsets[period as Exclude<RainPeriod, "Personalizado">];

      filteredReadings = activeReadings.filter((r) => {
        const t = parseUtcTimestamp(r.timestamp).getTime();
        return !isNaN(t) && t >= startTime;
      });
    }

    let accRain = 0;
    let latestRainDate: Date | null = null;
    let latestRainTime = -Infinity;
    const processedTimestamps = new Set<string>();

    filteredReadings.forEach((reading) => {
      if (reading.rain_cm && reading.rain_cm > 0) {
        if (!processedTimestamps.has(reading.timestamp)) {
          accRain += Number(reading.rain_cm);
          processedTimestamps.add(reading.timestamp);
        }

        const parsedDate = parseUtcTimestamp(reading.timestamp);
        const tTime = parsedDate.getTime();
        if (!isNaN(tTime) && tTime > latestRainTime) {
          latestRainTime = tTime;
          latestRainDate = parsedDate;
        }
      }
    });

    return {
      totalRain: accRain,
      lastRainDate: latestRainDate,
    };
  }, [activeReadings, esn, period, startDate, endDate]);

  return (
    <Box
      bg={COLORS.surface}
      borderRadius="xl"
      border="1px solid"
      borderColor="whiteAlpha.200"
      p={{ base: 3, md: 5 }}
      boxShadow="md"
      w="100%"
      mb="20px"
    >
      <Flex
        justify="space-between"
        align={{ base: "flex-start", lg: "center" }}
        direction={{ base: "column", lg: "row" }}
        mb={5}
        gap={4}
      >
        <HStack spacing={3}>
          <Flex
            align="center"
            justify="center"
            w="38px"
            h="38px"
            bg="whiteAlpha.100"
            borderRadius="md"
          >
            <Icon as={MdWaterDrop} color={COLORS.primary} boxSize={5} />
          </Flex>
          <VStack align="start" spacing={0}>
            <HStack>
              <Text color="white" fontWeight="bold" fontSize={{ base: "sm", md: "md" }} noOfLines={1}>
                {cardTitle}
              </Text>
            </HStack>
            <Text color="gray.400" fontSize="xs">
              {period === "Personalizado" && startDate && endDate
                ? `${formatYmdBr(startDate)} até ${formatYmdBr(endDate)}`
                : "Acumulado do período"
              }
            </Text>
          </VStack>
        </HStack>

        <Flex
          bg={COLORS.background}
          p={1}
          borderRadius="md"
          gap={1}
          border="1px solid"
          borderColor="whiteAlpha.100"
          w={{ base: "100%", lg: "auto" }}
          overflowX="auto"
          align="center"
          sx={{
            "&::-webkit-scrollbar": { display: "none" },
            msOverflowStyle: "none",
            scrollbarWidth: "none",
          }}
        >
          <FilterButton label="1 Hora" value="1h" currentPeriod={period} onSelect={setPeriod} />
          <FilterButton label="24 Horas" value="24h" currentPeriod={period} onSelect={setPeriod} />
          <FilterButton label="7 Dias" value="7d" currentPeriod={period} onSelect={setPeriod} />
          <FilterButton label="15 Dias" value="15d" currentPeriod={period} onSelect={setPeriod} />
          <FilterButton label="30 Dias" value="30d" currentPeriod={period} onSelect={setPeriod} />

          <Popover placement="bottom-end" isLazy isOpen={isOpen} onOpen={onOpen} onClose={onClose} closeOnBlur={false}>
            <PopoverTrigger>
              <Button
                size="xs"
                height="26px"
                variant={period === "Personalizado" ? "solid" : "ghost"}
                colorScheme="blue"
                bg={period === "Personalizado" ? COLORS.primaryDark : "transparent"}
                color={period === "Personalizado" ? "white" : COLORS.primary}
                px={2}
                flexShrink={0}
                _hover={{ bg: period === "Personalizado" ? COLORS.primaryDark : "whiteAlpha.200" }}
              >
                <Icon as={MdDateRange} />
              </Button>
            </PopoverTrigger>
            <PopoverContent
              bg="gray.800"
              borderColor="gray.600"
              p={3}
              w={{ base: "280px", md: "auto" }}
              maxW="95vw"
              boxShadow="xl"
              zIndex={2000}
            >
              <PopoverArrow bg="gray.800" />
              <PopoverBody>
                <VStack spacing={3} align="stretch">
                  <FormControl>
                    <FormLabel fontSize="xs" color="gray.400" mb={1}>Data Inicial</FormLabel>
                    <Input
                        size="xs"
                        type="date"
                        value={tempStartDate}
                        onClick={(e) => {
                          try {
                            if ('showPicker' in HTMLInputElement.prototype) {
                              e.currentTarget.showPicker();
                            }
                          } catch (e) { console.debug(e); }
                        }}
                        onChange={(e) => {
                          setTempStartDate(e.target.value);
                          if (e.target.value && endDateRef.current) {
                            setTimeout(() => {
                              try {
                                if ('showPicker' in HTMLInputElement.prototype) {
                                  endDateRef.current?.showPicker();
                                } else {
                                  endDateRef.current?.focus();
                                }
                              } catch {
                                endDateRef.current?.focus();
                              }
                            }, 50);
                          }
                        }}
                        color="white"
                    />
                  </FormControl>
                  <FormControl>
                    <FormLabel fontSize="xs" color="gray.400" mb={1}>Data Final</FormLabel>
                    <Input
                        ref={endDateRef}
                        size="xs"
                        type="date"
                        value={tempEndDate}
                        onClick={(e) => {
                          try {
                            if ('showPicker' in HTMLInputElement.prototype) {
                              e.currentTarget.showPicker();
                            }
                          } catch (e) { console.debug(e); }
                        }}
                        onChange={(e) => setTempEndDate(e.target.value)}
                        color="white"
                    />
                  </FormControl>
                  <Button
                    size="xs"
                    colorScheme="blue"
                    onClick={handleApplyFilters}
                    isDisabled={!tempStartDate || !tempEndDate}
                  >
                    Aplicar filtros
                  </Button>
                </VStack>
              </PopoverBody>
            </PopoverContent>
          </Popover>
        </Flex>
      </Flex>

      <VStack align="start" spacing={1}>
        {showLoading ? (
          <Skeleton height="40px" width="120px" startColor="gray.700" endColor="gray.600" />
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={`${period}-${totalRain}`}
              initial={{ opacity: 0, x: -5 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 5 }}
              transition={{ duration: 0.2 }}
            >
              <HStack align="baseline" spacing={1.5}>
                <Text fontSize={{ base: "3xl", md: "4xl" }} fontWeight="black" color={COLORS.primary} lineHeight="1">
                  {totalRain.toFixed(1)}
                </Text>
                <Text fontSize="md" fontWeight="bold" color={COLORS.primary}>
                  mm
                </Text>
              </HStack>
            </motion.div>
          </AnimatePresence>
        )}

        <Box mt={1}>
          {showLoading ? (
            <Skeleton height="16px" width="180px" startColor="gray.700" endColor="gray.600" mt={2} />
          ) : lastRainDate ? (
            <HStack spacing={1.5} color="gray.400">
              <Icon as={MdCalendarToday} boxSize={3.5} />
              <Text fontSize="xs">Última chuva:</Text>
              <HStack spacing={1}>
                <Text fontSize="xs" color="white" fontWeight="medium">
                  {LAST_RAIN_FORMATTER.format(lastRainDate)}
                </Text>
              </HStack>
            </HStack>
          ) : (
            <HStack spacing={1.5} color="gray.500">
              <Icon as={MdCalendarToday} boxSize={3.5} />
              <Text fontSize="xs">Sem registo de chuva no período</Text>
            </HStack>
          )}
        </Box>
      </VStack>
    </Box>
  );
}
