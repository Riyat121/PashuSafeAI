import { formatDate } from '../../utils/formatDate.js';

export default function IncidentTimeline({ row }) {
  return <section>
    <h3 className="mb-3 font-semibold">Activity timeline</h3>
    <ol className="case-history space-y-4 border-l-2 border-indigo-100 pl-4 text-sm">
      <li>Report received · {formatDate(row.reportedAt)}</li>
      {row.statusHistory?.map((entry,i) => <li key={i} className="wrap-anywhere">
        <strong className="capitalize">{entry.action}</strong> · {formatDate(entry.timestamp)}
        <div className="text-xs text-slate-500">{entry.previousStatus} → {entry.newStatus} · Officer {entry.changedBy}</div>
        {entry.team && <div>Simulated team · {entry.team}</div>}
        {entry.resolutionType && <div>{entry.resolutionType.replaceAll('_',' ')}</div>}
        <p className="mt-1 whitespace-pre-wrap">{entry.notes}</p>
      </li>)}
    </ol>
    {!row.statusHistory?.length && row.status !== 'pending' && <p>Earlier review history unavailable.</p>}
  </section>;
}
