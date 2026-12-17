import { formatDate } from '../../utils/formatDate.js';
import StatusBadge from '../common/StatusBadge.jsx';
import { toLeaflet } from '../../utils/mapUtils.js';

export function ReportFacts({ row, compact }) {
  const coords = toLeaflet(row.location?.coordinates);
  return <>
    {!compact && <strong className="capitalize">{row.animalType} × {row.latestAnimalCount ?? row.animalCount}
          <small className="block text-xs font-medium normal-case">{row.reportCount ?? 1} {(row.reportCount??1)===1?'report':'reports'}{row.isRecurring?' / Recurring location':''}</small></strong>}
    <div className="text-xs text-slate-500">{row.source === 'ai' ? 'AI' : row.source}
      {Number.isFinite(row.confidence) && ' · '+Math.round(row.confidence*100)+'% confidence'}</div>
    <div className="mt-1">{row.roadName || row.address || 'Road not provided'}</div>
    <div className="text-xs text-slate-500">{coords?.map(v=>v.toFixed(5)).join(', ') || 'Coordinates unavailable'}</div>
  </>;
}

export default function PendingIncidents({ rows, open }) {
  return <div className="overflow-x-auto">
    <table className="mobile-records w-full text-left text-sm">
      <thead className="bg-slate-50 text-xs text-slate-600"><tr>
        {['Incident / reported','Animal & location','Status','Simulated team',''].map(label => <th key={label} className="p-4">{label}</th>)}
      </tr></thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map(row => <tr className="hover:bg-slate-50" key={row._id}>
          <td data-field="Incident / reported" className="p-4"><code className="text-xs">{row._id}</code><div className="mt-1 text-xs text-slate-500">{formatDate(row.reportedAt)}</div></td>
          <td data-field="Animal & location" className="max-w-64 p-4 wrap-anywhere"><ReportFacts row={row}/></td>
          <td data-field="Status" className="p-4"><StatusBadge status={row.status} expiresAt={row.expiresAt}/></td>
          <td data-field="Simulated team" className="p-4">{row.assignedTeam || '—'}</td>
          <td data-field="Actions" className="p-4"><button className="font-semibold text-indigo-700" onClick={() => open(row._id)}>Review</button></td>
        </tr>)}
      </tbody>
    </table>
  </div>;
}
