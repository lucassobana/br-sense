import { Box, Container, Heading, Text } from "@chakra-ui/react";
import { COLORS } from "../colors/colors";
import { NotificationSettingsCard } from "../components/Notifications/NotificationSettingsCard";

export function AlertsPage() {
  return (
    <Box
      h="100%"
      w="100%"
      bg={COLORS.background}
      px={{ base: 4, md: 8 }}
      pt={{ base: 5, md: 7 }}
      pb={{ base: 3.5, md: 6 }}
      overflow="hidden"
      display="flex"
      flexDirection="column"
    >
      <Container
        maxW="container.lg"
        p={0}
        w="100%"
        flex="1"
        minH={0}
        display="flex"
        flexDirection="column"
      >
        {/* Cabeçalho ancorado no topo */}
        <Box as="header" mb={{ base: 4, md: 5 }} flexShrink={0}>
          <Heading
            as="h1"
            color={COLORS.textPrimary}
            fontSize={{ base: "2xl", md: "3xl" }}
            lineHeight="1.2"
            mb={1}
          >
            Meus Alertas
          </Heading>
          <Text color={COLORS.textSecondary} fontSize={{ base: "xs", md: "sm" }}>
            Configure os avisos automáticos das suas fazendas neste aparelho.
          </Text>
        </Box>

        {/* Conteúdo distribuído ocupando a área central */}
        <NotificationSettingsCard fillScreen />

      </Container>
    </Box>
  );
}
