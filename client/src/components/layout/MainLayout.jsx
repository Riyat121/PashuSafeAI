import { useCallback, useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import api from '../../services/api.js';
import Navbar from './Navbar.jsx';
import Sidebar from './Sidebar.jsx';

function MainLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [health, setHealth] = useState('checking');
  const location = useLocation();

  const checkHealth = useCallback(async () => {
    try {
      const response = await api.get('/health', { timeout: 8000 });
      if (!response.data?.success) {
        setHealth('offline');
      } else if (response.data.data?.databaseStatus === 'connected') {
        setHealth('online');
      } else {
        setHealth('database');
      }
    } catch {
      setHealth('offline');
    }
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(checkHealth, 0);
    const timer = window.setInterval(checkHealth, 30000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
    };
  }, [checkHealth]);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  return (
    <div className="min-h-screen bg-[#f8f9fc]">
      <Sidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
        onToggleCollapse={() => setCollapsed((value) => !value)}
      />
      <div className={`min-h-screen transition-[margin] duration-200 ${collapsed ? 'lg:ml-[76px]' : 'lg:ml-[252px]'}`}>
        <Navbar
          pathname={location.pathname}
          health={health}
          collapsed={collapsed}
          onMobileMenu={() => setMobileOpen(true)}
          onToggleCollapse={() => setCollapsed((value) => !value)}
        />
        <main className="mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-7 sm:py-8">
          {import.meta.env.PROD && <p className="mb-8 rounded border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
            Public demo · Fictional data and test locations only. No personal information or identifiable images.
            Public incident positions are approximate. Never rely on this prototype for driving.
          </p>}
          <Outlet context={health} />
        </main>
      </div>
    </div>
  );
}

export default MainLayout;
