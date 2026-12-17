import {useState} from 'react';
import {ist} from './time.js';
const labels={open:'Open investigation',assign:'Assign inspection',inspect:'Record findings',confirm:'Confirm cause',
  intervene:'Record intervention',monitor:'Monitor results',close:'Close investigation'};
export default function InvestigationPanel({data,run,busy}){
  const r=data.record;
  const [action,set]=useState(r?'assign':'open');
  const actions=r?Object.keys(labels).slice(1).filter(k=>
    (k!=='confirm'||r.suspectedCauses.some(c=>c!=='unknown'))&&(k!=='monitor'||r.interventions.length)):['open'];
  return <section className="sheet space-y-3">
    <h2>Field investigation · {r?.investigationStatus.replaceAll('_',' ')||'New'}</h2>
    {r&&<><p>Assigned to {r.assignedOfficer||'nobody'} {r.followUpDate&&' · Follow up '+r.followUpDate}</p>
      <p className="rounded bg-amber-50 p-3 text-amber-900">Suspected · {r.suspectedCauses.join(', ').replaceAll('_',' ')||'None'}</p><p className="rounded bg-indigo-50 p-3 text-indigo-900">Field-confirmed · {r.confirmedCauses.join(', ').replaceAll('_',' ')||'None'}</p></>}
    {r?.investigationStatus!=='closed'&&<form className="grid gap-3" onSubmit={e=>{
      e.preventDefault();
      run({...Object.fromEntries(new FormData(e.currentTarget)),action,version:r?.__v,reference:r?.hotspotReference});
    }}>
      <label>Officer action<select value={action} onChange={e=>set(e.target.value)}>
        {actions.map(a=><option key={a} value={a}>{labels[a]}</option>)}</select></label>
      {action==='assign'&&<label>Officer or team<input required name="assignedOfficer" maxLength={100}/></label>}
      {['inspect','confirm'].includes(action)&&<label>Field finding<select name="cause">
        {(action==='confirm'?r.suspectedCauses.filter(c=>c!=='unknown'):data.causes).map(c=>
          <option key={c} value={c}>{c.replaceAll('_',' ')}</option>)}</select></label>}
      {action==='confirm'&&<label><input type="checkbox" required/> I verified this cause during field review.</label>}
      {action==='intervene'&&<><label>Completed work<select name="type">{data.interventions.map(v=><option key={v}>{v}</option>)}</select></label>
        {data.demo?<p>New demo work is recorded now. Results require a full observation period.</p>:<label>Completion time · IST<input required type="datetime-local" name="date"/></label>}</>}
      {action==='monitor'&&<label>Follow-up date<input required type="date" name="followUpDate"/></label>}
      <label>Notes<textarea key={action} required name="notes" maxLength={1000}/></label>
      <button className="primary" disabled={busy}>{labels[action]}</button>
    </form>}
    {r&&<details><summary>Audit history ({r.history.length})</summary>
      {[...r.history].reverse().map((entry,i)=><div key={i} className="mt-3 border-l pl-2">
        <b>{entry.action} · {ist(entry.at)}</b><p>{entry.actor} {entry.assignedOfficer} {entry.cause} {entry.followUpDate}</p>
        <p>{entry.notes}</p></div>)}</details>}
  </section>;
}
