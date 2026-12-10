import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MainLayout } from './layouts/MainLayout';
import { CardGridSkeleton, Button } from './components/ui';

const HomePage = lazy(() => import('./pages/HomePage').then((m) => ({ default: m.HomePage })));
const ExplorePage = lazy(() => import('./pages/ExplorePage').then((m) => ({ default: m.ExplorePage })));
const StateDetailPage = lazy(() => import('./pages/StateDetailPage').then((m) => ({ default: m.StateDetailPage })));
const DestinationDetailPage = lazy(() =>
  import('./pages/DestinationDetailPage').then((m) => ({ default: m.DestinationDetailPage }))
);
const TripPlannerPage = lazy(() => import('./pages/TripPlannerPage').then((m) => ({ default: m.TripPlannerPage })));
const InteractiveMapPage = lazy(() =>
  import('./pages/InteractiveMapPage').then((m) => ({ default: m.InteractiveMapPage }))
);
const LocalDiscoveryPage = lazy(() =>
  import('./pages/LocalDiscoveryPage').then((m) => ({ default: m.LocalDiscoveryPage }))
);
const AssistantPage = lazy(() => import('./pages/AssistantPage').then((m) => ({ default: m.AssistantPage })));
const BudgetManagerPage = lazy(() =>
  import('./pages/BudgetManagerPage').then((m) => ({ default: m.BudgetManagerPage }))
);
const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const AdminDashboardPage = lazy(() =>
  import('./pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);

function RouteFallback() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <CardGridSkeleton count={3} />
    </div>
  );
}

function NotFoundPage() {
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="text-4xl font-extrabold text-[#101B35]">404 — Page Not Found</h1>
      <p className="mt-2 text-sm text-slate-600">The destination or route you requested does not exist.</p>
      <Link to="/" className="mt-6 inline-block">
        <Button>Return to Home</Button>
      </Link>
    </div>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <ToastProvider>
            <Suspense fallback={<RouteFallback />}>
              <Routes>
                <Route element={<MainLayout />}>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/explore" element={<ExplorePage />} />
                  <Route path="/states/:slug" element={<StateDetailPage />} />
                  <Route path="/destinations/:slug" element={<DestinationDetailPage />} />
                  <Route path="/planner" element={<TripPlannerPage />} />
                  <Route path="/guide/:slug" element={<TripPlannerPage />} />
                  <Route path="/guide/:district/:id" element={<TripPlannerPage />} />
                  <Route path="/map" element={<InteractiveMapPage />} />
                  <Route path="/local-discovery" element={<LocalDiscoveryPage />} />
                  <Route path="/assistant" element={<AssistantPage />} />
                  <Route path="/budget" element={<BudgetManagerPage />} />
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/dashboard" element={<DashboardPage />} />
                  <Route path="/admin" element={<AdminDashboardPage />} />
                  <Route path="*" element={<NotFoundPage />} />
                </Route>
              </Routes>
            </Suspense>
          </ToastProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}

export default App;

