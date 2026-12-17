export default function AnalyticsOverview({data:d}){
  const rows=[['Confirmed',d.confirmed],['Active',d.active],['Resolved',d.resolved],['Pending',d.pending],
    ['Recurring',d.recurring],['Recurrence',d.recurrenceRate==null?'—':d.recurrenceRate+'%']];
  return <section className="sheet">
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6">
      {rows.map(([key,value])=><div key={key} className="border-l-2 border-indigo-200 pl-3">
        <div className="text-xs font-medium text-slate-500">{key}</div>
        <strong className="text-2xl tabular-nums">{value}</strong></div>)}
    </div>
    <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 border-t border-slate-100 pt-3 text-xs text-slate-600">
      <span>{d.incidentCount} distinct cases · {d.reportCount} associated reports</span>
      <span>Resolution in minutes · mean {d.averageMinutes??'—'} / median {d.medianMinutes??'—'}</span>
      {d.peak&&<span>Most frequent · {d.dominant} · peak {d.peak.name}:00 IST</span>}
    </div>
  </section>;
}
