import {
  Box,
  Flex,
  Text,
  VStack,
  Icon,
  HStack,
  Image,
  Tooltip,
  Divider,
  Avatar,
  Menu,
  MenuButton,
  MenuList,
  MenuItem,
  useDisclosure,
} from "@chakra-ui/react";
import { useState, useMemo } from "react";
import { useNavigate, Link as RouterLink, useLocation } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import {
  MdMap,
  MdAgriculture,
  MdSensors,
  MdDescription,
  MdSatelliteAlt,
  MdLogout,
  MdSettings,
  MdNotificationsActive,
} from "react-icons/md";
import type { IconType } from "react-icons";
import {
  Map as MapIcon,
  Radio as RadioIcon,
  FileText as FileTextIcon,
  Satellite as SatelliteIcon,
  Bell as BellIcon,
  Settings as SettingsIcon,
  type LucideIcon,
} from "lucide-react";

import brsenseLogo from "../../assets/BRSense_logo.png";
import copasulLogo from "../../assets/copasul_logo.jpeg";
import { COLORS } from "../../colors/colors";
import { parseJwt } from "../../services/auth";
import { NotificationModal } from "../Notifications/NotificationModal";

interface SidebarProps {
  organization?: boolean;
  isAdmin?: boolean;
}

const ORG_CONFIG: Record<
  string,
  { name: string; subtitle: string; logo: string }
> = {
  copasul: {
    name: "Copasul",
    subtitle: "Cooperativa Agricola Sul Matogrossense",
    logo: copasulLogo,
  },

  default: {
    name: "BR Sense",
    subtitle: "Tecnologia Agrícola",
    logo: brsenseLogo,
  },
};

const getUserOrganization = () => {
  try {
    const token = localStorage.getItem("access_token");
    if (!token) return ORG_CONFIG.default;

    const payload = parseJwt(token);
    const roles: string[] = payload?.realm_access?.roles || [];

    const userOrgRole = Object.keys(ORG_CONFIG).find(
      (orgRole) => orgRole !== "default" && roles.includes(orgRole),
    );

    if (userOrgRole) {
      return ORG_CONFIG[userOrgRole];
    }

    return ORG_CONFIG.default;
  } catch (error) {
    console.error("Erro ao ler organização do token:", error);
    return ORG_CONFIG.default;
  }
};

const isUserAdmin = () => {
  try {
    const token = localStorage.getItem("access_token");
    if (!token) return false;

    const payload = parseJwt(token);
    const roles: string[] = payload?.realm_access?.roles || [];

    return roles.includes("admin");
  } catch (error) {
    console.error("Erro ao verificar admin:", error);
    return false;
  }
};

