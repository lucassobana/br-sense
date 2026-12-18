import {
  Badge,
  Box,
  Button,
  Flex,
  Heading,
  HStack,
  Icon,
  Image,
  Text,
  useToast,
} from "@chakra-ui/react";
import { useState, type ReactNode } from "react";
import { FaFileExcel } from "react-icons/fa";
import { MdPrint, MdViewAgenda, MdViewCarousel } from "react-icons/md";
import type { ReadingHistory } from "../../../services/api";
import { REPORT_PAGES } from "../constants";
import { fullDate, summarize } from "../domain";
import { exportReportExcel } from "../excelExport";
import "../print.css";
import { reportBrand } from "../theme";
import type { SeasonReportData } from "../types";
import { PrintDocument } from "./PrintDocument";
import { PrintPortal } from "./PrintPortal";
import { EmptyState } from "./ui";

export interface SeasonReportPreviewProps {
  report: SeasonReportData;
  rawHistory?: ReadingHistory[];
  logoSrc?: string;
  toolbarControls?: ReactNode;
  onPrint?: () => void;
}

/**
 * Carrega diretamente a prévia A4 do relatório (7 páginas na nova ordem:
 * 1 Visão geral, 2 Solo+clima, 3 Solo, 4 Pluviometria, 5 Raízes, 6 NDVI, 7 Respostas de água).
 */
