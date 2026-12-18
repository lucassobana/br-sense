import { useState, useEffect, useCallback, useMemo } from "react";
import {
  Box,
  Heading,
  Text,
  Button,
  Flex,
  HStack,
  Icon,
  useToast,
  SimpleGrid,
  Alert,
  AlertIcon,
  Switch,
  Badge,
  Spinner,
} from "@chakra-ui/react";
import {
  MdNotificationsActive,
  MdNotificationsOff,
  MdWaterDrop,
  MdThunderstorm,
  MdSatelliteAlt,
  MdSend,
} from "react-icons/md";
import { COLORS } from "../../colors/colors";
import { parseJwt } from "../../services/auth";
import {
  isPushNotificationSupported,
  getPushPermissionState,
  getNotificationStatus,
  subscribeToPush,
  unsubscribeFromPush,
  sendTestNotification,
  getNotificationPreferences,
  updateNotificationPreferences,
  type NotificationPreferences,
} from "../../services/notifications";

interface NotificationSettingsCardProps {
  fillScreen?: boolean;
}

const isUserAdmin = () => {
  try {
    const token = localStorage.getItem("access_token");
    if (!token) return false;
    const payload = parseJwt(token);
    const roles: string[] = payload?.realm_access?.roles || [];
    return roles.includes("admin");
  } catch {
    return false;
  }
};

