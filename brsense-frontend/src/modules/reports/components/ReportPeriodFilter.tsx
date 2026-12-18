import {
  Button,
  FormControl,
  FormLabel,
  HStack,
  Icon,
  Input,
  Menu,
  MenuButton,
  MenuItem,
  MenuList,
  Popover,
  PopoverArrow,
  PopoverBody,
  PopoverContent,
  PopoverTrigger,
  useDisclosure,
  VStack,
} from "@chakra-ui/react";
import { useRef, useState } from "react";
import {
  MdArrowDropDown,
  MdClose,
  MdDateRange,
  MdFilterList,
} from "react-icons/md";
import { REPORT_PERIOD_OPTIONS } from "../constants";
import type { ReportTimeRange } from "../types";

export interface ReportPeriodFilterProps {
  selectedPeriod: ReportTimeRange;
  customStart: string;
  customEnd: string;
  onPeriodChange: (
    period: ReportTimeRange,
    startDate?: string,
    endDate?: string,
  ) => void;
}

/**
 * Seletor de datas padrão da plataforma BR Sense:
 * 7d, 15d, 30d, 60d, 90d, 120d + Calendário personalizado (sem 24h).
 */
export function ReportPeriodFilter({
  selectedPeriod,
  customStart,
  customEnd,
  onPeriodChange,
}: ReportPeriodFilterProps) {
  const { isOpen, onOpen, onClose } = useDisclosure();
  const [tempStart, setTempStart] = useState(customStart);
  const [tempEnd, setTempEnd] = useState(customEnd);
  const endDateRef = useRef<HTMLInputElement>(null);

  const isCustom = selectedPeriod === "Personalizado" && Boolean(customStart && customEnd);

  const handleOpenPopover = () => {
    setTempStart(customStart);
    setTempEnd(customEnd);
    onOpen();
  };

  const handleApply = () => {
    if (!tempStart || !tempEnd) return;
    if (tempStart > tempEnd) return;
    onPeriodChange("Personalizado", tempStart, tempEnd);
    onClose();
  };

  const handleClearCustom = () => {
    setTempStart("");
    setTempEnd("");
    onPeriodChange("30d");
  };

  return (
    <HStack spacing={2} flexWrap="wrap">
      {isCustom && (
        <Button
          size="sm"
          colorScheme="red"
          variant="outline"
          px={2}
          onClick={handleClearCustom}
          title="Limpar filtro de data"
          aria-label="Limpar filtro de data"
        >
          <Icon as={MdClose} />
        </Button>
      )}

      <Menu>
        <MenuButton
          as={Button}
          size="sm"
          colorScheme="blue"
          variant={isCustom ? "solid" : "outline"}
          leftIcon={<Icon as={MdFilterList} />}
          rightIcon={<Icon as={MdArrowDropDown} />}
        >
          {isCustom ? "Personalizado" : selectedPeriod}
        </MenuButton>
        <MenuList bg="#162136" borderColor="#2D3B55" zIndex={2000}>
          {REPORT_PERIOD_OPTIONS.map((opt) => (
            <MenuItem
              key={opt.value}
              bg={selectedPeriod === opt.value ? "#1E3A5F" : "#162136"}
              color="white"
              _hover={{ bg: "#1E3A5F" }}
              onClick={() => onPeriodChange(opt.value)}
            >
              {opt.label}
            </MenuItem>
          ))}
        </MenuList>
      </Menu>

      <Popover
        placement="bottom-end"
        isLazy
        isOpen={isOpen}
        onOpen={handleOpenPopover}
        onClose={onClose}
        closeOnBlur={false}
      >
        <PopoverTrigger>
          <Button
            size="sm"
            variant={isCustom ? "solid" : "outline"}
            colorScheme="blue"
            leftIcon={<Icon as={MdDateRange} />}
          >
            Calendário
          </Button>
        </PopoverTrigger>
        <PopoverContent
          bg="#162136"
          borderColor="#2D3B55"
          p={3}
          w="260px"
          boxShadow="xl"
          zIndex={2000}
        >
          <PopoverArrow bg="#162136" />
          <PopoverBody>
            <VStack spacing={3} align="stretch">
              <FormControl>
                <FormLabel fontSize="xs" color="gray.300" mb={1}>
                  Data Inicial
                </FormLabel>
                <Input
                  size="sm"
                  type="date"
                  value={tempStart}
                  max={tempEnd || undefined}
                  bg="#0A1226"
                  borderColor="#2D3B55"
                  color="white"
                  onClick={(e) => {
                    try {
                      if ("showPicker" in HTMLInputElement.prototype) {
                        e.currentTarget.showPicker();
                      }
                    } catch {
                      // ignora navegadores sem showPicker
                    }
                  }}
                  onChange={(e) => {
                    setTempStart(e.target.value);
                    if (e.target.value && endDateRef.current) {
                      setTimeout(() => {
                        try {
                          if ("showPicker" in HTMLInputElement.prototype) {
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
                />
              </FormControl>

              <FormControl>
                <FormLabel fontSize="xs" color="gray.300" mb={1}>
                  Data Final
                </FormLabel>
                <Input
                  ref={endDateRef}
                  size="sm"
                  type="date"
                  value={tempEnd}
                  min={tempStart || undefined}
                  bg="#0A1226"
                  borderColor="#2D3B55"
                  color="white"
                  onClick={(e) => {
                    try {
                      if ("showPicker" in HTMLInputElement.prototype) {
                        e.currentTarget.showPicker();
                      }
                    } catch {
                      // ignora navegadores sem showPicker
                    }
                  }}
                  onChange={(e) => setTempEnd(e.target.value)}
                />
              </FormControl>

              <Button
                size="sm"
                colorScheme="blue"
                onClick={handleApply}
                isDisabled={!tempStart || !tempEnd || tempStart > tempEnd}
              >
                Aplicar filtros
              </Button>
            </VStack>
          </PopoverBody>
        </PopoverContent>
      </Popover>
    </HStack>
  );
}