export function SeasonReportPreview({
  report,
  rawHistory,
  logoSrc,
  toolbarControls,
  onPrint,
}: SeasonReportPreviewProps) {
  const [selectedPage, setSelectedPage] = useState(0);
  const [showAllPages, setShowAllPages] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const toast = useToast();

  const summary = summarize(report);
  const activeMeta = REPORT_PAGES[selectedPage] ?? REPORT_PAGES[0]!;

  if (!report.layers.length) {
    return (
      <Box
        lang="pt-BR"
        bg={reportBrand.bg}
        color={reportBrand.text}
        minH="100vh"
        p={{ base: 4, lg: 6 }}
      >
        <Box maxW="1400px" mx="auto">
          {toolbarControls && <Box mb={5}>{toolbarControls}</Box>}
          <Box
            bg={reportBrand.panel}
            border={`1px solid ${reportBrand.line}`}
            borderRadius="xl"
            p={6}
          >
            <EmptyState
              title="Sem leituras no período selecionado"
              detail="A sonda selecionada não possui leituras válidas de umidade/temperatura neste intervalo. Tente ampliar o período (ex.: 30d, 60d ou 90d)."
            />
          </Box>
        </Box>
      </Box>
    );
  }

  const handlePrint = () => {
    if (onPrint) {
      onPrint();
      return;
    }
    window.print();
  };

  const handleExportExcel = async () => {
    setExportingExcel(true);
    try {
      await exportReportExcel(report, rawHistory);
    } catch (err) {
      console.error("Erro ao gerar planilha Excel:", err);
      toast({
        title: "Erro ao gerar Excel",
        description: "Não foi possível exportar os dados da sonda para Excel.",
        status: "error",
        duration: 4000,
        isClosable: true,
      });
    } finally {
      setExportingExcel(false);
    }
  };

  const screenDocument = (
    <PrintDocument
      report={report}
      period={report.period}
      selectedPage={selectedPage}
      showAllPages={showAllPages}
      logoSrc={logoSrc}
    />
  );

  const printPortalDocument = (
    <PrintDocument
      report={report}
      period={report.period}
      selectedPage={0}
      showAllPages
      logoSrc={logoSrc}
    />
  );

  return (
    <Box
      lang="pt-BR"
      bg={reportBrand.bg}
      color={reportBrand.text}
      minH={{ base: "auto", md: "100%" }}
      data-testid="season-report-preview"
    >
      <Box
        className="brs-no-print"
        maxW="1440px"
        mx="auto"
        px={{ base: 2.5, sm: 4, lg: 7 }}
        pt={{ base: 3, sm: 4, lg: 7 }}
        pb={{ base: 3, md: 7 }}
      >
        {/* Cabeçalho principal */}
        <Flex
          gap={4}
          justify="space-between"
          align={{ base: "stretch", md: "center" }}
          direction={{ base: "column", md: "row" }}
          mb={4}
        >
          <HStack spacing={3} align="center">
            {logoSrc && (
              <Image
                src={logoSrc}
                alt="BR Sense"
                w="48px"
                h="48px"
                objectFit="contain"
                borderRadius="lg"
                bg="white"
                p="1"
              />
            )}
            <Box>
              <Text
                color={reportBrand.cyan}
                fontSize="11px"
                letterSpacing="0.1em"
                fontWeight="600"
              >
                BR SENSE · PRÉVIA DO RELATÓRIO
              </Text>
              <Heading as="h1" fontSize={{ base: "xl", md: "2xl" }} fontWeight="600">
                Relatório Agronômico — {report.point.name}
              </Heading>
              <Text color={reportBrand.muted} fontSize="13px">
                {report.farm.name} · {report.crop}
                {report.currentDap !== null ? ` · ${report.currentDap} DAP` : ""}
              </Text>
            </Box>
          </HStack>

          <Flex gap={2} wrap="wrap" align="center">
            <Button
              size="sm"
              variant="outline"
              borderColor="#2F855A"
              bg="#1C4532"
              color="#9AE6B4"
              leftIcon={<Icon as={FaFileExcel} />}
              _hover={{ bg: "#22543D", color: "white", borderColor: "#48BB78" }}
              isLoading={exportingExcel}
              loadingText="Gerando Excel..."
              onClick={handleExportExcel}
            >
              Baixar Excel
            </Button>
            <Button
              size="sm"
              bg={reportBrand.blue}
              color="white"
              leftIcon={<Icon as={MdPrint} />}
              _hover={{ bg: "#2569A7" }}
              onClick={handlePrint}
            >
              Imprimir / Salvar PDF
            </Button>
          </Flex>
        </Flex>

        {/* Controles de Fazenda, Sonda e Período */}
        {toolbarControls && (
          <Box
            bg={reportBrand.panel}
            border={`1px solid ${reportBrand.line}`}
            borderRadius="xl"
            p={4}
            mb={4}
          >
            {toolbarControls}
          </Box>
        )}

        {/* Badges informativos do período */}
        <Flex gap={2} wrap="wrap" mb={4}>
          <Badge
            bg={reportBrand.header}
            color={reportBrand.text}
            px={3}
            py={1.5}
            borderRadius="md"
            textTransform="none"
            fontWeight="500"
          >
            {fullDate(report.period.start)} a {fullDate(report.period.end)} ({summary.days} dias)
          </Badge>
          <Badge
            bg={reportBrand.header}
            color={reportBrand.text}
            px={3}
            py={1.5}
            borderRadius="md"
            textTransform="none"
            fontWeight="500"
          >
            {report.layers.length} profundidades (
            {report.layers.map((l) => `${l.depthCm}cm`).join(" · ")})
          </Badge>
          <Badge
            bg={reportBrand.header}
            color={reportBrand.text}
            px={3}
            py={1.5}
            borderRadius="md"
            textTransform="none"
            fontWeight="500"
          >
            {summary.events.length} eventos de pluviômetro
          </Badge>
          <Badge
            bg={reportBrand.header}
            color={reportBrand.text}
            px={3}
            py={1.5}
            borderRadius="md"
            textTransform="none"
            fontWeight="500"
          >
            NDVI (&gt;90%):{" "}
            {report.ndvi.status === "loading"
              ? "carregando..."
              : `${report.ndvi.images.filter((i) => i.validPct > 90).length} imagem(ns)`}
          </Badge>
        </Flex>

        {/* Seletor das 7 páginas da Prévia A4 */}
        <Flex
          gap={2}
          wrap="wrap"
          align="center"
          mb={3}
          aria-label="Navegação das páginas do relatório"
        >
          {REPORT_PAGES.map((page, i) => {
            const active = !showAllPages && selectedPage === i;
            return (
              <Button
                key={page.id}
                size="sm"
                aria-label={`Página ${i + 1}: ${page.title}`}
                aria-pressed={active}
                bg={active ? reportBrand.blue : reportBrand.header}
                color={active ? "white" : reportBrand.muted}
                border="1px solid"
                borderColor={active ? reportBrand.cyan : reportBrand.line}
                _hover={{ bg: active ? reportBrand.blue : "#223352", color: "white" }}
                onClick={() => {
                  setShowAllPages(false);
                  setSelectedPage(i);
                }}
              >
                {i + 1}. {page.shortLabel}
              </Button>
            );
          })}

          <Button
            size="sm"
            ml={{ base: 0, lg: "auto" }}
            variant="outline"
            borderColor={showAllPages ? reportBrand.cyan : reportBrand.line}
            bg={showAllPages ? "#17364F" : "transparent"}
            color={showAllPages ? "#89D8FF" : reportBrand.muted}
            leftIcon={<Icon as={showAllPages ? MdViewCarousel : MdViewAgenda} />}
            _hover={{ bg: "#17364F", color: "white" }}
            onClick={() => setShowAllPages((v) => !v)}
          >
            {showAllPages ? "Uma página por vez" : "Ver todas (7 páginas)"}
          </Button>
        </Flex>

        <Text
          fontSize="13px"
          color={reportBrand.muted}
          mb={4}
          data-testid="print-caption"
        >
          {showAllPages
            ? "Exibindo todas as 7 páginas do relatório (Página 2 em A4 paisagem; demais em A4 retrato)."
            : `Página ${selectedPage + 1} de ${REPORT_PAGES.length} · ${activeMeta.title} · A4 ${
                activeMeta.orientation === "landscape" ? "paisagem" : "retrato"
              }`}
        </Text>

        {/* Prévia A4 */}
        <Box overflowX="auto" pb={0}>
          {screenDocument}
        </Box>
      </Box>

      {/* Portal isolado para impressão limpa pelo navegador */}
      <PrintPortal>{printPortalDocument}</PrintPortal>
    </Box>
  );
}
