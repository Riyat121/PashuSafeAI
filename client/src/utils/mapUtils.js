export const noida = [28.5355, 77.3910];
export const statuses = {
  pending: { label: 'Pending', color: '#b45309' },
  verified: { label: 'Verified', color: '#dc2626' },
  resolved: { label: 'Resolved', color: '#475569' },
  expired: { label: 'Expired', color: '#8491a3' },
};

export function toLeaflet(coords) {
  if (!Array.isArray(coords) || coords.length !== 2) return null;
  const [lng, lat] = coords;
  return Number.isFinite(lat) && Math.abs(lat) <= 90 &&
    Number.isFinite(lng) && Math.abs(lng) <= 180 ? [lat, lng] : null;
}

export function incidentStatus(status, expiresAt, now = Date.now()) {
  return status === 'verified' && !(Date.parse(expiresAt) > now) ? 'expired' : status;
}

export function markerStatus(row, now) {
  if (!Object.hasOwn(statuses, row.status)) return null;
  return incidentStatus(row.status, row.expiresAt, now);
}

export function distanceMeters([a,b], [c,d]) {
  const rad = Math.PI / 180;
  const h = Math.sin((c-a)*rad/2)**2 +
    Math.cos(a*rad)*Math.cos(c*rad)*Math.sin((d-b)*rad/2)**2;
  return 12742000 * Math.asin(Math.sqrt(Math.min(1, h)));
}

export function formatDistance(m) {
  if (!Number.isFinite(m) || m < 0) return '—';
  return m < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(2) + ' km';
}

export const clearFilters = { search: '', animalType: '', source: '', status: '', scope: 'all' };

export function mapRows(records, { demo, origin, nearby, radius, filters, now }) {
  const result = [];
  for (const row of records) {
    if (Boolean(row.simulated) !== demo) continue;
    const position = toLeaflet(row.location?.coordinates);
    const status = markerStatus(row, now);
    if (!position || !status) continue;
    const distance = origin ? (nearby && !demo && Number.isFinite(row.distanceInMeters)
      ? row.distanceInMeters : distanceMeters(origin, position)) : null;
    if (nearby && (status !== 'verified' || distance == null || distance > radius)) continue;
    if (filters.scope === 'active' && status !== 'verified') continue;
    if (filters.scope === 'history' && !['resolved', 'expired'].includes(status)) continue;
    if (filters.status && status !== filters.status) continue;
    if (filters.source && filters.source !== row.source) continue;
    if (filters.animalType && filters.animalType !== row.animalType) continue;
    const text = [row.roadName, row.address, row.animalType, row._id].join(' ').toLowerCase();
    if (!text.includes(filters.search.trim().toLowerCase())) continue;
    result.push({ ...row, position, status, distance });
  }
  return origin ? result.sort((a,b) => a.distance - b.distance) : result;
}

export function startPolling(run, interval, tab = document, clock = window) {
  const tick = () => { if (!tab.hidden) run(); };
  const initial = clock.setTimeout(tick, 0);
  const timer = clock.setInterval(tick, interval);
  tab.addEventListener('visibilitychange', tick);
  return () => {
    clock.clearTimeout(initial);
    clock.clearInterval(timer);
    tab.removeEventListener('visibilitychange', tick);
  };
}

export const canonicalRows = rows => [...new Map(rows.map(row=>[row._id,row])).values()];
