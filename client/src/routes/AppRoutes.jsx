import ProtectedRoute, { AuthoritySession } from './ProtectedRoute.jsx';
import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import Loader from '../components/common/Loader.jsx';
import MainLayout from '../components/layout/MainLayout.jsx';

const AuthorityLogin = lazy(() => import('../pages/AuthorityLogin.jsx'));
const AuthorityDashboard = lazy(() => import('../pages/AuthorityDashboard.jsx'));
const Simulation = lazy(() => import('../pages/Simulation.jsx'));
const Analytics = lazy(() => import('../pages/Analytics.jsx'));
const Dashboard = lazy(() => import('../pages/Dashboard.jsx'));
const Detection = lazy(() => import('../pages/Detection.jsx'));
const DriverMode = lazy(() => import('../pages/DriverMode.jsx'));
const Incidents = lazy(() => import('../pages/Incidents.jsx'));
const LiveMap = lazy(() => import('../pages/LiveMap.jsx'));
const Livestock = lazy(() => import('../pages/Livestock.jsx'));
const ModulePlaceholder = lazy(() => import('../pages/ModulePlaceholder.jsx'));

const CCTV = lazy(() => import('../cctv/CCTV.jsx'));

function AppRoutes() {
  return (
    <BrowserRouter>
      <Suspense fallback={<Loader label="Loading workspace…" className="min-h-screen" />}>
        <Routes>
          <Route element={<AuthoritySession/>}>
            <Route path="authority/login" element={<AuthorityLogin/>}/>
            <Route element={<ProtectedRoute/>}>
              <Route element={<MainLayout/>}>
                <Route path="livestock" element={<Livestock />} />
                <Route path="analytics" element={<Analytics />} />
                <Route path="authority/cctv" element={<CCTV view="registry"/>}/>
                <Route path="authority" element={<AuthorityDashboard/>}/>
              </Route>
            </Route>
          </Route>
          <Route element={<MainLayout />}>
            <Route index element={<Dashboard />} />
            <Route path="detection" element={<Detection />} />
            <Route path="simulation" element={<Simulation />} />
            <Route path="map" element={<LiveMap />} />
            <Route path="incidents" element={<Incidents />} />
            <Route path="journey" element={<CCTV view="journey"/>}/>
            <Route path="cctv-demo" element={<CCTV/>}/>
            <Route path="driver-mode" element={<DriverMode />} />


            <Route
              path="*"
              element={
                <ModulePlaceholder
                  title="Page not found"
                  description="The requested workspace page does not exist."
                />
              }
            />
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

export default AppRoutes;
