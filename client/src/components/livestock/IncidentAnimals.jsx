import {useEffect,useState} from 'react';
import {useSelector} from 'react-redux';
import {authApi} from '../../services/authApi.js';
import QRScanner from './QRScanner.jsx';
import {ist} from '../analytics/time.js';

export default function IncidentAnimals({row}){
  const token=useSelector(s=>s.auth.csrfToken);
  const [active,set]=useState(false),[found,select]=useState(null),[links,list]=useState([]);
  const [busy,wait]=useState(false),[error,fail]=useState(''),[revision,refresh]=useState(0);
  useEffect(()=>{
    if(!active)return;
    const req=new AbortController();
    authApi.livestock('real','/incident/'+row._id,{},null,null,req.signal)
      .then(r=>{if(!req.signal.aborted)list(r);}).catch(()=>{if(!req.signal.aborted)fail('Animal links unavailable.');});
    return ()=>req.abort();
  },[row._id,active,revision]);
  async function save(e){
    e.preventDefault();wait(true);fail('');
    const values=Object.fromEntries(new FormData(e.currentTarget));
    try{
      await authApi.livestock('real','/'+found.animalId+'/actions',{},
        {...values,version:found.version,incidentId:row._id},token);
      select(null);refresh(n=>n+1);
    }catch(err){fail(err.response?.data?.message||'Unable to save association.');}
    finally{wait(false);}
  }
  return <details onToggle={e=>set(e.currentTarget.open)} className="rounded-lg border border-slate-200 p-3">
    <summary className="cursor-pointer font-semibold text-indigo-700">Livestock identification</summary>
    {active&&<div className="stock mt-3 space-y-3">
      <p>Check the physical animal. Neither appearance nor proximity proves identity or owner fault. Verify the incident before linking.</p>
      {links.map(r=><div key={r.animalId} className="border-t pt-2">
        <a href={'/livestock?animal='+r.animalId} className="text-indigo-700 underline">{r.animalId}</a> · {r.active?'Linked':'Not linked'}
        {r.active&&<button className="ml-2 text-red-700" onClick={()=>select({...r,correct:true})}>Correct link</button>}
        {r.audit.map((d,i)=><p key={i} className="text-xs">{d.action} · {d.method} · {ist(d.at)} · {d.notes} · {d.actor}</p>)}
      </div>)}
      <QRScanner mode="real" onFound={(a,method)=>{select({...a,method});fail('');}}/>
      {found&&<form key={found.animalId+found.method} className="grid gap-2" onSubmit={save}>
        <b>{found.animalId} · {found.species} · {found.earTagId}</b>
        <p>{[found.breed,found.colour,found.gender,found.approximateAge!=null&&found.approximateAge+' years',found.distinguishingFeatures].filter(Boolean).join(' · ')}</p>
        <label>Identification method<select name="method" defaultValue={found.method||'field_inspection'}>
          <option value="ear_tag">Ear tag</option><option value="qr">QR code</option><option value="field_inspection">Field inspection</option></select></label>
        <label>Identification decision<select name="action">{found.correct?<option value="correct">Remove incorrect link</option>:
          <><option value="reject">Reject identification</option><option value="confirm">Confirm and link</option></>}</select></label>
        <label>Verification notes<textarea name="notes" required maxLength={500}/></label>
        <label><input type="checkbox" required/> I checked this identification and decision</label>
        <button disabled={busy} className="stock-button">Save identification</button>
      </form>}
      {error&&<p role="alert" className="text-red-700">{error}</p>}
    </div>}
  </details>;
}
