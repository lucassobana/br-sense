import {
  Box,
  Heading,
  Table,
  TableCaption,
  TableContainer,
  Tbody,
  Td,
  Text,
  Th,
  Thead,
  Tr,
} from "@chakra-ui/react";
import type { ReactNode } from "react";
import { reportBrand } from "../theme";

export function Panel({
  title,
  note,
  children,
  light = false,
  testId,
}: {
  title: string;
  note?: string;
  children: ReactNode;
  light?: boolean;
  testId?: string;
}) {
  return (
    <Box
      as="section"
      data-testid={testId}
      bg={light ? "white" : reportBrand.panel}
      color={light ? "#24384F" : reportBrand.text}
      borderRadius={light ? "0" : "xl"}
      border={light ? "none" : `1px solid ${reportBrand.line}`}
      p={light ? "0" : { base: "4", md: "5" }}
      mb="4"
      minW="0"
    >
      <Heading
        as="h2"
        fontSize={light ? "15px" : "17px"}
        fontWeight="600"
        color={light ? "#1A2E45" : reportBrand.text}
        mb="1.5"
      >
        {title}
      </Heading>
      {note && <Note light={light}>{note}</Note>}
      {children}
    </Box>
  );
}

export function Note({
  children,
  light = false,
}: {
  children: ReactNode;
  light?: boolean;
}) {
  return (
    <Text
      fontSize={light ? "11px" : "13px"}
      color={light ? "#52677D" : reportBrand.muted}
      lineHeight="1.55"
      mb="3"
    >
      {children}
    </Text>
  );
}

export function DataTable({
  headers,
  rows,
  caption,
  light = false,
}: {
  headers: ReactNode[];
  rows: ReactNode[][];
  caption?: string;
  light?: boolean;
}) {
  const color = light ? "#24384F" : reportBrand.text;
  const borderColor = light ? "#DCE5ED" : reportBrand.line;

  return (
    <TableContainer
      overflowX="auto"
      maxW="100%"
      mb="3"
      sx={{
        WebkitOverflowScrolling: "touch",
        "@media print": { overflow: "visible" },
      }}
    >
      <Table
        size="sm"
        variant="simple"
        color={color}
        sx={{
          "& th, & td": {
            borderColor,
            fontSize: light ? "11px" : "12px",
            lineHeight: light ? "1.25" : "1.45",
            padding: light ? "5px 7px" : "9px 10px",
            textTransform: "none",
            letterSpacing: "normal",
            fontVariantNumeric: "tabular-nums",
            "@media screen and (max-width: 640px)": {
              fontSize: light ? "10px" : "11px",
              padding: light ? "5px 4px" : "7px 6px",
            },
          },
          "& thead": { display: "table-header-group" },
          "& tr": { breakInside: "avoid" },
        }}
      >
        {caption && (
          <TableCaption
            placement="top"
            color={light ? "#52677D" : reportBrand.muted}
            fontSize={light ? "10.5px" : "12px"}
            textAlign="left"
            mt="0"
            mb="1.5"
            px="0"
          >
            {caption}
          </TableCaption>
        )}
        <Thead>
          <Tr bg={light ? "#F0F4F8" : reportBrand.header}>
            {headers.map((h, i) => (
              <Th
                key={i}
                color={color}
                fontWeight="600"
                whiteSpace={{ base: "normal", md: "nowrap" }}
                sx={{ "@media print": { whiteSpace: "nowrap" } }}
              >
                {h}
              </Th>
            ))}
          </Tr>
        </Thead>
        <Tbody>
          {rows.map((row, i) => (
            <Tr key={i}>
              {row.map((v, j) => (
                <Td key={j} color={color}>
                  {v}
                </Td>
              ))}
            </Tr>
          ))}
        </Tbody>
      </Table>
    </TableContainer>
  );
}

export function EmptyState({
  title = "Sem dados disponíveis",
  detail = "Não há registros válidos para este período.",
  light = false,
}: {
  title?: string;
  detail?: string;
  light?: boolean;
}) {
  return (
    <Box role="status" py="8" px="4" textAlign="center">
      <Heading
        as="h2"
        fontSize="md"
        color={light ? "#24384F" : reportBrand.text}
        mb="2"
      >
        {title}
      </Heading>
      <Text fontSize="sm" color={light ? "#52677D" : reportBrand.muted}>
        {detail}
      </Text>
    </Box>
  );
}
