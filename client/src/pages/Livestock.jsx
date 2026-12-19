import {useEffect,useState} from 'react';
import {useSelector} from 'react-redux';
import {useSearchParams} from 'react-router-dom';
import {authApi} from '../services/authApi.js';
import QRScanner from '../components/livestock/QRScanner.jsx';
import LivestockOverview from '../components/livestock/LivestockOverview.jsx';
import LivestockTable from '../components/livestock/LivestockTable.jsx';
import AnimalRegistrationForm from '../components/livestock/AnimalRegistrationForm.jsx';
import OwnerProfile from '../components/livestock/OwnerProfile.jsx';
import AnimalProfile from '../components/livestock/AnimalProfile.jsx';
import './livestock.css';

export default function Livestock(){
  const [params,navigate]=useSearchParams();
  const mode=params.get('mode')==='demo'?'demo':'real';
  const animal=params.get('animal');
  return <Registry key={mode} mode={mode} id={animal} navigate={navigate}/>;
}
function Registry({mode,id,navigate}){
  const demo=mode==='demo';
  const token=useSelector(s=>s.auth.csrfToken);
  const [query,change]=useState({page:1}),[tab,choose]=useState('Registry');
  const [data,set]=useState(null),[animal,show]=useState(null),[error,fail]=useState('');
  const [version,bump]=useState(0),[busy,wait]=useState(false),[message,notify]=useState('');
  const open=animal=>{choose('Registry');navigate(animal?{mode,animal}:{mode});};
  useEffect(()=>{
    const req=new AbortController();
    const get=(path,params)=>authApi.livestock(mode,path,params,null,null,req.signal);
    fail('');
    Promise.all([get('',query),id?get('/'+encodeURIComponent(id),{}):null]).then(([list,profile])=>{
      if(!req.signal.aborted){set(list);show(profile);}
    }).catch(e=>{if(!req.signal.aborted)fail(e.response?.data?.message||'Registry unavailable. Check your session.');});
    return ()=>req.abort();
  },[query,id,mode,version]);
  async function save(path,body,done){
    fail('');notify('');wait(true);
    try{
      const result=await authApi.livestock(mode,path,{},body,token);
      notify(demo?'Simulated update saved in memory.':'Registry updated.');
      done?.(result);bump(n=>n+1);
    }catch(e){fail(e.response?.data?.message||'Save not confirmed. Refresh before retrying.');}
    finally{wait(false);}
  }
  return <div className="stock space-y-4 text-sm text-slate-800">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-2xl font-bold">Livestock registry</h1><p className="mt-2 max-w-xl text-sm">Check ear tags and QR codes against registered ownership and transfer records. YOLO cannot identify an individual owner.</p>
        <p className="text-slate-500">Authority workspace · Internal identification only</p></div>
      <button className="stock-button" disabled={busy} onClick={()=>navigate({mode:demo?'real':'demo'})}>
        {demo?'Return to real registry':'Explore livestock simulation'}</button>
    </header>
    {demo&&<div className="rounded-xl bg-amber-50 p-3 font-semibold text-amber-900">Simulated livestock data — demonstration only. Fictional owners and sightings. No external contact.</div>}
    <nav className="flex flex-wrap gap-4 font-semibold">
      {(id?['Back to registry']:['Registry','Owners',...(demo?[]:['Register animal'])]).map(t=>
        <button key={t} disabled={busy} className={tab===t?'border-b-2 border-indigo-700 text-indigo-700':'text-slate-600'}
          onClick={()=>{notify('');fail('');if(id)open();else choose(t);}}>{t}</button>)}
      <button disabled={busy} onClick={()=>bump(n=>n+1)}>Refresh</button>
    </nav>
    {error&&<p className="sticky top-20 z-10 rounded-lg bg-red-50 p-3 text-red-700" role="alert">{error}</p>}
    {message&&<p role="status" className="text-teal-800">{message}</p>}
    {!data||id&&animal?.animalId!==id?(!error&&<p>Opening registry…</p>):id?
      <AnimalProfile key={animal.animalId+':'+animal.version} {...{animal,data,demo,busy,save}}/>:
      tab==='Owners'?<OwnerProfile owners={data.owners} {...{busy,save,demo}}/>:
      tab==='Register animal'?<AnimalRegistrationForm {...{data,save,busy,open}}/>:<>
        <LivestockOverview stats={data.stats}/>
        <section className="stock-sheet"><h2>Identify an animal</h2>
          <QRScanner mode={mode} onFound={r=>open(r.animalId)}/>
          {demo&&<p className="mt-2 text-xs">Try TAG-101, then download its QR and upload it here.</p>}</section>
        <LivestockTable {...{data,query,change,open}}/>
      </>}
  </div>;
}
