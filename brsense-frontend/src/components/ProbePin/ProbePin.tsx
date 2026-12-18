import { Box, Flex, Text } from '@chakra-ui/react';
import { DEPTHS, NO_DATA_COLOR, resolveLayerColor } from './types';
import type { ProbeData, ProbeDepth, GetMoistureColor } from './types';

export interface ProbePinProps {
  probe: ProbeData;
  referenceDepth: ProbeDepth;
  getMoistureColor: GetMoistureColor;
  showRainfall?: boolean;
  noDataColor?: string;
}

export function ProbePin({
  probe,
  referenceDepth,
  getMoistureColor,
  showRainfall = true,
  noDataColor = NO_DATA_COLOR,
}: ProbePinProps) {
  const colors = DEPTHS.map((depth) =>
    resolveLayerColor(probe, depth, getMoistureColor, noDataColor),
  );
  const referenceColor = colors[DEPTHS.indexOf(referenceDepth)] ?? noDataColor;
  const rainfallLabel =
    probe.rainfall != null && Number.isFinite(probe.rainfall)
      ? `${probe.rainfall.toLocaleString('pt-BR', {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        })} mm`
      : '— mm';

  return (
    <Flex
      direction="column"
      align="center"
      w="64px"
      userSelect="none"
      aria-label={`${probe.name}, referência ${referenceDepth} cm`}
    >
      {showRainfall && (
        <Box
          position="relative"
          bg="#287FC4"
          border="1px solid #87C8F7"
          borderRadius="6px"
          px="6px"
          py="2px"
          mb="7px"
          boxShadow="0 2px 5px rgba(0,0,0,.35)"
        >
          <Text
            color="white"
            fontSize="11px"
            fontWeight="700"
            lineHeight="14px"
            whiteSpace="nowrap"
          >
            {rainfallLabel}
          </Text>
          <Box
            position="absolute"
            bottom="-3px"
            left="50%"
            w="6px"
            h="6px"
            transform="translateX(-50%) rotate(45deg)"
            bg="#287FC4"
          />
        </Box>
      )}
      <Box position="relative" w="22px" pt="4px" mb="3px">
        <Box
          position="absolute"
          bottom="-3px"
          left="50%"
          w="9px"
          h="9px"
          transform="translateX(-50%) rotate(45deg)"
          bg={referenceColor}
          borderRadius="1.5px"
          transition="background-color .2s ease"
        />
        <Box
          position="relative"
          bg="#101E30"
          border="2px solid"
          borderColor={referenceColor}
          borderRadius="6px 6px 10px 10px"
          p="1.5px"
          boxShadow="0 2px 6px rgba(0,0,0,.45)"
          transition="border-color .2s ease"
        >
          <Flex
            direction="column"
            gap="1.5px"
            border="1px solid #E3EFF8"
            borderRadius="4px 4px 7px 7px"
            px="1.5px"
            pt="3.5px"
            pb="2.5px"
          >
            {DEPTHS.map((depth, index) => {
              const value = probe.layers.find((layer) => layer.depth === depth)?.moisture;
              const label = `${depth} cm: ${
                probe.online && value != null && Number.isFinite(value)
                  ? `${value}%`
                  : 'Sem dados atuais'
              }`;
              return (
                <Box
                  key={depth}
                  h="5px"
                  w="100%"
                  flexShrink={0}
                  bg={colors[index]}
                  borderRadius="1.5px"
                  transition="background-color .2s ease"
                  title={label}
                  aria-label={label}
                />
              );
            })}
          </Flex>
        </Box>
        <Box
          position="absolute"
          top="0"
          left="50%"
          transform="translateX(-50%)"
          w="26px"
          h="8px"
          bg={referenceColor}
          borderRadius="4.5px 4.5px 2.5px 2.5px"
          border="1px solid rgba(0,0,0,.25)"
          boxShadow="0 1px 2px rgba(0,0,0,.25)"
          transition="background-color .2s ease"
          zIndex={2}
        />
      </Box>
    </Flex>
  );
}
