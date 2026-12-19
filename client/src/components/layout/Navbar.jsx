import useSocket from '../../hooks/useSocket.js';
import { Menu, PanelLeftClose, PanelLeftOpen, Wifi, WifiOff } from 'lucide-react';

const pageTitles = {
  '/monitoring':'CCTV Monitoring','/journey':'Driver Mode', '/authority/cctv':'CCTV Monitoring', '/cctv-demo':'CCTV simulation',
  '/': 'Overview',
  '/detection': 'AI Animal Detection',
  '/authority': 'Authority Portal',
  '/simulation': 'Live Simulation',
  '/map': 'Live Hazard Map',
  '/incidents': 'Incident Management',
  '/driver-mode': 'Driver Mode',
  '/analytics': 'Hotspot Analytics',
  '/livestock': 'Livestock Registry',
};

function Navbar({ pathname, health, collapsed, onMobileMenu, onToggleCollapse }) {
  const connection = useSocket();
  const title = pageTitles[pathname] || 'PashuSafe AI';
  const healthDisplay = {
    online: { label: 'Backend connected', className: 'text-emerald-700', dot: 'bg-emerald-500' },
    database: { label: 'Database unavailable', className: 'text-orange-700', dot: 'bg-orange-500' },
    offline: { label: 'Backend offline', className: 'text-red-700', dot: 'bg-red-500' },
    checking: { label: 'Checking connection', className: 'text-slate-500', dot: 'bg-slate-400' },
  }[health];

  return (
    <header className="app-bar sticky top-0 z-20 flex h-[72px] items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-7">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          className="flex size-9 items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 lg:hidden"
          aria-label="Open navigation menu"
          onClick={onMobileMenu}
        >
          <Menu size={19} />
        </button>
        <button
          type="button"
          className="hidden size-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 lg:flex"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          onClick={onToggleCollapse}
        >
          {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
        </button>
        <div className="min-w-0">
          <h1 className="text-sm leading-tight sm:text-[15px] font-semibold text-slate-900">{title}</h1>
          <p className="hidden text-[11px] text-slate-500 sm:block">Road safety monitoring</p>
        </div>
      </div>
      <span className="ml-auto mr-3 text-[11px] font-semibold text-slate-600" role="status">Socket.IO · {connection}</span>
      <div
        className={`inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-medium ${healthDisplay.className}`}
        title={health === 'online' ? 'The API and database health check succeeded.' : undefined}
        role="status"
        aria-live="polite"
      >
        <span className={`size-1.5 rounded-full ${healthDisplay.dot}`} />
        {health === 'offline' ? <WifiOff size={13} /> : <Wifi size={13} />}
        <span className="hidden sm:inline">{healthDisplay.label}</span>
        <span className="sm:hidden">{health === 'online' ? 'API online' : health === 'checking' ? 'Checking' : 'Offline'}</span>
      </div>
    </header>
  );
}

export default Navbar;
