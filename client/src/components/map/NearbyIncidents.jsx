import { Dog, PawPrint, ChevronRight } from 'lucide-react';
import { formatDistance, statuses } from '../../utils/mapUtils.js';
import { formatDate } from '../../utils/formatDate.js';

export default function NearbyIncidents({ rows, select, origin, loading, error }) {
  return <div className="map-list scrollbar-thin">
    {!rows.length && <div className="p-6 text-center text-slate-500">
      {loading ? 'Loading incidents…' : error ? 'No data available. Retry with refresh.' : 'No incidents match this view.'}
    </div>}
    {rows.map(row => {
      const status = statuses[row.status];
      const Icon = row.animalType === 'dog' ? Dog : PawPrint;
      return <button key={row._id} onClick={() => select(row)} className="flex w-full items-center gap-3 border-b border-slate-100 p-4 text-left hover:bg-indigo-50">
        <span className="grid size-9 shrink-0 place-items-center rounded-full" style={{ color:status.color, background:status.color+'13' }}><Icon size={17}/></span>
        <span className="grid min-w-0 flex-1 gap-1">
          <span className="flex justify-between gap-1 font-semibold capitalize">{row.animalType} × {row.latestAnimalCount ?? row.animalCount}
          <small className="block text-xs font-medium normal-case">{row.reportCount ?? 1} {(row.reportCount??1)===1?'report':'reports'}{row.isRecurring?' / Recurring location':''}</small>
            <span style={{ color:status.color }} className="text-xs">{status.label}</span></span>
          <span className="truncate text-slate-600">{row.address || row.roadName || row.position.map(n=>n.toFixed(4)).join(', ')}</span>
          <span className="text-[11px] text-slate-500">{row.simulated && 'Demo · '}{origin ? formatDistance(row.distance) + ' · ' : ''}{formatDate(row.reportedAt)}</span>
        </span>
        <ChevronRight size={14} className="text-slate-400"/>
      </button>;
    })}
  </div>;
}
