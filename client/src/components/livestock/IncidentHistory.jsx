import {ist} from '../analytics/time.js';
export default function IncidentHistory({animal:a,demo}){
  return <section className="stock-sheet space-y-3"><h2>Confirmed incident history</h2>
    {a.history.map((r,i)=><div key={r._id} className="history-event">
      <h3>{i+1} · {ist(r.reportedAt)} IST {r.isRecurring&&'· Recurring location'}</h3>
      <p>{r.roadName||r.location.coordinates.join(', ')} · {r.status}</p>
      <p>Owner at sighting · {r.ownerName}</p>
      {demo?r._id:<a className="text-indigo-700" href={'/incidents?incident='+r._id}>{r._id}</a>}</div>)}
    {!a.history.length&&<p>No verified sightings linked by an officer.</p>}
    <details><summary>Identification audit ({a.decisions.length})</summary>
      {a.decisions.map((d,i)=><p className="mt-2" key={i}>{ist(d.at)} · {d.incidentId} · {d.action} · {d.method} · {d.notes} · {d.actor}</p>)}</details>
  </section>;
}
