import { lazy, Suspense, type ReactNode } from "react";
import { Navigate, Route, Routes, useLocation, useParams } from "react-router-dom";
import { AppShell } from "@/src/app/AppShell";
import { resolveLegacyRedirect } from "@/src/app/legacyRoutes";

const PortfolioPage = lazy(() =>
  import("@/src/components/portfolio/PortfolioPage").then((module) => ({ default: module.PortfolioPage })),
);
const DisciplinePage = lazy(() =>
  import("@/src/components/discipline/DisciplinePage").then((module) => ({ default: module.DisciplinePage })),
);
const ReportPage = lazy(() =>
  import("@/src/components/report/ReportPage").then((module) => ({ default: module.ReportPage })),
);
const FundPage = lazy(() =>
  import("@/src/components/fund/FundPage").then((module) => ({ default: module.FundPage })),
);
const ExportGuidePage = lazy(() =>
  import("@/src/components/guide/ExportGuidePage").then((module) => ({ default: module.ExportGuidePage })),
);

function PageFallback() {
  return (
    <div className="mx-auto max-w-[900px] px-4 py-16 text-center text-xs text-muted-foreground">
      正在打开工作台…
    </div>
  );
}

function RootRoute() {
  const location = useLocation();
  const target = resolveLegacyRedirect(location.pathname, location.search);
  if (target) return <Navigate to={target} replace />;
  return (
    <Suspense fallback={<PageFallback />}>
      <DisciplinePage />
    </Suspense>
  );
}

function FallbackRoute() {
  const location = useLocation();
  const target = resolveLegacyRedirect(location.pathname, location.search);
  return <Navigate to={target ?? "/"} replace />;
}

function DemoGuard({ children }: { children: ReactNode }) {
  const { snapshot } = useParams();
  if (snapshot !== "real" && snapshot !== "sim") return <Navigate to="/demo/real" replace />;
  return children;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<RootRoute />} />
        <Route
          path="/dashboard"
          element={
            <Suspense fallback={<PageFallback />}>
              <PortfolioPage />
            </Suspense>
          }
        />
        <Route
          path="/portfolio"
          element={
            <Suspense fallback={<PageFallback />}>
              <PortfolioPage />
            </Suspense>
          }
        />
        <Route
          path="/funds/:code"
          element={
            <Suspense fallback={<PageFallback />}>
              <FundPage />
            </Suspense>
          }
        />
        <Route
          path="/guide/export"
          element={
            <Suspense fallback={<PageFallback />}>
              <ExportGuidePage />
            </Suspense>
          }
        />
        <Route path="/demo" element={<Navigate to="/demo/real" replace />} />
        <Route
          path="/demo/:snapshot"
          element={
            <Suspense fallback={<PageFallback />}>
              <DemoGuard>
                <DisciplinePage />
              </DemoGuard>
            </Suspense>
          }
        />
        <Route
          path="/demo/:snapshot/dashboard"
          element={
            <Suspense fallback={<PageFallback />}>
              <DemoGuard>
                <PortfolioPage />
              </DemoGuard>
            </Suspense>
          }
        />
        <Route
          path="/report"
          element={
            <Suspense fallback={<PageFallback />}>
              <ReportPage />
            </Suspense>
          }
        />
        <Route
          path="/demo/:snapshot/report"
          element={
            <Suspense fallback={<PageFallback />}>
              <DemoGuard>
                <ReportPage />
              </DemoGuard>
            </Suspense>
          }
        />
        <Route
          path="/demo/:snapshot/funds/:code"
          element={
            <Suspense fallback={<PageFallback />}>
              <DemoGuard>
                <FundPage />
              </DemoGuard>
            </Suspense>
          }
        />
        <Route path="*" element={<FallbackRoute />} />
      </Route>
    </Routes>
  );
}
