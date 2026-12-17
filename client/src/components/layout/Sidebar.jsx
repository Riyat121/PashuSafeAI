import {
  Cctv, Navigation, Activity, Radio, ShieldCheck,
  AlertTriangle,
  BarChart3,
  ChevronLeft,
  ClipboardList,
  LayoutDashboard,
  PawPrint,
  ScanLine,
  Truck,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';

const navigation = [
  { label: 'Overview', to: '/', icon: LayoutDashboard, end: true },
  { label: 'AI Detection', to: '/detection', icon: ScanLine },
  { label: 'Live Hazard Map', to: '/map', icon: Activity },
  { label: 'Incident Management', to: '/incidents', icon: ClipboardList },
  { label: 'Receive Warnings', to:'/journey', icon: Navigation },
  { label: 'CCTV Monitoring', to:'/authority/cctv', icon:Cctv },
  { label: 'Driver Mode', to: '/driver-mode', icon: Truck },
  { label: 'Live Simulation', to: '/simulation', icon: Radio },
  { label: 'Authority Portal', to: '/authority', end:true, icon: ShieldCheck },
  { label: 'Hotspot Analytics', to: '/analytics', icon: BarChart3 },
  { label: 'Livestock Registry', to: '/livestock', icon: PawPrint },
];

function Sidebar({ collapsed, mobileOpen, onClose, onToggleCollapse }) {
  const isCollapsed = collapsed && !mobileOpen;
  return (
    <>
      {mobileOpen ? (
        <button
          type="button"
          className="fixed inset-0 z-30 bg-slate-950/45 lg:hidden"
          aria-label="Close navigation menu"
          onClick={onClose}
        />
      ) : null}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex flex-col border-r border-white/5 bg-[#111827] text-slate-300 transition-[width,transform] duration-200 lg:translate-x-0 ${
          isCollapsed ? 'w-[252px] lg:w-[76px]' : 'w-[252px]'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full'} lg:shadow-none`}
      >
        <div className={`flex h-[72px] items-center border-b border-white/10 ${isCollapsed ? 'justify-center px-2' : 'gap-3 px-5'}`}>
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-indigo-500 text-white">
            <AlertTriangle size={19} strokeWidth={2.2} aria-hidden="true" />
          </div>
          {!isCollapsed ? (
            <div className="min-w-0">
              <p className="truncate text-sm font-bold tracking-tight text-white">PashuSafe AI</p>
              <p className="mt-0.5 text-[10px] font-medium uppercase tracking-[0.07em] text-slate-400">
                Road safety
              </p>
            </div>
          ) : null}
        </div>

        <div className={`px-3 pt-7 pb-2 text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-500 ${isCollapsed ? 'text-center' : ''}`}>
          {isCollapsed ? 'Menu' : 'Workspace'}
        </div>
        <nav className="scrollbar-thin flex-1 space-y-1 overflow-y-auto px-2.5" aria-label="Main navigation">
          {navigation.map(({ label, to, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              title={isCollapsed ? label : undefined}
              onClick={onClose}
              className={({ isActive }) =>
                `group flex min-h-10 items-center gap-3 rounded-md px-3 text-[13px] font-medium transition-colors ${
                  isActive
                    ? 'bg-white/10 text-white shadow-sm'
                    : 'text-slate-400 hover:bg-white/5 hover:text-slate-100'
                } ${isCollapsed ? 'justify-center px-0' : ''}`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    size={17}
                    strokeWidth={isActive ? 2.2 : 1.8}
                    className={isActive ? 'text-indigo-300' : ''}
                    aria-hidden="true"
                  />
                  {!isCollapsed ? <span className="truncate">{label}</span> : null}
                  {isActive && !isCollapsed ? (
                    <span className="ml-auto size-1.5 rounded-full bg-indigo-300" />
                  ) : null}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-white/10 p-3">
          <div className={`flex items-center gap-3 rounded-md bg-white/5 p-3 ${isCollapsed ? 'justify-center px-1' : ''}`}>
            <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-slate-700 text-xs font-semibold text-white">
              PS
            </div>
            {!isCollapsed ? (
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-slate-100">Operations team</p>
                <p className="truncate text-[11px] text-slate-400">Local workspace</p>
              </div>
            ) : null}
          </div>
        </div>
        <button
          type="button"
          className="absolute -right-3 top-[84px] hidden size-6 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-sm hover:text-brand lg:flex"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          onClick={onToggleCollapse}
        >
          <ChevronLeft size={14} className={collapsed ? 'rotate-180' : ''} />
        </button>
      </aside>
    </>
  );
}

export default Sidebar;
