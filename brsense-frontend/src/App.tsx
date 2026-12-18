import { Routes, Route, Navigate } from "react-router-dom";
import { Dashboard } from "./pages/Dashboard";
import { Login } from "./pages/Login";
import { Layout } from "./components/Layout/Layout";
import { MyFarms } from "./pages/MyFarms";
import { MyProbes } from "./pages/MyProbList";
import { ProtectedRoute } from "./components/ProtectedRoute/ProtectedRoute";
import { Settings } from "./pages/Settings";
import { Lading } from "./pages/Lading";
import { NdviPage } from "./pages/NdviPage";
import { AlertsPage } from "./pages/AlertsPage";
import { ReportsPage } from "./pages/ReportsPage";

function RootRedirect() {
  const isPWA =
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone;

  if (isPWA) {
    return <Navigate to="/login" replace />;
  } else {
    return <Navigate to="/page" replace />;
  }
}

export function App() {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />

      {/* Layout persistente para manter animações fluidas na Sidebar e entre páginas */}
      <Route
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/farms" element={<MyFarms />} />
        <Route path="/probes" element={<MyProbes />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/ndvi" element={<NdviPage />} />
        <Route path="/alerts" element={<AlertsPage />} />
        <Route path="/settings" element={<Settings />} />
      </Route>

      <Route path="/login" element={<Login />} />
      <Route path="/page" element={<Lading />} />
    </Routes>
  );
}
