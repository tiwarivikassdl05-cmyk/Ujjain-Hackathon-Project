import React from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Navbar } from './components/layout/Navbar';
import { StatusBar } from './components/layout/StatusBar';
import { LoginPage } from './pages/LoginPage';
import { LandingPage } from './pages/LandingPage';
import { DashboardPage } from './pages/DashboardPage';
import { DeviceDetailPage } from './pages/DeviceDetailPage';
import { AlertsPage } from './pages/AlertsPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { useAuthStore } from './store/auth_store';

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
};

export const App: React.FC = () => {
  const sessionExpired = useAuthStore((s) => s.sessionExpired);
  const location = useLocation();
  const isOceanShell =
    location.pathname === '/' ||
    location.pathname === '/devices' ||
    location.pathname.startsWith('/devices/') ||
    location.pathname === '/alerts' ||
    location.pathname === '/overview' ||
    location.pathname === '/login';

  return (
    <div className={`flex flex-col min-h-screen ${isOceanShell ? 'bg-[#E4EBF0] text-[#14202A]' : 'bg-[#0b0f14] text-gray-100'}`}>
      {sessionExpired && (
        <div className="bg-[#DC2626] text-white p-2 text-center text-sm font-semibold relative z-50">
          Session expired — please log in again
        </div>
      )}
      {!isOceanShell && <Navbar />}
      <main className="flex-1">
        <Routes>
          <Route path="/overview" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/devices"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/devices/:deviceId"
            element={
              <ProtectedRoute>
                <DeviceDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/alerts"
            element={
              <ProtectedRoute>
                <AlertsPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
      <StatusBar variant={isOceanShell ? 'light' : 'dark'} />
    </div>
  );
};

export default App;
