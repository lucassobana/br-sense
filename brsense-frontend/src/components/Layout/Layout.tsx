import { useEffect, useRef, useState } from "react";
import { Box, Flex } from "@chakra-ui/react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { Sidebar } from "../Sidebar/Sidebar";
import { COLORS } from "../../colors/colors";

interface LayoutProps {
  children?: React.ReactNode;
}

const ROUTE_ORDER: Record<string, number> = {
  "/dashboard": 0,
  "/farms": 1,
  "/probes": 2,
  "/reports": 3,
  "/ndvi": 4,
  "/alerts": 5,
  "/settings": 6,
};

export function Layout({ children }: LayoutProps) {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const mainRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();

  const [navState, setNavState] = useState({
    pathname,
    direction: 1,
  });

  if (navState.pathname !== pathname) {
    const prevIdx = ROUTE_ORDER[navState.pathname] ?? 0;
    const nextIdx = ROUTE_ORDER[pathname] ?? 0;
    setNavState({
      pathname,
      direction: nextIdx >= prevIdx ? 1 : -1,
    });
  }

  const isMobileMapView =
    pathname === "/dashboard" && !new URLSearchParams(search).get("probeId");
  const isLockedMobileViewport = isMobileMapView || pathname === "/alerts";

  useEffect(() => {
    const token =
      localStorage.getItem("access_token") || localStorage.getItem("token");
    if (!token) {
      navigate("/login");
    }
  }, [navigate]);

  useEffect(() => {
    window.scrollTo(0, 0);
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  }, [pathname, search]);

  const slideOffset = prefersReducedMotion ? 0 : navState.direction * 28;

  return (
    <Flex
      minH="100dvh"
      h={{ base: isLockedMobileViewport ? "100dvh" : "auto", md: "100dvh" }}
      overflow={{
        base: isLockedMobileViewport ? "hidden" : "visible",
        md: "hidden",
      }}
      bg={COLORS.background}
      direction="column"
    >
      <Sidebar />

      <Box
        ref={mainRef}
        as="main"
        flex="1"
        ml={{ base: 0, md: "80px" }}
        mt={0}
        pb={{
          base: isLockedMobileViewport
            ? 0
            : "calc(65px + env(safe-area-inset-bottom))",
          md: 0,
        }}
        h={{
          base: isLockedMobileViewport
            ? "calc(100dvh - 65px - env(safe-area-inset-bottom))"
            : "auto",
          md: "100vh",
        }}
        maxH={{
          base: isLockedMobileViewport
            ? "calc(100dvh - 65px - env(safe-area-inset-bottom))"
            : "none",
          md: "100vh",
        }}
        overflowX="hidden"
        overflowY={{
          base: isLockedMobileViewport ? "hidden" : "visible",
          md: pathname === "/alerts" ? "hidden" : "auto",
        }}
        position="relative"
        zIndex={0}
      >
        <motion.div
          key={pathname}
          initial={
            prefersReducedMotion
              ? false
              : { opacity: 0.4, x: slideOffset }
          }
          animate={{ opacity: 1, x: 0 }}
          transition={
            prefersReducedMotion
              ? { duration: 0 }
              : { duration: 0.24, ease: [0.22, 1, 0.36, 1] }
          }
          style={{
            width: "100%",
            height: isLockedMobileViewport ? "100%" : "auto",
            minHeight: "100%",
            willChange: "transform, opacity",
          }}
        >
          {children ?? <Outlet />}
        </motion.div>
      </Box>
    </Flex>
  );
}
