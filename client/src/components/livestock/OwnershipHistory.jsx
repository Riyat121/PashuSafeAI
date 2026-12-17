import {ist} from '../analytics/time.js';
import {OwnerOptions} from './OwnerProfile.jsx';
export default function OwnershipHistory({animal:a,data,busy,submit}){
  return <section className="stock-sheet space-y-3"><h2>Ownership timeline</h2>
    {a.ownershipHistory.map((h,i)=><div key={i} className="history-event"><b>{h.name}</b><p>Effective {ist(h.effectiveAt)} IST · {h.notes}</p>
      <small>Recorded {ist(h.at)} · {h.actor}</small></div>)}
    <details><summary>{a.currentOwner?'Record transfer':'Link verified owner'}</summary>
      <form className="mt-3 grid gap-2" onSubmit={e=>{e.preventDefault();submit('transfer',e.target);}}>
        <label>New verified owner<select name="ownerId" required><option value="">Choose owner</option>
          <OwnerOptions owners={data.owners.filter(o=>o.ownerId!==a.currentOwner?.ownerId)}/></select></label>
        <label>Effective time · IST (default now)<input name="effective" type="datetime-local"/></label>
        <label>Verification notes<textarea name="notes" required maxLength={500}/></label>
        <label><input type="checkbox" required/> I verified the ownership change</label>
        <button className="stock-button" disabled={busy}>Save ownership</button>
      </form></details>
  </section>;
}