export function NotificationSettingsCard({
  fillScreen = false,
}: NotificationSettingsCardProps) {
  const toast = useToast();
  const isAdmin = useMemo(() => isUserAdmin(), []);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [testLoading, setTestLoading] = useState(false);
  const [isSupported, setIsSupported] = useState(true);
  const [permission, setPermission] = useState<
    NotificationPermission | "unsupported"
  >("default");
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [preferences, setPreferences] = useState<NotificationPreferences>({
    notifyMoisture: true,
    notifyRain: true,
    notifyNdvi: true,
  });

  const checkStatus = useCallback(async () => {
    setLoading(true);
    const supported = isPushNotificationSupported();
    setIsSupported(supported);
    const perm = getPushPermissionState();
    setPermission(perm);

    if (supported) {
      try {
        const [status, prefs] = await Promise.all([
          getNotificationStatus(),
          getNotificationPreferences(),
        ]);
        setIsSubscribed(status.isSubscribed);
        setPreferences(prefs);
      } catch (err) {
        console.warn(
          "Erro ao consultar status/preferências de notificações:",
          err,
        );
      }
    }
    setLoading(false);
  }, []);

  const handleTogglePreference = async (
    key: keyof NotificationPreferences,
    value: boolean,
  ) => {
    const previous = { ...preferences };
    setPreferences((prev) => ({ ...prev, [key]: value }));

    try {
      await updateNotificationPreferences({ [key]: value });
      toast({
        title: value ? "Alerta ativado" : "Alerta pausado",
        description: "Sua escolha foi salva.",
        status: "info",
        duration: 2500,
        isClosable: true,
      });
    } catch {
      setPreferences(previous);
      toast({
        title: "Não foi possível salvar",
        description: "Tente novamente em instantes.",
        status: "error",
        duration: 4000,
        isClosable: true,
      });
    }
  };

  useEffect(() => {
    checkStatus();
  }, [checkStatus]);

  const handleToggleSubscription = async () => {
    setActionLoading(true);
    try {
      if (isSubscribed) {
        const res = await unsubscribeFromPush();
        if (res.success) {
          setIsSubscribed(false);
          toast({
            title: "Avisos desativados",
            description: "Você não receberá mais alertas neste aparelho.",
            status: "info",
            duration: 4000,
            isClosable: true,
          });
        } else {
          toast({
            title: "Não foi possível desativar",
            description: res.error,
            status: "error",
            duration: 5000,
            isClosable: true,
          });
        }
      } else {
        const res = await subscribeToPush();
        if (res.success) {
          setIsSubscribed(true);
          setPermission("granted");
          toast({
            title: "Avisos ativados!",
            description:
              "Pronto! Você já vai receber os alertas escolhidos neste aparelho.",
            status: "success",
            duration: 5000,
            isClosable: true,
          });
        } else {
          toast({
            title: "Não foi possível ativar os avisos",
            description: res.error,
            status: "warning",
            duration: 7000,
            isClosable: true,
          });
        }
      }
    } catch (err: unknown) {
      console.error(err);
      toast({
        title: "Erro ao atualizar avisos",
        description: err instanceof Error ? err.message : String(err),
        status: "error",
        duration: 5000,
        isClosable: true,
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleSendTest = async () => {
    setTestLoading(true);
    const res = await sendTestNotification();
    if (res.success) {
      toast({
        title: "Aviso de teste enviado!",
        description: "Confira a notificação na tela do seu aparelho.",
        status: "success",
        duration: 5000,
        isClosable: true,
      });
    } else {
      toast({
        title: "Não foi possível enviar o teste",
        description:
          res.error || "Verifique se os avisos estão ativados neste aparelho.",
        status: "error",
        duration: 6000,
        isClosable: true,
      });
    }
    setTestLoading(false);
  };

  const isIos =
    typeof navigator !== "undefined" &&
    (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

  const alertItems: Array<{
    key: keyof NotificationPreferences;
    title: string;
    description: string;
    ariaLabel: string;
    icon: typeof MdWaterDrop;
    iconColor: string;
    iconBg: string;
  }> = [
    {
      key: "notifyMoisture",
      title: "Solo Seco",
      description:
        "Avisa quando a umidade cair e a área precisar de atenção para irrigação.",
      ariaLabel: "Receber aviso de solo seco",
      icon: MdWaterDrop,
      iconColor: "blue.300",
      iconBg: "rgba(48, 132, 201, 0.18)",
    },
    {
      key: "notifyRain",
      title: "Aviso de Chuva",
      description:
        "Avisa assim que chover na fazenda e mostra quantos milímetros caíram.",
      ariaLabel: "Receber aviso de chuva",
      icon: MdThunderstorm,
      iconColor: "cyan.300",
      iconBg: "rgba(6, 182, 212, 0.18)",
    },
    ...(isAdmin
      ? [
          {
            key: "notifyNdvi" as const,
            title: "Saúde da Lavoura (NDVI)",
            description:
              "Avisa quando sair uma imagem nova e sem nuvens para ver o vigor da área.",
            ariaLabel: "Receber aviso de novo mapa da lavoura",
            icon: MdSatelliteAlt,
            iconColor: "purple.300",
            iconBg: "rgba(168, 85, 247, 0.18)",
          },
        ]
      : []),
  ];

  return (
    <Flex
      direction="column"
      w="100%"
      flex={fillScreen ? "1" : undefined}
      minH={fillScreen ? 0 : undefined}
      gap={{ base: 4, md: 5 }}
    >
      {/* BLOCO 1: Card de Status do Aparelho */}
      <Box
        bg={COLORS.surface}
        border="1px solid #232D3F"
        borderRadius="2xl"
        p={{ base: 4, md: 5 }}
        boxShadow="lg"
        flexShrink={0}
      >
        <Flex justify="space-between" align="flex-start" gap={3} mb={3.5}>
          <HStack spacing={3} minW={0} align="center">
            <Flex
              w="42px"
              h="42px"
              borderRadius="xl"
              bg={
                isSubscribed
                  ? "rgba(34, 197, 94, 0.16)"
                  : "rgba(160, 174, 192, 0.12)"
              }
              align="center"
              justify="center"
              flexShrink={0}
            >
              <Icon
                as={isSubscribed ? MdNotificationsActive : MdNotificationsOff}
                boxSize={5}
                color={isSubscribed ? "green.400" : "gray.400"}
              />
            </Flex>
            <Box minW={0}>
              <Heading
                as="h2"
                fontSize={{ base: "md", md: "lg" }}
                color="white"
                lineHeight="1.25"
                noOfLines={1}
              >
                Avisos neste Aparelho
              </Heading>
              <Text color="gray.400" fontSize="xs" mt={0.5}>
                Funcionam mesmo com o aplicativo fechado.
              </Text>
            </Box>
          </HStack>

          <Box flexShrink={0} pt={0.5}>
            {loading ? (
              <Spinner size="xs" color="blue.400" />
            ) : isSubscribed ? (
              <Badge
                colorScheme="green"
                px={2.5}
                py={1}
                borderRadius="full"
                fontSize="10px"
              >
                Ativado
              </Badge>
            ) : permission === "denied" ? (
              <Badge
                colorScheme="red"
                px={2.5}
                py={1}
                borderRadius="full"
                fontSize="10px"
              >
                Bloqueado
              </Badge>
            ) : (
              <Badge
                colorScheme="gray"
                px={2.5}
                py={1}
                borderRadius="full"
                fontSize="10px"
              >
                Desativado
              </Badge>
            )}
          </Box>
        </Flex>

        {!isSupported && (
          <Alert
            status="warning"
            bg="rgba(237, 137, 54, 0.15)"
            borderColor="orange.500"
            border="1px"
            borderRadius="lg"
            py={2}
            px={3}
            mb={3}
          >
            <AlertIcon color="orange.400" boxSize={4} />
            <Box fontSize="xs" color="gray.200">
              {isIos ? (
                <Text>
                  <strong>iPhone / iPad:</strong> toque em{" "}
                  <strong>Compartilhar</strong> no Safari e escolha{" "}
                  <strong>"Adicionar à Tela de Início"</strong>.
                </Text>
              ) : (
                <Text>
                  Abra pelo Google Chrome ou instale o aplicativo para receber
                  avisos.
                </Text>
              )}
            </Box>
          </Alert>
        )}

        {permission === "denied" && (
          <Alert
            status="error"
            bg="rgba(229, 62, 62, 0.15)"
            borderColor="red.500"
            border="1px"
            borderRadius="lg"
            py={2}
            px={3}
            mb={3}
          >
            <AlertIcon color="red.400" boxSize={4} />
            <Box fontSize="xs" color="gray.200">
              Avisos bloqueados no navegador. Permita as notificações no ícone ao
              lado do endereço do site.
            </Box>
          </Alert>
        )}

        <HStack spacing={2.5}>
          <Button
            size="md"
            h="40px"
            flex={{ base: 1, sm: "initial" }}
            leftIcon={
              <Icon
                as={isSubscribed ? MdNotificationsOff : MdNotificationsActive}
              />
            }
            bg={isSubscribed ? "#E53E3E" : COLORS.primary}
            color="white"
            _hover={{
              bg: isSubscribed ? "#C53030" : COLORS.primaryDark,
            }}
            _active={{
              bg: isSubscribed ? "#9B2C2C" : "#084980",
            }}
            onClick={handleToggleSubscription}
            isLoading={actionLoading}
            isDisabled={!isSupported || permission === "denied"}
          >
            {isSubscribed ? "Desativar Avisos" : "Ativar Avisos"}
          </Button>

          {isSubscribed && (
            <Button
              size="md"
              h="40px"
              flex={{ base: 1, sm: "initial" }}
              leftIcon={<Icon as={MdSend} />}
              bg={COLORS.primary}
              color="white"
              _hover={{ bg: COLORS.primaryDark }}
              _active={{ bg: "#084980" }}
              onClick={handleSendTest}
              isLoading={testLoading}
            >
              Testar Aviso
            </Button>
          )}
        </HStack>
      </Box>

      {/* BLOCO 2: Opções de Alertas distribuídas ocupando o espaço útil */}
      <Flex
        direction="column"
        flex={fillScreen ? "1" : undefined}
        minH={fillScreen ? 0 : undefined}
      >
        <Heading
          as="h3"
          fontSize="xs"
          fontWeight="bold"
          color="gray.400"
          textTransform="uppercase"
          letterSpacing="wider"
          mb={2.5}
          px={0.5}
          flexShrink={0}
        >
          Escolha o que deseja receber
        </Heading>

        <SimpleGrid
          columns={1}
          spacing={3}
          flex={fillScreen ? "1" : undefined}
          minH={fillScreen ? 0 : undefined}
          alignContent="space-between"
          templateRows={
            fillScreen
              ? {
                  base: `repeat(${alertItems.length}, minmax(0, 1fr))`,
                  md: "auto",
                }
              : undefined
          }
        >
          {alertItems.map((item) => {
            const active = preferences[item.key];
            return (
              <Flex
                key={item.key}
                align="center"
                gap={3.5}
                bg={COLORS.surface}
                px={4}
                py={{ base: 3, md: 4 }}
                borderRadius="2xl"
                border="1px solid"
                borderColor={active ? "rgba(48, 132, 201, 0.7)" : "#232D3F"}
                opacity={active ? 1 : 0.65}
                transition="all 0.2s ease"
                boxShadow="md"
                minH={0}
              >
                <Flex
                  w="42px"
                  h="42px"
                  borderRadius="xl"
                  bg={item.iconBg}
                  align="center"
                  justify="center"
                  flexShrink={0}
                >
                  <Icon as={item.icon} color={item.iconColor} boxSize={5} />
                </Flex>

                <Box flex="1" minW={0}>
                  <Text
                    fontWeight="bold"
                    color="white"
                    fontSize={{ base: "sm", md: "md" }}
                    lineHeight="1.25"
                    mb={0.5}
                  >
                    {item.title}
                  </Text>
                  <Text
                    color="gray.400"
                    fontSize="xs"
                    lineHeight="1.35"
                    noOfLines={2}
                  >
                    {item.description}
                  </Text>
                </Box>

                <Switch
                  size="md"
                  aria-label={item.ariaLabel}
                  colorScheme="blue"
                  isChecked={active}
                  flexShrink={0}
                  onChange={(e) =>
                    handleTogglePreference(item.key, e.target.checked)
                  }
                />
              </Flex>
            );
          })}
        </SimpleGrid>
      </Flex>
    </Flex>
  );
}
