import { lazy, Suspense, useEffect } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import ActionNotice from "./components/ActionNotice";
import { API_URL } from "./lib/api";
import { useAuth } from "./store/auth";

const Dashboard = lazy(() => import("./pages/Dashboard"));
const Login = lazy(() => import("./pages/Login"));
const ModulePage = lazy(() => import("./pages/ModulePage"));
const VehicleTwin = lazy(() => import("./pages/VehicleTwin"));
type RestoredSession = { user: { id: string; name: string; email: string; role: string; companyId?: string }; accessToken: string };
let sessionRestore: Promise<RestoredSession | null> | null = null;

function restoreSession() {
  if (!sessionRestore) {
    sessionRestore = fetch(`${API_URL}/auth/refresh`, { method: "POST", credentials: "include" })
      .then(async (response) => {
        if (response.status === 401) return null;
        if (!response.ok) throw new Error(`Session restore failed (${response.status})`);
        return response.json() as Promise<RestoredSession>;
      })
      .catch((error: unknown) => {
        sessionRestore = null;
        console.error("Could not restore the Fleet session.", error);
        return null;
      });
  }
  return sessionRestore;
}

export default function App() {
  const setSession = useAuth((state) => state.setSession);
  useEffect(() => {
    let active = true;
    void restoreSession().then((session) => {
      if (active && session) setSession(session.user, session.accessToken);
    });
    return () => { active = false; };
  }, [setSession]);
  return <><ActionNotice /><Suspense fallback={<div className="route-loading" role="status">Loading workspace…</div>}>
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="vehicles/:id" element={<VehicleTwin />} />
        {["vehicles", "drivers", "trips", "map", "fuel", "garage", "maintenance", "documents", "analytics", "reports", "assistant", "audit", "notifications", "settings"].map((path) => <Route key={path} path={path} element={<ModulePage />} />)}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  </Suspense></>;
}
