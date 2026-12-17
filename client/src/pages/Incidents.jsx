import { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ChevronRight, MapPin, ScanLine, X } from 'lucide-react';
import Button from '../components/common/Button.jsx';
import EmptyState from '../components/common/EmptyState.jsx';
import ErrorState from '../components/common/ErrorState.jsx';
import Loader from '../components/common/Loader.jsx';
import StatusBadge from '../components/common/StatusBadge.jsx';
import {
  clearSelectedIncident,
  fetchIncidentById,
  fetchIncidents,
  setFilters,
} from '../redux/slices/incidentSlice.js';
import { formatCoordinate, formatDate } from '../utils/formatDate.js';

const animalTypes = ['cow', 'buffalo', 'dog', 'goat', 'horse', 'sheep', 'other'];
const statuses = ['pending', 'verified', 'resolved', 'rejected'];
const sources = ['manual', 'ai', 'patrol', 'fleet'];

function IncidentDetail({ incident, loading, error, onClose }) {
  if (loading) {
    return <div className="rounded-lg border border-slate-200 bg-white p-5"><Loader label="Loading incident details…" /></div>;
  }
  if (error) {
    return (
      <section className="relative rounded-lg border border-red-200 bg-white">
        <button type="button" className="absolute right-3 top-3 rounded p-1 text-slate-500 hover:bg-slate-100" onClick={onClose} aria-label="Close incident detail"><X size={17} /></button>
        <ErrorState title="Incident details unavailable" message={error} />
      </section>
    );
  }
  if (!incident) return null;

  const coordinates = incident.location?.coordinates || [];
  return (
    <section className="rounded-lg border border-indigo-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-brand">Incident detail</p>
          <h2 className="mt-1 text-base font-semibold capitalize text-slate-900">{incident.animalType} report</h2>
        </div>
        <button type="button" className="rounded p-1 text-slate-500 hover:bg-slate-100" onClick={onClose} aria-label="Close incident detail"><X size={17} /></button>
      </div>
      <div className="mt-4 grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
        <p><span className="block text-slate-500">Record ID</span><span className="mt-1 block break-all font-mono text-slate-800">{incident._id}</span></p>
        <p><span className="block text-slate-500">Status</span><span className="mt-1 block"><StatusBadge status={incident.status} expiresAt={incident.expiresAt} /></span></p>
        <p><span className="block text-slate-500">Reported</span><span className="mt-1 block text-slate-800">{formatDate(incident.reportedAt)}</span></p>
        <p><span className="block text-slate-500">Source / confidence</span><span className="mt-1 block capitalize text-slate-800">{incident.source || '—'}{Number.isFinite(incident.confidence) ? ` / ${Math.round(incident.confidence * 100)}%` : ''}</span></p>
        <p className="sm:col-span-2"><span className="block text-slate-500">Location</span><span className="mt-1 inline-flex items-center gap-1 text-slate-800"><MapPin size={13} />{incident.address || `${formatCoordinate(coordinates[1])}, ${formatCoordinate(coordinates[0])}`}</span></p>
        {incident.roadName ? <p><span className="block text-slate-500">Road</span><span className="mt-1 block text-slate-800">{incident.roadName}</span></p> : null}
        {incident.description ? <p className="sm:col-span-2"><span className="block text-slate-500">Description</span><span className="mt-1 block text-slate-800">{incident.description}</span></p> : null}
      </div>
    </section>
  );
}

