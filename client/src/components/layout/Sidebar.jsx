import {Cctv,Map,Radio,ShieldCheck,AlertTriangle,BarChart3,ChevronLeft,LayoutDashboard,PawPrint,Truck} from 'lucide-react';
import {Link,useLocation} from 'react-router-dom';
import {groups,section} from '../../routes/navigation.js';
const icons={'/':LayoutDashboard,'/monitoring':Cctv,'/map':Map,'/driver-mode':Truck,'/authority':ShieldCheck,'/analytics':BarChart3,'/livestock':PawPrint,'/cctv-demo':Radio};

function Sidebar({ collapsed, mobileOpen, onClose, onToggleCollapse }) {
  const current=section(useLocation().pathname);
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

        <nav className="flex-1 overflow-y-auto px-3 pb-5" aria-label="Main navigation">
          {groups.map(([group,links])=><section key={group} className="mt-5 space-y-1">
            {!isCollapsed&&<h2 className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-widest text-slate-400">{group}</h2>}
            {links.map(([label,to])=>{
              const Icon=icons[to],active=current===to;
              return <Link key={to} to={to} onClick={onClose} title={label} aria-label={label} aria-current={active?'page':undefined}
                className={'flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium '+(isCollapsed?'justify-center ':'')+
                  (to==='/cctv-demo'?'bg-indigo-600 text-white hover:bg-indigo-500 '+(active?'ring-2 ring-indigo-300':''):active?'bg-indigo-950 text-indigo-100 ring-1 ring-inset ring-indigo-400':'hover:bg-slate-800 hover:text-white')}>
                <Icon size={18}/>{!isCollapsed&&label}
              </Link>
            })}
          </section>)}
        </nav>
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
