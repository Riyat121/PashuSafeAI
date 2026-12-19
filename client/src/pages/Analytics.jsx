import {useEffect,useState} from 'react';
import {authApi} from '../services/authApi.js';
import HotspotHeatmap from '../components/analytics/HotspotHeatmap.jsx';
import HotspotRanking from '../components/analytics/HotspotRanking.jsx';
import HotspotDetails from '../components/analytics/HotspotDetails.jsx';
import AnalyticsOverview from '../components/analytics/AnalyticsOverview.jsx';
import IncidentTrendChart from '../components/analytics/IncidentTrendChart.jsx';
import PeakHoursChart from '../components/analytics/PeakHoursChart.jsx';
import SpeciesDistribution from '../components/analytics/SpeciesDistribution.jsx';
import './analytics.css';

export default function Analytics(){
  const [params,set]=useState({mode:'real',species:''});
  const [custom,dates]=useState(false);
  const [site,select]=useState(null),[data,store]=useState(null),[error,fail]=useState('');
  const demo=params.mode==='demo';
  function change(p){store(null);select(null);fail('');set(p);}
  useEffect(()=>{
    const req=new AbortController();
    authApi.analytics(params,req.signal).then(result=>{
      if(!req.signal.aborted&&result.demo===demo) store(result);
    }).catch(e=>{if(!req.signal.aborted) fail(e.response?.data?.message||'Analytics unavailable. Try refreshing.');});
    return ()=>req.abort();
  },[params]);
  return <div className="analytics space-y-5 text-sm text-slate-800">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-2xl font-bold tracking-tight">Hotspot investigations</h1><p className="mt-2 max-w-2xl text-sm leading-6">Use sighting frequency to prioritize high-risk locations. Investigate possible causes such as garbage accumulation or damaged fencing before recommending cleanup or repairs. Before-and-after trends alone cannot establish effectiveness.</p>
        <p className="text-slate-500">India Standard Time · Confirmed history includes expired and resolved cases</p></div>
      <button className="primary" onClick={()=>{dates(false);change({mode:demo?'real':'demo',...(demo?{}:{days:'30'}),species:''});}}>
        {demo?'Return to real data':'Explore simulation'}</button>
    </div>
    {demo&&<p className="rounded-lg border border-amber-200 bg-amber-50 p-3 font-semibold text-amber-900">Simulated historical data — demonstration only</p>}
    <div className="flex flex-wrap items-end gap-3">
      <label>Date range<select value={custom?'custom':params.days||''} onChange={e=>{
        const days=e.target.value;dates(days==='custom');
        if(days!=='custom') change({mode:params.mode,species:params.species,...(days?{days}:{})});
      }}>
        <option value="">Default ? {data?.windowDays||30} days</option>
        <option value="1">Last 24 hours</option>{[7,30,90].map(n=><option key={n} value={n}>Last {n} days</option>)}
        <option value="custom">Custom range</option></select></label>
      {custom&&<form className="flex flex-wrap items-end gap-2" onSubmit={e=>{
        e.preventDefault();change({mode:params.mode,species:params.species,...Object.fromEntries(new FormData(e.currentTarget))});
      }}>
        <label>From<input type="date" name="from" required/></label>
        <label>Through<input type="date" name="to" required/></label><button className="primary">Apply</button></form>}
      <label>Species<select value={params.species} onChange={e=>change({...params,species:e.target.value})}>
        <option value="">All species</option>{['cow','buffalo','goat','dog','horse','sheep','other'].map(s=><option key={s}>{s}</option>)}</select></label>
      <button className="font-semibold text-indigo-700" onClick={()=>change({...params})}>Refresh</button>
    </div>
    {error?<p role="alert">{error}</p>:!data?<p>Loading sightings…</p>:<>
      <AnalyticsOverview data={data.overview}/>
      {data.hotspots.length?<div className="grid gap-4 xl:grid-cols-[1.2fr_1fr]">
        <HotspotHeatmap key={JSON.stringify(params)} rows={data.hotspots} select={select}/>
        <HotspotRanking rows={data.hotspots} select={select}/>
      </div>:<p className="sheet">{data.overview.confirmed?'No cluster reached the minimum density.':'No confirmed sightings for this selection.'} Try another period or species.</p>}
      {!!data.overview.confirmed&&<div className="grid gap-4 xl:grid-cols-3">
        <IncidentTrendChart data={data.trends}/><PeakHoursChart data={data['peak-hours']}/><SpeciesDistribution data={data.species}/>
      </div>}
    </>}
    {site&&<HotspotDetails site={site} params={params} close={()=>select(null)}/>}
  </div>;
}