// COMPONENTE DESKTOP: Lógica original preservada 100%
const SidebarContent = ({
  isExpanded,
  onItemClick,
  organization = true,
  isAdmin = false,
  onOpenNotifications,
}: SidebarProps & {
  isExpanded: boolean;
  onItemClick?: () => void;
  onOpenNotifications?: () => void;
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const prefersReducedMotion = useReducedMotion();

  const userName = localStorage.getItem("user_name") || "Usuário";

  const currentOrg = useMemo(() => getUserOrganization(), []);

  const handleLogout = () => {
    localStorage.clear();
    navigate("/login");
    if (onItemClick) onItemClick();
  };

  const baseNavItems = [
    { label: "Mapa", icon: MdMap, path: "/dashboard" },
    { label: "Fazendas", icon: MdAgriculture, path: "/farms" },
    { label: "Sondas", icon: MdSensors, path: "/probes" },
    { label: "Relatórios", icon: MdDescription, path: "/reports" },
  ];

  const navItems: Array<{
    label: string;
    icon: IconType;
    path?: string;
    onClick?: () => void;
  }> = [
    ...baseNavItems,
    ...(isAdmin
      ? [{ label: "Imagens NDVI", icon: MdSatelliteAlt, path: "/ndvi" }]
      : []),
    { label: "Alertas", icon: MdNotificationsActive, onClick: onOpenNotifications },
    ...(isAdmin
      ? [{ label: "Configurações", icon: MdSettings, path: "/settings" }]
      : []),
  ];

  return (
    <Flex direction="column" h="100%" justify="space-between">
      <Box>
        <Flex h="80px" align="center" px={4} overflow="hidden">
          <HStack spacing={4} minW="200px">
            <Box
              w="55px"
              h="55px"
              bg="white"
              borderRadius="lg"
              display="flex"
              alignItems="center"
              justifyContent="center"
              flexShrink={0}
            >
              {organization && (
                <Image
                  src={currentOrg.logo}
                  alt={`Logo ${currentOrg.name}`}
                  w="50px"
                  h="50px"
                  objectFit="contain"
                />
              )}
            </Box>
            <Box opacity={isExpanded ? 1 : 0} transition="opacity 0.2s">
              <Text
                color="white"
                fontWeight="bold"
                fontSize="lg"
                lineHeight="1.2"
                noOfLines={1}
              >
                {currentOrg.name}
              </Text>
              <Text
                color="gray.400"
                fontSize="xs"
                lineHeight="1.2"
                noOfLines={2}
                mt={0.5}
              >
                {currentOrg.subtitle}
              </Text>
            </Box>
          </HStack>
        </Flex>

        <Divider borderColor="#2D2D2D" />

        <VStack mt={4} spacing={2} px={2} align="stretch">
          {navItems.map((item) => {
            if (item.onClick) {
              return (
                <Tooltip
                  key={item.label}
                  label={item.label}
                  isDisabled={isExpanded}
                  placement="right"
                >
                  <Box
                    as="button"
                    type="button"
                    w="100%"
                    textAlign="left"
                    onClick={() => {
                      item.onClick?.();
                      if (onItemClick) onItemClick();
                    }}
                    px={4}
                    py={3}
                    borderRadius="lg"
                    bg="transparent"
                    color="gray.400"
                    _hover={{
                      bg: "whiteAlpha.100",
                      color: "white",
                    }}
                  >
                    <HStack spacing={4}>
                      <Icon as={item.icon} boxSize={6} flexShrink={0} />
                      <Text
                        fontWeight="medium"
                        opacity={isExpanded ? 1 : 0}
                        transition="opacity 0.2s"
                        whiteSpace="nowrap"
                      >
                        {item.label}
                      </Text>
                    </HStack>
                  </Box>
                </Tooltip>
              );
            }

            const isActive = location.pathname === item.path;
            return (
              <Tooltip
                key={item.path}
                label={item.label}
                isDisabled={isExpanded}
                placement="right"
              >
                <Box
                  as={RouterLink}
                  to={item.path!}
                  onClick={onItemClick}
                  position="relative"
                  px={4}
                  py={3}
                  borderRadius="lg"
                  bg="transparent"
                  color={isActive ? "white" : "gray.400"}
                  transition="color 0.2s ease"
                  _hover={{
                    bg: isActive ? "transparent" : "whiteAlpha.100",
                    color: "white",
                  }}
                >
                  {isActive && (
                    <motion.div
                      layoutId="desktop-nav-pill"
                      transition={
                        prefersReducedMotion
                          ? { duration: 0 }
                          : { type: "spring", stiffness: 420, damping: 34 }
                      }
                      style={{
                        position: "absolute",
                        inset: 0,
                        borderRadius: "8px",
                        background: "#003d7a",
                        zIndex: 0,
                      }}
                    />
                  )}
                  <HStack spacing={4} position="relative" zIndex={1}>
                    <Icon as={item.icon} boxSize={6} flexShrink={0} />
                    <Text
                      fontWeight="medium"
                      opacity={isExpanded ? 1 : 0}
                      transition="opacity 0.2s"
                      whiteSpace="nowrap"
                    >
                      {item.label}
                    </Text>
                  </HStack>
                </Box>
              </Tooltip>
            );
          })}
        </VStack>
      </Box>

      <Box p={2}>
        <Divider borderColor="#2D2D2D" mb={2} />
        <Menu placement="top-end">
          <MenuButton
            as={Box}
            w="100%"
            p={2}
            borderRadius="lg"
            cursor="pointer"
            _hover={{ bg: "whiteAlpha.100" }}
          >
            <HStack spacing={3}>
              <Avatar size="sm" name={userName} bg="blue.600" flexShrink={0} />
              <Box
                opacity={isExpanded ? 1 : 0}
                transition="opacity 0.2s"
                overflow="hidden"
              >
                <Text
                  color="white"
                  fontSize="sm"
                  fontWeight="bold"
                  noOfLines={1}
                  whiteSpace="nowrap"
                >
                  {userName}
                </Text>
              </Box>
            </HStack>
          </MenuButton>
          <MenuList
            bg="#1C1C1C"
            borderColor="#2D2D2D"
            boxShadow="dark-lg"
            zIndex={1001}
          >
            {onOpenNotifications && (
              <MenuItem
                icon={<MdNotificationsActive size={18} />}
                onClick={onOpenNotifications}
                bg="transparent"
                color="gray.200"
                _hover={{ bg: "whiteAlpha.100" }}
              >
                Meus Alertas
              </MenuItem>
            )}
            <MenuItem
              icon={<MdLogout size={18} />}
              onClick={handleLogout}
              bg="transparent"
              color="red.300"
              _hover={{ bg: "rgba(255, 0, 0, 0.1)" }}
            >
              Sair do Sistema
            </MenuItem>
          </MenuList>
        </Menu>
      </Box>
    </Flex>
  );
};

// COMPONENTE MOBILE: Barra inferior moderna e minimalista
const BottomNav = ({ isAdmin = false }: { isAdmin?: boolean }) => {
  const location = useLocation();
  const prefersReducedMotion = useReducedMotion();

  const baseItems: Array<{
    label: string;
    icon: LucideIcon;
    path: string;
  }> = [
    { label: "Mapa", icon: MapIcon, path: "/dashboard" },
    { label: "Sondas", icon: RadioIcon, path: "/probes" },
    { label: "Relatórios", icon: FileTextIcon, path: "/reports" },
  ];

  const mobileItems = [
    ...baseItems,
    ...(isAdmin ? [{ label: "NDVI", icon: SatelliteIcon, path: "/ndvi" }] : []),
    { label: "Alertas", icon: BellIcon, path: "/alerts" },
    ...(isAdmin ? [{ label: "Config.", icon: SettingsIcon, path: "/settings" }] : []),
  ];

  return (
    <Flex
      as="nav"
      aria-label="Navegação principal mobile"
      display={{ base: "flex", md: "none" }}
      position="fixed"
      bottom="0"
      left="0"
      w="100%"
      minH="65px"
      h="calc(65px + env(safe-area-inset-bottom))"
      px={2}
      pt={1.5}
      pb="calc(6px + env(safe-area-inset-bottom))"
      bg="rgba(5, 11, 24, 0.86)"
      backdropFilter="blur(18px)"
      sx={{ WebkitBackdropFilter: "blur(18px)" }}
      borderTop="1px solid"
      borderColor="whiteAlpha.100"
      zIndex={1000}
      justify="space-around"
      align="center"
      boxShadow="0 -8px 28px rgba(0, 0, 0, 0.38)"
    >
      {mobileItems.map((item) => {
        const isActive = location.pathname === item.path;
        const ItemIcon = item.icon;
        return (
          <VStack
            key={item.path}
            as={RouterLink}
            to={item.path}
            aria-current={isActive ? "page" : undefined}
            spacing={0.5}
            flex={1}
            justify="center"
            align="center"
            h="100%"
            borderRadius="xl"
            color={isActive ? "white" : "gray.500"}
            transition="transform 0.15s ease, color 0.2s ease"
            _hover={{ textDecoration: "none", color: isActive ? "white" : "gray.300" }}
            _active={{ transform: "scale(0.92)" }}
            _focusVisible={{
              outline: "2px solid #53a6ea",
              outlineOffset: "-2px",
            }}
          >
            <Flex
              position="relative"
              align="center"
              justify="center"
              w="44px"
              h="28px"
              borderRadius="full"
              color={isActive ? "#53a6ea" : "gray.500"}
              transition="color 0.2s ease"
            >
              {isActive && (
                <motion.div
                  layoutId="mobile-nav-pill"
                  transition={
                    prefersReducedMotion
                      ? { duration: 0 }
                      : { type: "spring", stiffness: 420, damping: 32 }
                  }
                  style={{
                    position: "absolute",
                    inset: 0,
                    borderRadius: "9999px",
                    background: "rgba(83, 166, 234, 0.18)",
                    zIndex: 0,
                  }}
                />
              )}
              <Box position="relative" zIndex={1} display="flex" alignItems="center" justifyContent="center">
                <ItemIcon
                  size={19}
                  strokeWidth={isActive ? 2.2 : 1.7}
                  aria-hidden="true"
                />
              </Box>
            </Flex>
            <Text
              fontSize="10px"
              letterSpacing="0.02em"
              fontWeight={isActive ? "semibold" : "normal"}
              color={isActive ? "white" : "gray.500"}
              transition="color 0.2s ease"
              lineHeight="1.2"
            >
              {item.label}
            </Text>
          </VStack>
        );
      })}
    </Flex>
  );
};

export function Sidebar({ organization = true }) {
  const [isHovered, setIsHovered] = useState(false);
  const isAdmin = useMemo(() => isUserAdmin(), []);
  const notifModal = useDisclosure();

  return (
    <>
      {/* 1. VISÃO DESKTOP (Inalterada) */}
      <Box
        as="nav"
        display={{ base: "none", md: "flex" }} // Escondida no Mobile
        pos="fixed"
        left="0"
        h="100vh"
        w={isHovered ? "240px" : "80px"}
        bg={COLORS.surface}
        borderRight="1px solid"
        borderColor="#2D2D2D"
        transition="width 0.3s cubic-bezier(0.4, 0, 0.2, 1)"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        flexDirection="column"
        zIndex={1000}
        boxShadow="xl"
      >
        <SidebarContent
          isExpanded={isHovered}
          organization={organization}
          isAdmin={isAdmin}
          onOpenNotifications={notifModal.onOpen}
        />
      </Box>

      {/* 2. VISÃO MOBILE (Navegação Inferior) */}
      <BottomNav isAdmin={isAdmin} />

      {/* Modal Global de Notificações (Desktop) */}
      <NotificationModal isOpen={notifModal.isOpen} onClose={notifModal.onClose} />
    </>
  );
}