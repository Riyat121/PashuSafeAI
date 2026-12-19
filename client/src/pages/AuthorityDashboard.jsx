import { useCallback,useEffect,useState } from 'react';
import { useDispatch,useSelector } from 'react-redux';
import { LogOut,RefreshCw } from 'lucide-react';
import { logout,signedOut } from '../redux/slices/authSlice.js';
import { authApi } from '../services/authApi.js';
import { watchIncidents } from '../services/socketService.js';
import Button from '../components/common/Button.jsx';
import PendingIncidents from '../components/authority/PendingIncidents.jsx';
import ActiveIncidents from '../components/authority/ActiveIncidents.jsx';
import IncidentReviewPanel from '../components/authority/IncidentReviewPanel.jsx';
import './authority.css';

const labels = {pending:'Pending verification',active:'Active hazards',assigned:'Assigned incidents',
  expired:'Expired awaiting review',resolved:'Resolved incidents',rejected:'Rejected'};
const queues={overview:'Overview',pending:labels.pending,active:labels.active,assigned:labels.assigned,resolved:labels.resolved,closed:'Rejected and expired incidents',history:'Incident history'};

export default function AuthorityDashboard() {
  const {officer,csrfToken} = useSelector(s=>s.auth);
  const dispatch = useDispatch();
  const [view,setView]=useState('overview');
  const [query,setQuery] = useState({tab:'pending',page:1,search:'',animalType:'',source:''});
  const [data,setData] = useState(null);
  const [id,open] = useState(null);
  const [detail,setDetail] = useState(null);
  const [error,setError] = useState('');
  const [loading,setLoading] = useState(false);
  const [version,bump] = useState(0);
  const refresh = useCallback(()=>bump(n=>n+1),[]);
  const handleError = useCallback(err=>{
    if ([401,403].includes(err.response?.status)) dispatch(signedOut('Session ended. Please sign in again.'));
    else setError(err.response?.data?.message || 'Unable to refresh incidents. Check your connection.');
  },[dispatch]);

  useEffect(()=>{
    const stop = watchIncidents(refresh);
    const timer = setInterval(refresh,30000);
    const visible = () => { if (!document.hidden) refresh(); };
    document.addEventListener('visibilitychange',visible);
    return () => {stop();clearInterval(timer);document.removeEventListener('visibilitychange',visible);};
  },[refresh]);

  useEffect(()=>{
    const controller = new AbortController();
    const {signal} = controller;
    const timer = setTimeout(async ()=>{
      setLoading(true);
      try {
        const [result, selected] = await Promise.all([
          authApi.list(query,signal),id ? authApi.detail(id,signal) : null,
        ]);
        if (signal.aborted) return;
        setData(result);
        setDetail(selected);
        setError('');
        if (!result.incidents.length && query.page > 1)
          setQuery(old=>({...old,page:Math.max(1,Math.ceil(result.total/10))}));
      } catch(err) { if (!signal.aborted) handleError(err); }
      finally { if (!signal.aborted) setLoading(false); }
    },120);
    return ()=>{ clearTimeout(timer);controller.abort(); };
  },[query,id,version,handleError]);

  function filter(patch) {
    if(patch.tab){
      setView(['expired','rejected'].includes(patch.tab)?'closed':patch.tab);
      if(patch.tab==='overview')patch={tab:'pending',search:'',source:'',animalType:''};
      if(patch.tab==='closed')patch={tab:'rejected'};
      setData(null);
    }
    setQuery(old=>({...old,page:1,...patch}));
    setLoading(true);
  }
  async function save(selected,body) {
    try { await authApi.change(selected,body,csrfToken); }
    catch(err) {
      if ([401,403].includes(err.response?.status)) handleError(err);
      throw err;
    } finally { refresh(); }
  }
  const Table = ['active','assigned','expired'].includes(query.tab) ? ActiveIncidents : PendingIncidents;
  const pages = Math.max(1,Math.ceil((data?.total||0)/10));
  return <div className="authority space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-2xl font-bold tracking-tight">Incident response</h2><a className="text-indigo-700 font-semibold" href="/authority/cctv">CCTV Monitoring →</a>
        <p className="mt-1 text-sm text-slate-500">{officer.name} · {officer.designation} · {officer.department} · {officer.jurisdiction}</p></div>
      <div className="flex gap-2"><Button variant="secondary" aria-label="Refresh" onClick={refresh}><RefreshCw size={16}/></Button>
        <Button variant="secondary" onClick={()=>dispatch(logout())}><LogOut size={16}/> Sign out</Button></div>
    </header>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
      {Object.keys(labels).map(tab=><button key={tab} onClick={()=>filter({tab})}
        className="rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm hover:border-indigo-400">
        <span className="text-xs font-medium text-slate-500">{labels[tab]}</span>
        <strong className="mt-2 block text-2xl tabular-nums">{data?.stats[tab] ?? '—'}</strong>
      </button>)}
    </div>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <nav className="flex flex-wrap border-b border-slate-200 px-2" aria-label="Incident queues">
        {Object.keys(queues).map(tab=><button key={tab} aria-pressed={view===tab} onClick={()=>filter({tab})}
          className="border-b-2 border-transparent px-4 py-3 text-sm font-medium text-slate-600 aria-pressed:border-indigo-600 aria-pressed:text-indigo-700">{queues[tab]}</button>)}
      </nav>
      {view==='overview'&&<p className="px-4 pt-4 font-semibold">Pending verification · select a queue above to review other reports</p>}
      {view==='closed'&&<div className="flex flex-wrap gap-2 p-3">{['rejected','expired'].map(tab=><button className="rounded-lg px-4 py-3 aria-pressed:bg-indigo-100" key={tab} aria-pressed={query.tab===tab} onClick={()=>filter({tab})}>{labels[tab]}</button>)}</div>}
      {view==='history'&&<p className="px-4 pt-4 text-sm">All reports, newest first. Open a report for its activity timeline.</p>}
      <div className="flex flex-wrap gap-3 p-4">
        <input type="search" aria-label="Search reports" className="min-w-0 flex-1" placeholder="Incident ID, location, animal or team"
          value={query.search} onChange={e=>filter({search:e.target.value})} maxLength={100}/>
        <select aria-label="Animal" value={query.animalType} onChange={e=>filter({animalType:e.target.value})}>
          <option value="">All animals</option>{['cow','buffalo','goat','dog','horse','sheep','other'].map(v=><option key={v}>{v}</option>)}
        </select>
        <select aria-label="Source" value={query.source} onChange={e=>filter({source:e.target.value})}>
          <option value="">All sources</option>{['ai','manual','patrol','fleet'].map(v=><option key={v}>{v}</option>)}
        </select>
      </div>
      {data?.incidents.length ? <Table rows={data.incidents} expired={query.tab==='expired'} open={open}/> :
        <p className="p-8 text-center text-sm text-slate-500">{loading || !data?'Loading queue…':'No matching reports.'}</p>}
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 p-4 text-xs">
        <span>{loading?'Refreshing…':(data?.total ?? 0)+' matching reports'} · Page {query.page} of {pages}</span>
        <div className="flex gap-2">
          <Button variant="secondary" disabled={loading || query.page<=1} onClick={()=>filter({page:query.page-1})}>Previous</Button>
          <Button variant="secondary" disabled={loading || query.page>=pages} onClick={()=>filter({page:query.page+1})}>Next</Button>
        </div>
      </footer>
    </section>
    <p className="text-xs text-slate-500">Assigned counts active hazards with a simulated team. All teams are fictional. No dispatch messages are sent.</p>
    {detail && detail._id===id && <IncidentReviewPanel key={id} row={detail} close={()=>{open(null);setDetail(null);}}
      save={save} teams={data.teams} types={data.resolutionTypes}/>}
  </div>;
}
