import AnimalQRCode from './AnimalQRCode.jsx';
import MovementHistoryMap from './MovementHistoryMap.jsx';
import OwnershipHistory from './OwnershipHistory.jsx';
import IncidentHistory from './IncidentHistory.jsx';
import OwnerProfile from './OwnerProfile.jsx';
import OwnerFollowUpPanel from './OwnerFollowUpPanel.jsx';
import {ist} from '../analytics/time.js';

export default function AnimalProfile({animal:a,data,demo,busy,save}){
  function submit(action,form){
    save('/'+a.animalId+'/actions',{...Object.fromEntries(new FormData(form)),version:a.version,action});
  }
  const last=a.history.at(-1);
  return <div className="space-y-4">
    <section className="stock-sheet identity grid items-center gap-4 md:grid-cols-[minmax(0,1fr)_220px]">
      <div className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-indigo-800">{a.registrationStatus.replaceAll('_',' ')} · {a.species}</p>
        <h1 className="text-2xl font-bold">{a.animalId}</h1>
        <div className="flex flex-wrap gap-2"><strong>Ear tag · {a.earTagId || 'No tag'}</strong><strong>Sightings · {a.repeat.total}</strong></div>
        <p>{[a.breed,a.colour,a.gender,a.approximateAge!=null&&a.approximateAge+' years'].filter(Boolean).join(' · ')}</p>
        <p><b>Identifying marks</b> · {a.distinguishingFeatures || "None recorded"}</p><p>{a.registeredLocality||'Locality unavailable'} · Registered {ist(a.registrationDate)}</p>
        <OwnerProfile owner={a.currentOwner}/><p>Ownership · {a.ownershipStatus}</p>
      </div><AnimalQRCode animal={a} demo={demo}/>
    </section>
    <section className="stock-sheet flex flex-wrap gap-4"><b>{a.repeat.total} confirmed sightings</b>
      <span>{a.repeat.week} in 7 days</span><span>{a.repeat.month} in 30 days</span>
      {last&&<span>Last seen {ist(last.reportedAt)} IST</span>}
      {a.repeat.review&&<b className="text-amber-800">Administrative review · {a.repeat.threshold}+ in {a.repeat.days} days</b>}</section>
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <div className="min-w-0 space-y-4"><MovementHistoryMap animal={a}/><IncidentHistory animal={a} demo={demo}/></div>
      <div className="min-w-0 space-y-4"><OwnershipHistory animal={a} {...{data,busy,submit}}/><OwnerFollowUpPanel animal={a} {...{data,busy,submit}}/></div>
    </div>
  </div>;
}
