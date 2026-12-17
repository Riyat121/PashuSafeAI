import {useState} from 'react';
import {ist} from '../analytics/time.js';
export default function OwnerFollowUpPanel({animal:a,data,submit,busy}){
  const [index,select]=useState(a.history.length-1);
  const [preview,show]=useState(false);
  const r=a.history[index];
  return <section className="stock-sheet space-y-3"><h2>Owner follow-up</h2>
    <p>Review circumstances with the owner at the time. An association does not establish negligence or liability.</p>
    {r&&<form className="grid gap-3" onSubmit={e=>{e.preventDefault();submit('follow',e.target);}}>
      <label>Confirmed sighting<select name="incidentId" value={r._id} onChange={e=>{select(e.target.selectedIndex);show(false);}}>
        {a.history.map(s=><option key={s._id} value={s._id}>{ist(s.reportedAt)} · {s.roadName||s._id}</option>)}</select></label>
      <p>Historical owner · {r.ownerName}</p>
      <button type="button" className="text-left font-semibold text-indigo-700" onClick={()=>show(!preview)}>Preview simulated notification</button>
      {preview&&<div className="rounded-lg bg-amber-50 p-3 text-amber-900">
        <b>Simulation only · Nothing sent</b><p>Animal {a.animalId} was located {r.roadName?'near '+r.roadName:'at a reported road location'}. Please contact the designated animal welfare or municipal authority.</p></div>}
      <label>Follow-up status<select name="status">{data.followStatuses.map(s=><option key={s} value={s}>{s.replaceAll('_',' ')}</option>)}</select></label>
      <label>Circumstances<select name="condition"><option value="">Unspecified</option><option>lost</option><option>escaped</option></select></label>
      <label>Contact attempt or investigation notes<textarea name="notes" maxLength={500} required/></label>
      <label>Owner explanation<textarea name="explanation" maxLength={500}/></label>
      <label>Next follow-up · IST<input type="date" name="followUpDate"/></label>
      <button className="stock-button" disabled={busy}>Save follow-up</button>
    </form>}
    <h3>Previous follow-ups ({a.followUps.length})</h3>
    {[...a.followUps].reverse().map((h,i)=><div className="border-t border-slate-200 py-2" key={i}>
      <b>{h.status.replaceAll('_',' ')} · {h.name} · {h.condition}</b>
      <p>{ist(h.at)} · {h.incidentId} {!a.history.some(r=>r._id===h.incidentId)&&'· Link corrected'}</p>
      <p>{h.notes}</p>{h.explanation&&<p>Explanation · {h.explanation}</p>}
      {h.followUpDate&&<p>Follow up {h.followUpDate}</p>}<small>{h.actor}</small></div>)}
  </section>;
}
