import { useEffect, useMemo, useState } from 'react';
import { latLng } from 'leaflet';
import { ListFilter, RefreshCw, Route, Scan, X } from 'lucide-react';
import HazardMap from '../components/map/HazardMap.jsx';
import MapFilters from '../components/map/MapFilters.jsx';
import NearbyIncidents from '../components/map/NearbyIncidents.jsx';
import useGeolocation from '../hooks/useGeolocation.js';
import useNearbyIncidents from '../hooks/useNearbyIncidents.js';
import { demoOrigin } from '../data/noidaScenario.js';
import { clearFilters, mapRows, toLeaflet } from '../utils/mapUtils.js';
import './map.css';

function Workspace({ demo, switchMode }) {
  const [origin, setOrigin] = useState(demo ? demoOrigin : null);
  const [nearby, setNearby] = useState(false);
  const [radius, setRadius] = useState(2000);
  const [filters, change] = useState(clearFilters);
  const [open, setOpen] = useState(() => window.innerWidth >= 768);
  const [full, setFull] = useState(false);
  const [focus, setFocus] = useState(null);
  const [frame, setFrame] = useState(null);
  const [gpsError, setGpsError] = useState('');
  const [now, setNow] = useState(Date.now);
  const gps = useGeolocation();
  const data = useNearbyIncidents(demo, nearby ? origin : null, nearby ? radius : null);
  const rows = useMemo(() => mapRows(data.rows, { demo, origin, nearby, radius, filters, now }),
    [data.rows, demo, origin, nearby, radius, filters, now]);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const next = Math.min(...data.rows.map(r => Date.parse(r.expiresAt)).filter(t => t > now));
    const id = Number.isFinite(next)
      ? setTimeout(tick, Math.min(Math.max(0, next-Date.now()+5), 2147483647)) : null;
    document.addEventListener('visibilitychange', tick);
    return () => { clearTimeout(id); document.removeEventListener('visibilitychange', tick); };
  }, [data.rows, now]);

  useEffect(() => {
    if (!full) return;
    const escape = e => { if (e.key === 'Escape') setFull(false); };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [full]);

  function showRadius(point, metres) {
    setFocus(null);
    setFrame({ bounds:latLng(point).toBounds(metres * 2) });
  }

  function showNearby(point) {
    setOrigin(point);
    setNearby(true);
    change(clearFilters);
    showRadius(point, radius);
  }

  useEffect(() => {
    if (!gps.position) return;
    const point = toLeaflet([gps.position.longitude, gps.position.latitude]);
    gps.stopWatching();
    if (point) showNearby(point);
    else setGpsError('Invalid GPS coordinates. Try again.');
  }, [gps.position]);

  function locate() {
    if (demo) return showNearby(demoOrigin);
    setGpsError('');
    gps.startWatching();
  }

  function select(row) {
    if (window.innerWidth < 768) setOpen(false);
    setFocus({ id:row._id });
  }

  const notices = [
    gpsError || (gps.error && (gps.error.includes('denied') ? 'Location permission denied. You can still browse incidents.' : 'Location unavailable. Try HTTPS or localhost and check GPS.')),
    gps.status === 'requesting' && 'Waiting for location…',
    data.error && (data.error + (data.updated ? ' Showing last known results.' : '')),
    data.invalid > 0 && data.invalid + ' invalid records skipped.',
    data.limited && (nearby ? 'Nearest 300 results only.' : 'Filters cover the latest 300 records only.'),
  ].filter(Boolean);

  return <section className={'hazards' + (full ? ' expanded' : '')}>
    <header className="map-toolbar">
      <button aria-expanded={open} onClick={() => setOpen(!open)}><ListFilter size={16}/>Incidents ({rows.length})</button>
      <span className={'map-source ' + (demo ? 'fiction' : '')}>{demo ? 'Simulation · Noida' : 'Database incidents'}</span>
      <span className="map-time" role="status">{data.loading ? 'Updating…' : data.updated ?
        'Updated ' + new Date(data.updated).toLocaleTimeString() : 'No update yet'}</span>
      <button disabled={data.loading} title="Refresh incidents" onClick={data.refresh}><RefreshCw className={data.loading ? 'animate-spin' : ''} size={15}/></button>
      <button className="scenario" onClick={switchMode}><Route size={15}/>{demo ? 'Return to database' : 'Explore Demo Scenario'}</button>
    </header>
    {notices.length > 0 && <div role="status" className="bg-amber-50 px-4 py-2 text-xs text-amber-900">{notices.join(' ')}</div>}
    <div className="map-body">
      {open && <aside className="map-panel">
        <div className="flex items-center justify-between px-4 pt-4">
          <strong className="text-sm">{nearby ? 'Nearby active hazards' : 'All locations'} · {rows.length}</strong>
          <button title="Close list" onClick={() => setOpen(false)}><X size={17}/></button>
        </div>
        <div className="flex items-center gap-2 px-4 pt-3">
          <button className="map-action flex-1" onClick={() => {
            if (nearby) { setNearby(false); change(clearFilters); }
            else if (origin) showNearby(origin);
            else locate();
          }}>{nearby ? 'All locations' : origin ? 'Nearby hazards' : 'Use current location'}</button>
          <select aria-label="Radius" value={radius} onChange={e => {
            const metres = Number(e.target.value);
            setRadius(metres);
            if (origin) showRadius(origin, metres);
          }}>
            {[500,1000,2000,5000,10000].map(m => <option value={m} key={m}>{m===500 ? '500 m' : m/1000+' km'}</option>)}
          </select>
        </div>
        {origin && <div className="px-4 pt-2 text-[11px] text-slate-500">Straight-line from {demo ? 'demo origin' : 'shared GPS fix'} · not road distance</div>}
        <MapFilters filters={filters} change={value => { setFocus(null); change(value); }} nearby={nearby}/>
        <button className="flex items-center gap-2 border-y border-slate-200 bg-slate-50 px-4 py-2 text-xs text-indigo-700" disabled={!rows.length}
          onClick={() => { setFocus(null); setFrame({ bounds: rows.map(r => r.position) }); if (window.innerWidth < 768) setOpen(false); }}>
          <Scan size={14}/> Fit {rows.length} matching incidents
        </button>
        <NearbyIncidents rows={rows} select={select} origin={origin} loading={data.loading} error={data.error}/>
      </aside>}
      <HazardMap {...{rows, focus, origin, radius, frame, demo, locate, full}} locating={gps.status === 'requesting'} toggleFull={() => setFull(!full)}/>
    </div>
  </section>;
}

export default function LiveMap() {
  const [demo, setDemo] = useState(false);
  return <Workspace key={String(demo)} demo={demo} switchMode={() => setDemo(!demo)}/>;
}
