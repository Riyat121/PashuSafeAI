import {useEffect,useRef,useState} from 'react';
import {useSelector} from 'react-redux';
import {authApi} from '../../services/authApi.js';
import InvestigationPanel from './InvestigationPanel.jsx';
import RecommendationPanel from './RecommendationPanel.jsx';
import InterventionComparison from './InterventionComparison.jsx';
import {ist} from './time.js';

export default function HotspotDetails({site:s,params,close}){
  const token=useSelector(x=>x.auth.csrfToken);
  const ref=useRef(null),pending=useRef(null);
  const [data,set]=useState(null),[busy,wait]=useState(false),[error,fail]=useState('');
  async function run(body){
    pending.current?.abort();
    const req=new AbortController();
    pending.current=req;
    wait(true);fail('');
    try{
      const result=await authApi.analytics(params,req.signal,s.id,body,token);
      if(!req.signal.aborted) set(old=>{
        if(!old?.area||result.area) return result;
        const mapped=old.suggestions.filter(x=>x.factor.startsWith('Nearby '));
        return {...result,area:old.area,suggestions:[...mapped,...result.suggestions.filter(x=>!mapped.length||x.factor!=='Unknown cause')]};
      });
    }catch(e){
      if(!req.signal.aborted) fail(e.response?.data?.message||'Unable to load the investigation. Reopen to check saved changes.');
    }finally{if(!req.signal.aborted) wait(false);}
  }
  useEffect(()=>{
    const dialog=ref.current;
    dialog.showModal();run();
    return ()=>{pending.current?.abort();dialog.close();};
  },[]);
  return <dialog ref={ref} aria-label="Hotspot details" onCancel={close}
    className="ml-auto h-dvh max-h-dvh w-full max-w-xl space-y-4 overflow-auto bg-slate-50 px-4 pb-6 text-sm text-slate-800 backdrop:bg-slate-950/40">
    <header className="sticky top-0 z-10 flex items-center justify-between gap-3 bg-slate-50 py-4">
      <div>{params.mode==='demo'&&<b className="text-xs text-amber-800">Simulated historical data — demonstration only</b>}
        <h2>{s.roadName||s.roadId||'Unnamed road'}</h2></div>
      <button className="primary" onClick={close}>Close</button>
    </header>
    <section className="sheet space-y-2">
      <h2>{s.priority} · Investigation priority {s.total}/100</h2>
      <p>{Object.entries(s.breakdown).map(([name,v])=>name+' +'+v).join(' · ')}</p>
      <p>{s.coordinates.slice().reverse().map(v=>v.toFixed(5)).join(', ')} · {s.roadDirection} {s.roadId}</p>
      {s.incompleteRoad&&<p>Incomplete road data. Check carriageways on site.</p>}
      <p>{s.confirmed} confirmed · {s.reportCount} reports · {s.recurring} recurring</p>
      <p>{s.species.map(r=>r.name+' × '+r.count).join(', ')} · peak {s.peak.name}:00 IST</p>
      <p>{ist(s.first)} – {ist(s.last)}</p>
      <p>Resolved {s.resolved} · mean {s.averageMinutes??'—'} / median {s.medianMinutes??'—'} min</p>
      <details><summary>Incident history</summary>
        {s.incidents.map(r=><p key={r._id} className="my-2 text-xs">{ist(r.reportedAt)} · {r.animalType} · {r.status}{r.isRecurring?' · recurring':''}<br/>
          {params.mode==='demo'?r._id:<a className="underline" href={'/incidents?incident='+r._id}>{r._id}</a>}</p>)}</details>
    </section>
    {busy&&<p>Updating investigation…</p>}
    {error&&<p className="sticky bottom-0 bg-red-50 p-3 text-red-700" role="alert">{error}</p>}
    {data&&<>
      {data.livestock&&<section className="sheet space-y-2">
        <h2>Confirmed animal associations</h2>
        <p>{data.livestock.identified} identified / {data.livestock.unidentified} unidentified profiles</p>
        {data.livestock.rows.map(r=><p key={r.animalId}><a className="text-indigo-700 underline" href={'/livestock?mode='+params.mode+'&animal='+r.animalId}>{r.animalId}</a> / {r.count} sightings / {r.locality||'Locality unknown'}</p>)}
        <p className="text-xs">Only officer-linked profiles are counted. Locality does not establish cause or fault.</p>
      </section>}
      <RecommendationPanel {...{data,run,busy}}/>
      <InvestigationPanel key={data.record?.__v??'new'} {...{data,run,busy}}/>
      {!!data.comparisons.length&&<p>All species within {data.radius} m of the saved site · latest five interventions</p>}
      {data.comparisons.map(c=><InterventionComparison key={c.work.date} item={c}/>)}
    </>}
  </dialog>;
}