function Incidents() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const incidentId = searchParams.get('incident');
  const [page, setPage] = useState(1);
  const {
    incidents,
    totalRecords,
    totalPages,
    loading,
    error,
    filters,
    selectedIncident,
    selectedIncidentLoading,
    selectedIncidentError,
  } = useSelector((state) => state.incidents);
  const activeFilters = useMemo(
    () => ({ ...filters }),
    [filters.animalType, filters.status, filters.source],
  );

  useEffect(() => {
    dispatch(fetchIncidents({ page, limit: 10, filters: activeFilters }));
  }, [dispatch, page, activeFilters]);

  useEffect(() => {
    if (incidentId) dispatch(fetchIncidentById(incidentId));
    else dispatch(clearSelectedIncident());
    return () => dispatch(clearSelectedIncident());
  }, [dispatch, incidentId]);

  const updateFilter = (field, value) => {
    dispatch(setFilters({ [field]: value }));
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand">Field reports</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">Incident management</h2>
          <p className="mt-2 text-sm text-slate-500">Browse and filter actual incident records from the backend.</p>
        </div>
        <Button as={Link} to="/detection" className="w-full sm:w-auto"><ScanLine size={16} /> New AI report</Button>
      </div>

      {incidentId ? (
        <IncidentDetail
          incident={selectedIncident}
          loading={selectedIncidentLoading}
          error={selectedIncidentError}
          onClose={() => {
            dispatch(clearSelectedIncident());
            navigate('/incidents', { replace: true });
          }}
        />
      ) : null}

      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">All incidents</h3>
            <p className="mt-1 text-xs text-slate-500">{totalRecords.toLocaleString()} total records</p>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <label className="sr-only" htmlFor="filter-animal">Filter by animal type</label>
            <select id="filter-animal" value={filters.animalType} onChange={(event) => updateFilter('animalType', event.target.value)} className="h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-700">
              <option value="">All animals</option>{animalTypes.map((animal) => <option key={animal} value={animal}>{animal}</option>)}
            </select>
            <label className="sr-only" htmlFor="filter-status">Filter by status</label>
            <select id="filter-status" value={filters.status} onChange={(event) => updateFilter('status', event.target.value)} className="h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-700">
              <option value="">All statuses</option>{statuses.map((status) => <option key={status} value={status}>{status}</option>)}
            </select>
            <label className="sr-only" htmlFor="filter-source">Filter by source</label>
            <select id="filter-source" value={filters.source} onChange={(event) => updateFilter('source', event.target.value)} className="h-9 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-700">
              <option value="">All sources</option>{sources.map((source) => <option key={source} value={source}>{source}</option>)}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="min-h-64"><Loader label="Loading incidents…" className="min-h-64" /></div>
        ) : error ? (
          <ErrorState title="Incidents could not be loaded" message={error} onRetry={() => dispatch(fetchIncidents({ page, limit: 10, filters: activeFilters }))} />
        ) : incidents.length === 0 ? (
          <EmptyState title="No matching incidents" description="Try changing the filters or wait for a new report to be created." />
        ) : (
          <div className="scrollbar-thin overflow-x-auto">
            <table className="mobile-records w-full min-w-[900px] text-left">
              <thead className="bg-slate-50 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                <tr>
                  <th className="px-5 py-3">Animal</th><th className="px-5 py-3">Location</th><th className="px-5 py-3">Source</th><th className="px-5 py-3">Confidence</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Reported</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {incidents.map((incident) => {
                  const coordinates = incident.location?.coordinates || [];
                  return (
                    <tr key={incident._id} className="hover:bg-slate-50/70">
                      <td data-field="Animal" className="px-5 py-3.5"><p className="text-xs font-semibold capitalize text-slate-900">{incident.animalType}</p><p className="mt-1 text-[11px] text-slate-500">{incident.latestAnimalCount ?? incident.animalCount} animal{(incident.latestAnimalCount ?? incident.animalCount) === 1 ? '' : 's'}</p></td>
                      <td data-field="Location" className="max-w-[230px] px-5 py-3.5"><p className="truncate text-xs text-slate-700">{incident.address || `${formatCoordinate(coordinates[1])}, ${formatCoordinate(coordinates[0])}`}</p><p className="mt-1 truncate text-[11px] text-slate-400">{incident.roadName || 'No road name provided'}</p></td>
                      <td data-field="Source" className="px-5 py-3.5 text-xs capitalize text-slate-600">{incident.source}</td>
                      <td data-field="Confidence" className="px-5 py-3.5 text-xs text-slate-600">{Number.isFinite(incident.confidence) ? `${Math.round(incident.confidence * 100)}%` : '—'}</td>
                      <td data-field="Status" className="px-5 py-3.5"><StatusBadge status={incident.status} expiresAt={incident.expiresAt} /></td>
                      <td data-field="Reported" className="whitespace-nowrap px-5 py-3.5 text-xs text-slate-500">{formatDate(incident.reportedAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-col gap-3 border-t border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <p className="text-xs text-slate-500">
            {totalRecords === 0 ? 'No pages' : `Page ${page} of ${totalPages}`}
          </p>
          <div className="flex gap-2">
            <Button type="button" variant="secondary" className="min-h-8 px-3 text-xs" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)}>
              <ChevronLeft size={14} /> Previous
            </Button>
            <Button type="button" variant="secondary" className="min-h-8 px-3 text-xs" disabled={page >= totalPages || loading} onClick={() => setPage((value) => value + 1)}>
              Next <ChevronRight size={14} />
            </Button>
          </div>
        </div>
      </section>
      <Link to="/" className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-brand"><ArrowLeft size={13} /> Back to overview</Link>
    </div>
  );
}

export default Incidents;
