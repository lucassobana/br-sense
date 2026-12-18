import React, { useState } from "react";
import { Box, Flex, HStack, Text, Tooltip } from "@chakra-ui/react";
import { Filter } from "lucide-react";
import { COLORS } from "../../colors/colors";

export interface ActiveProbesFilterButtonProps {
  isActive: boolean;
  onToggle: () => void;
  activeCount: number;
  totalCount: number;
  manualCount: number;
  genericProbeCount: number;
  /** "map" para overlay claro sobre o mapa; "dark" para barras sobre fundo escuro */
  variant?: "map" | "dark";
}

const formatHiddenBreakdown = (
  manualCount: number,
  genericProbeCount: number,
): string => {
  const parts: string[] = [];
  if (manualCount > 0) {
    parts.push(
      manualCount === 1 ? "1 pin manual" : `${manualCount} pins manuais`,
    );
  }
  if (genericProbeCount > 0) {
    parts.push(
      genericProbeCount === 1
        ? "1 sonda genérica"
        : `${genericProbeCount} sondas genéricas`,
    );
  }
  return parts.join(" e ");
};

const formatActiveProbes = (count: number): string =>
  count === 1 ? "1 sonda ativa" : `${count} sondas ativas`;

export const ActiveProbesFilterButton: React.FC<ActiveProbesFilterButtonProps> = ({
  isActive,
  onToggle,
  activeCount,
  totalCount,
  manualCount,
  genericProbeCount,
  variant = "map",
}) => {
  const [hasInteracted, setHasInteracted] = useState(false);
  const isDark = variant === "dark";
  const hiddenCount = manualCount + genericProbeCount;
  const hiddenBreakdown = formatHiddenBreakdown(manualCount, genericProbeCount);

  const tooltipLabel = isActive
    ? hiddenCount > 0
      ? `Exibindo apenas ${formatActiveProbes(activeCount)} (${hiddenBreakdown} ${hiddenCount === 1 ? "oculto" : "ocultos"}). Clique para mostrar todos.`
      : `Filtro ativo: exibindo apenas ${formatActiveProbes(activeCount)}. Clique para mostrar todos.`
    : hiddenCount > 0
      ? `Ocultar ${hiddenBreakdown} e exibir apenas ${formatActiveProbes(activeCount)} (ESN 0-50).`
      : `Exibir somente sondas ativas (padrão ESN 0-50, ocultando pins manuais e sondas genéricas).`;

  const liveAnnouncement = !hasInteracted
    ? ""
    : isActive
      ? `Filtro ativado: exibindo ${formatActiveProbes(activeCount)}.`
      : `Filtro desativado: exibindo todos os ${totalCount} ${totalCount === 1 ? "item" : "itens"}.`;

  const handleClick = () => {
    setHasInteracted(true);
    onToggle();
  };

  return (
    <>
      <Tooltip
        label={tooltipLabel}
        placement="bottom-start"
        hasArrow
        bg="gray.900"
        color="white"
        fontSize="xs"
        px={3}
        py={2}
        borderRadius="md"
        maxW="280px"
        openDelay={250}
      >
        <Box
          as="button"
          type="button"
          onClick={handleClick}
          aria-pressed={isActive}
          aria-label="Somente ativas: filtrar pins manuais e sondas fora do padrão ESN 0-50"
          display="inline-flex"
          alignItems="center"
          h={isDark ? "32px" : { base: "36px", md: "44px" }}
          minW="44px"
          px={isDark ? { base: 2, md: 2.5 } : { base: 2.5, md: 3 }}
          borderRadius="full"
          cursor="pointer"
          userSelect="none"
          bg={
            isActive
              ? COLORS.primaryDark
              : isDark
                ? "rgba(255, 255, 255, 0.06)"
                : "rgba(255, 255, 255, 0.95)"
          }
          bgGradient={
            isActive
              ? `linear(to-r, ${COLORS.primaryDark}, #1E70B8)`
              : undefined
          }
          color={isActive || isDark ? COLORS.textPrimary : "gray.700"}
          border="1px solid"
          borderColor={
            isActive
              ? "#4DA3EB"
              : isDark
                ? "rgba(77, 163, 235, 0.45)"
                : "rgba(15, 23, 42, 0.1)"
          }
          boxShadow={
            isActive
              ? "0 6px 20px rgba(11, 95, 165, 0.45), 0 0 0 1px rgba(77, 163, 235, 0.35)"
              : isDark
                ? "none"
                : "lg"
          }
          backdropFilter={isDark ? undefined : "blur(10px)"}
          transition="background-color 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease, transform 0.15s ease"
          _hover={{
            bg: isActive
              ? "#09528E"
              : isDark
                ? "rgba(48, 132, 201, 0.2)"
                : "white",
            bgGradient: isActive
              ? "linear(to-r, #09528E, #1B64A6)"
              : undefined,
            borderColor: isActive ? "#87C8F7" : "#3084C9",
            transform: "translateY(-1px)",
          }}
          _active={{
            transform: "translateY(0)",
          }}
          _focusVisible={{
            outline: "2px solid #4DA3EB",
            outlineOffset: "2px",
          }}
          sx={{
            "@media (prefers-reduced-motion: reduce)": {
              transition: "none",
              _hover: { transform: "none" },
            },
          }}
        >
          <HStack spacing={isDark ? { base: 1.5, md: 2 } : { base: 1.5, md: 2 }}>
            {/* Ícone com indicador de estado */}
            <Flex
              position="relative"
              align="center"
              justify="center"
              w={isDark ? "18px" : { base: "22px", md: "24px" }}
              h={isDark ? "18px" : { base: "22px", md: "24px" }}
              borderRadius="full"
              bg={
                isActive
                  ? "rgba(255, 255, 255, 0.2)"
                  : isDark
                    ? "rgba(48, 132, 201, 0.22)"
                    : "rgba(48, 132, 201, 0.14)"
              }
              color={
                isActive
                  ? COLORS.textPrimary
                  : isDark
                    ? "#87C8F7"
                    : COLORS.primaryDark
              }
              flexShrink={0}
              aria-hidden="true"
            >
              <Filter size={isDark ? 10 : 12} strokeWidth={2.3} />
              {isActive && (
                <Box
                  position="absolute"
                  top="-1px"
                  right="-1px"
                  w={isDark ? "6px" : "7px"}
                  h={isDark ? "6px" : "7px"}
                  borderRadius="full"
                  bg="#87C8F7"
                  border={`1.5px solid ${COLORS.primaryDark}`}
                />
              )}
            </Flex>

            {/* Rótulo */}
            <Text
              fontSize={{ base: "11px", md: "xs" }}
              fontWeight="bold"
              letterSpacing="0.01em"
              whiteSpace="nowrap"
              lineHeight="1"
            >
              Somente ativas
            </Text>

            {/* Contador em tempo real */}
            <Box
              display={isDark ? { base: "none", sm: "inline-flex" } : "inline-flex"}
              px={1.5}
              py={0.5}
              borderRadius="full"
              bg={
                isActive
                  ? "rgba(10, 18, 38, 0.32)"
                  : isDark
                    ? "whiteAlpha.100"
                    : "gray.100"
              }
              color={
                isActive
                  ? COLORS.textPrimary
                  : isDark
                    ? "whiteAlpha.800"
                    : "gray.600"
              }
              border="1px solid"
              borderColor={
                isActive ? "rgba(255, 255, 255, 0.22)" : "transparent"
              }
              fontSize="10px"
              fontWeight="bold"
              lineHeight="1.2"
              whiteSpace="nowrap"
              sx={{ fontVariantNumeric: "tabular-nums" }}
              aria-hidden="true"
            >
              {isActive ? activeCount : `${activeCount}/${totalCount}`}
            </Box>

            {/* Indicador visual estilo switch */}
            <Box
              w={isDark ? "24px" : "28px"}
              h={isDark ? "14px" : "16px"}
              borderRadius="full"
              bg={
                isActive
                  ? "rgba(10, 18, 38, 0.45)"
                  : isDark
                    ? "whiteAlpha.300"
                    : "gray.300"
              }
              border="1px solid"
              borderColor={
                isActive ? "rgba(135, 200, 247, 0.55)" : "transparent"
              }
              p="1px"
              display="flex"
              alignItems="center"
              flexShrink={0}
              transition="background-color 0.2s ease, border-color 0.2s ease"
              aria-hidden="true"
              sx={{
                "@media (prefers-reduced-motion: reduce)": {
                  transition: "none",
                },
              }}
            >
              <Box
                w={isDark ? "10px" : "12px"}
                h={isDark ? "10px" : "12px"}
                borderRadius="full"
                bg="white"
                boxShadow="0 1px 3px rgba(0, 0, 0, 0.3)"
                transform={
                  isActive
                    ? isDark
                      ? "translateX(10px)"
                      : "translateX(12px)"
                    : "translateX(0)"
                }
                transition="transform 0.2s cubic-bezier(0.22, 1, 0.36, 1)"
                sx={{
                  "@media (prefers-reduced-motion: reduce)": {
                    transition: "none",
                  },
                }}
              />
            </Box>
          </HStack>
        </Box>
      </Tooltip>

      {/* Região acessível para anunciar mudanças do filtro a leitores de tela */}
      <Box
        role="status"
        aria-live="polite"
        aria-atomic="true"
        position="absolute"
        w="1px"
        h="1px"
        p={0}
        m="-1px"
        overflow="hidden"
        whiteSpace="nowrap"
        border={0}
        sx={{ clipPath: "inset(50%)" }}
      >
        {liveAnnouncement}
      </Box>
    </>
  );
};
