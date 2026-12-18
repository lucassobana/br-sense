import { Box, Flex, Heading, Image, Text } from "@chakra-ui/react";
import type { ReactNode } from "react";
import { REPORT_PAGES } from "../constants";
import { fullDate } from "../domain";
import type { LocalPeriod, SeasonReportData } from "../types";
import { SoilClimateChart } from "./SoilClimateChart";
import {
  EventsSection,
  NdviSection,
  OverviewSection,
  ReportIdentification,
  RootSection,
  SoilSection,
  WaterSection,
} from "./sections";
import { Note } from "./ui";

export function PrintDocument({
  report,
  period,
  selectedPage = 0,
  showAllPages = false,
  logoSrc,
}: {
  report: SeasonReportData;
  period: LocalPeriod;
  selectedPage?: number;
  showAllPages?: boolean;
  logoSrc?: string;
}) {
  const pages: ReactNode[] = [
    // Página 1 (Original 1): Visão Geral
    <>
      <ReportIdentification report={report} />
      <OverviewSection report={report} light />
    </>,
    // Página 2 (Original 7): Solo + Clima (paisagem, sem outorga)
    <SoilClimateChart
      report={report}
      period={period}
      showFlux
      light
      fixedWidth={1020}
      height={320}
      interactive={false}
    />,
    // Página 3 (Original 2): Solo (todas as profundidades, sem cobertura)
    <SoilSection report={report} light />,
    // Página 4 (Original 3): Pluviometria e ET0 (% pluviometria/ET0)
    <WaterSection report={report} light />,
    // Página 5 (Original 4): Raízes (Copiloto + DAP/Cultura, sem Interpretação do perfil)
    <RootSection report={report} light />,
    // Página 6 (Substitui Original 6): Imagens NDVI (> 90% de visualização)
    <NdviSection report={report} light />,
    // Página 7 (Original 5): Todas as respostas do pluviômetro agrupadas por semana
    <EventsSection report={report} light />,
  ];

  const totalPages = REPORT_PAGES.length;

  return (
    <Box lang="pt-BR" className="brs-print-document" color="#24384F">
      {pages.map((content, index) => {
        const meta = REPORT_PAGES[index]!;
        const isLandscape = meta.orientation === "landscape";
        const isHiddenOnScreen = !showAllPages && index !== selectedPage;

        return (
          <Box
            key={meta.id}
            className={`brs-print-page ${isLandscape ? "brs-landscape" : "brs-portrait"}`}
            data-testid="print-page"
            data-screen-hidden={isHiddenOnScreen ? "true" : undefined}
          >
            <Flex
              className="brs-page-header"
              justify="space-between"
              align="start"
              gap="4"
              mb="3"
              borderBottom="2px solid #3182CE"
              pb="3"
            >
              <Box>
                <Text fontSize="10px" color="#52677D" mb="0.5" letterSpacing="0.06em">
                  BR SENSE · RELATÓRIO AGRONÔMICO
                </Text>
                <Heading as="h1" fontSize="20px" fontWeight="600" color="#1A2E45">
                  {meta.title}
                </Heading>
                <Text fontSize="11px" color="#334E68" mt="0.5">
                  {report.farm.name} · {report.point.name} · {report.crop}
                  {report.currentDap !== null ? ` (${report.currentDap} DAP)` : ""}
                </Text>
              </Box>
              {logoSrc && (
                <Image
                  src={logoSrc}
                  alt="BR Sense"
                  w={{ base: "44px", sm: "56px" }}
                  h="auto"
                  flexShrink={0}
                  objectFit="contain"
                  sx={{ "@media print": { width: "56px !important" } }}
                />
              )}
            </Flex>

            <Note light>
              Período: {fullDate(period.start)} a {fullDate(period.end)}
            </Note>

            <Box className="brs-page-content">{content}</Box>

            <Flex
              className="brs-page-footer"
              justify="space-between"
              gap="3"
              fontSize="9px"
              color="#52677D"
              borderTop="1px solid #DCE5ED"
              pt="2"
              mt="3"
            >
              <Text>
                {report.id} · Solo, clima, raízes, NDVI e pluviometria · {report.point.name}
              </Text>
              <Text flexShrink={0} whiteSpace="nowrap">
                {index + 1}/{totalPages}
              </Text>
            </Flex>
          </Box>
        );
      })}
    </Box>
  );
}
