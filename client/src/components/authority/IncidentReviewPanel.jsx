import StreetLayer from '../map/StreetLayer.jsx';
import IncidentAnimals from '../livestock/IncidentAnimals.jsx';
import '../../pages/livestock.css';
import {authApi} from '../../services/authApi.js';
function Preview({incident,evidence:{id,expiresAt}}) {
  const [url,setUrl]=useState('');
  useEffect(()=>{
    const controller=new AbortController();
    let src;
    const release=()=>{controller.abort();if(src) URL.revokeObjectURL(src);};
    const timer=setTimeout(()=>{release();setUrl('');},Math.max(0,Date.parse(expiresAt)-Date.now()));
    authApi.image(incident,id,controller.signal).then(blob=>{
      if (!controller.signal.aborted && Date.parse(expiresAt)>Date.now()) {
        src=URL.createObjectURL(blob);
        setUrl(src);
      }
    }).catch(()=>{});
    return ()=>{clearTimeout(timer);release();};
  },[incident,id,expiresAt]);
  return url ? <figure><img className="max-h-56 rounded-lg" src={url} alt="Temporary animal crop"/>
    <figcaption>Evidence expires {formatDate(expiresAt)}</figcaption></figure> : <p>Preview unavailable</p>;
}
import { useEffect,useRef,useState } from 'react';
import { MapContainer,CircleMarker } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { X } from 'lucide-react';
import { incidentStatus,toLeaflet } from '../../utils/mapUtils.js';
import { formatDate } from '../../utils/formatDate.js';
import Button from '../common/Button.jsx';
import StatusBadge from '../common/StatusBadge.jsx';
import { ReportFacts } from './PendingIncidents.jsx';
import AssignTeamModal from './AssignTeamModal.jsx';
import ResolveIncidentModal from './ResolveIncidentModal.jsx';
import IncidentTimeline from './IncidentTimeline.jsx';

const actions = {
  verified:['Verify','verificationNotes'], rejected:['Reject','rejectionReason'],
  assigned:['Assign team','notes'], resolved:['Resolve','resolutionNotes'],
  reconfirmed:['Reconfirm','verificationNotes'],
};

export default function IncidentReviewPanel({row,close,save,teams,types}) {
  const dialog = useRef(null);
  const [action,choose] = useState('');
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const position = toLeaflet(row.location?.coordinates);
  const status = incidentStatus(row.status,row.expiresAt);
  const options = { pending:['verified','rejected'], verified:['assigned','resolved'],
    expired:['reconfirmed','resolved'] }[status] || [];

  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => node.close();
  },[]);
  useEffect(() => { choose(''); setError(''); },[status,row.assignedTeam]);
  async function submit(e) {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    const body = action === 'assigned' ? {...values,previousTeam:row.assignedTeam || null} : {...values,status:action};
    setBusy(true);
    setError('');
    try {
      await save(row._id,body);
      choose('');
    } catch (err) {
      setError(err.response?.data?.message || 'Change not confirmed. Check the timeline before retrying.');
    } finally { setBusy(false); }
  }
  return <dialog ref={dialog} aria-label="Review incident" onCancel={e=>{e.preventDefault();if (!busy) close();}}
    className="ml-auto h-dvh max-h-dvh w-full max-w-lg space-y-5 overflow-auto bg-white p-6 text-sm text-slate-800 backdrop:bg-slate-950/40">
    <header className="flex items-center justify-between">
      <div><h2 className="text-xl font-bold">Incident review</h2><code className="text-xs">{row._id}</code></div>
      <button aria-label="Close review" disabled={busy} onClick={close}><X size={19}/></button>
    </header>
    <div className="space-y-2 wrap-anywhere rounded-xl border-l-4 border-indigo-600 bg-indigo-50 p-4">
      <h3 className="text-xl font-bold capitalize">{row.animalType} × {row.latestAnimalCount ?? row.animalCount} · {row.reportCount ?? 1} report{row.reportCount > 1 ? 's' : ''}</h3>
      <StatusBadge status={row.status} expiresAt={row.expiresAt}/>
      <div><ReportFacts compact row={row}/></div>
      {row.roadName && row.address && <p>{row.address}</p>}
      <p>First reported {formatDate(row.reportedAt)} / Last observed {formatDate(row.lastSeenAt || row.reportedAt)}</p>
      <p>{row.reportCount>1?'Duplicate reports grouped':'Independent incident'} {row.roadId} {row.roadDirection}</p>
      {row.previousIncidentId && <p>Previous case {row.previousIncidentId} resolved {formatDate(row.previous?.resolvedAt)}. Confirmed recurrences {row.recurrenceCount||0}</p>}
      {row.reports?.length>0 && <details><summary>Recent reports (up to 30)</summary>
        {row.reports.map((r,i)=><p key={i}>{formatDate(r.observedAt)} / {r.source} / {r.animalCount} animals</p>)}</details>}
      {row.expiresAt && row.status==='verified' && <p>Warning expiry · {formatDate(row.expiresAt)}</p>}
      {row.assignedTeam && <p>Simulated · {row.assignedTeam} · {formatDate(row.assignedAt)}</p>}
    </div>
    {position && <MapContainer center={position} zoom={15} scrollWheelZoom={false} className="h-44 rounded-lg">
      <StreetLayer/>
      <CircleMarker center={position} radius={8} pathOptions={{color:'#4338ca',fillOpacity:0.7}}/>
    </MapContainer>}
    <section className="rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-900">
      <strong>Evidence</strong>
      {row.description && <p className="wrap-anywhere">Reporter description · {row.description}</p>}
      {row.reports?.some(r=>r.evidence) ? row.reports.filter(r=>r.evidence).map(r=>
        <Preview key={r.evidence.id} incident={row._id} evidence={r.evidence}/>) : <p>Image evidence unavailable.</p>}
      <p>Confirm obstruction and ownership independently.</p>
    </section>
    {!action && <div className="sticky bottom-0 z-[1050] flex flex-wrap gap-2 border-t border-indigo-100 bg-white py-3">{options.map(key =>
      <Button key={key} variant={key==='rejected'?'danger':'primary'} onClick={()=>choose(key)}>{actions[key][0]}</Button>)}</div>}
    {action && options.includes(action) && <form className="space-y-3 rounded-lg border border-slate-200 p-4" onSubmit={submit}>
      <h3 className="font-semibold">{actions[action][0]}</h3>
      {action==='assigned' && <AssignTeamModal teams={teams} current={row.assignedTeam}/>}
      {action==='resolved' && <ResolveIncidentModal types={types}/>}
      <label className="block">{action==='rejected'?'Rejection reason':'Officer notes'}
        <textarea name={actions[action][1]} required maxLength={1000} rows={3} className="mt-1 w-full rounded-lg border border-slate-300 p-2"/>
      </label>
      <label className="flex gap-2 text-xs"><input type="checkbox" required/>I have reviewed this report and confirm this action.</label>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <div className="flex gap-2"><Button disabled={busy} type="submit">{busy?'Saving…':'Confirm '+actions[action][0].toLowerCase()}</Button>
        <Button type="button" disabled={busy} variant="secondary" onClick={()=>{choose('');setError('');}}>Cancel</Button></div>
    </form>}
    <IncidentAnimals row={row}/>
    <IncidentTimeline row={row}/>
  </dialog>;
}
