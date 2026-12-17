import { ArrowUpRight, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import EmptyState from '../common/EmptyState.jsx';
import ErrorState from '../common/ErrorState.jsx';
import Loader from '../common/Loader.jsx';
import StatusBadge from '../common/StatusBadge.jsx';
import { formatCoordinate, formatDate } from '../../utils/formatDate.js';

function getLocation(incident) {
  if (incident.address) return incident.address;
  const coordinates = incident.location?.coordinates;
  if (!Array.isArray(coordinates) || coordinates.length !== 2) return 'Location unavailable';
  return `${formatCoordinate(coordinates[1])}, ${formatCoordinate(coordinates[0])}`;
}

function RecentIncidents({ incidents, loading, error, onRetry }) {
  return (
    <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Recent incidents</h2>
          <p className="mt-1 text-xs text-slate-500">Latest reports received by the system</p>
        </div>
        <Link
          to="/incidents"
          className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:text-indigo-800"
        >
          View all <ArrowUpRight size={14} aria-hidden="true" />
        </Link>
      </div>
      {loading ? (
        <div className="space-y-4 p-5">
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="flex gap-4">
              <div className="skeleton h-4 w-20 rounded" />
              <div className="skeleton h-4 flex-1 rounded" />
              <div className="skeleton h-4 w-16 rounded" />
            </div>
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={onRetry} />
      ) : incidents.length === 0 ? (
        <EmptyState
          title="No incident reports yet"
          description="Verified and AI-assisted reports will appear here as soon as the first incident is recorded."
        />
      ) : (
        <div className="scrollbar-thin overflow-x-auto">
          <table className="mobile-records w-full min-w-[790px] text-left">
            <thead className="bg-slate-50 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
              <tr>
                <th className="px-5 py-3">Animal</th>
                <th className="px-5 py-3">Location</th>
                <th className="px-5 py-3">Source / confidence</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Reported</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {incidents.map((incident) => (
                <tr key={incident._id} className="hover:bg-slate-50/70">
                  <td data-field="Animal" className="whitespace-nowrap px-5 py-3.5">
                    <p className="text-[13px] font-semibold capitalize text-slate-900">{incident.animalType}</p>
                    <p className="mt-0.5 text-xs text-slate-500">{incident.latestAnimalCount ?? incident.animalCount} reported</p>
                  </td>
                  <td data-field="Location" className="max-w-[220px] px-5 py-3.5">
                    <span className="inline-flex items-center gap-1.5 truncate text-xs text-slate-600">
                      <MapPin size={13} className="shrink-0 text-slate-400" />
                      {getLocation(incident)}
                    </span>
                    {incident.roadName ? <p className="mt-1 truncate pl-5 text-[11px] text-slate-400">{incident.roadName}</p> : null}
                  </td>
                  <td data-field="Source / confidence" className="whitespace-nowrap px-5 py-3.5">
                    <span className="text-xs capitalize text-slate-700">{incident.source || '—'}</span>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {Number.isFinite(incident.confidence) ? `${Math.round(incident.confidence * 100)}% confidence` : '—'}
                    </p>
                  </td>
                  <td data-field="Status" className="whitespace-nowrap px-5 py-3.5"><StatusBadge status={incident.status} expiresAt={incident.expiresAt} /></td>
                  <td data-field="Reported" className="whitespace-nowrap px-5 py-3.5 text-xs text-slate-500">{formatDate(incident.reportedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default RecentIncidents;
