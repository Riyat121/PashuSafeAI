import {useState} from 'react';
import PeakHoursChart from './PeakHoursChart.jsx';
import {ist} from './time.js';
export default function InterventionComparison({item}){
  const [index,set]=useState(0);
  const p=item.periods[index];
  return <section className="sheet space-y-2">
    <h2>{item.work.type} · {ist(item.work.date)}</h2>
    <p>{item.work.notes}</p>
    <select aria-label="Comparison period" value={index} onChange={e=>set(+e.target.value)}>
      <option value="0">7 days each side</option><option value="1">14 days each side</option></select>
    {p.complete?<><div className="comparison" aria-hidden="true"><span>Before <b>{p.before}</b></span><span>After <b>{p.after}</b></span></div><strong className="block"><span className="sr-only">Before {p.before} · After {p.after} · </span>{p.change==null?'No baseline for percentage':p.change+'% change'}</strong>
      <PeakHoursChart title="Confirmed cases" data={[{name:'Before',count:p.before},{name:'After',count:p.after}]}/></>:
      <p>Monitoring in progress · Before {p.before} · After available {ist(p.until)}</p>}
    <p className="text-xs text-slate-500">Recorded sightings only. Coverage and trip exposure are unknown. A change cannot establish impact.</p>
  </section>;
}
