import { EventEmitter } from 'node:events';
import Incident from '../models/incident.model.js';

export const changes = new EventEmitter();

export function publishIncident(type, row) {
  if (!row?._id) return;
  changes.emit('change', type, row);
}

// Only invalidate client caches. Coordinates, descriptions and images stay off the socket.
export function relayIncidents(io, restore = true) {
  const timers = new Map();
  let closed = false;
  function relay(type, row) {
    const id = String(row._id);
    if (type === 'updated') {
      io.to('operations').emit('incident:updated', { id, status:row.status });
      return;
    }
    clearTimeout(timers.get(id));
    timers.delete(id);
    const event = { id, status: type === 'expired' ? 'expired' : row.status };
    io.to('operations').emit('incident:' + type, event);
    if (type !== 'created') io.to('operations').emit('incident:updated', event);
    if (type === 'verified') schedule(row);
  }
  function schedule(row) {
    const id = String(row._id);
    if (closed || timers.has(id)) return;
    const delay = +new Date(row.expiresAt) - Date.now();
    if (!Number.isFinite(delay)) return;
    const handle = setTimeout(async () => {
      if (closed || timers.get(id) !== handle) return;
      try {
        const current = await Incident.findById(id).select('status expiresAt').lean();
        if (closed || timers.get(id) !== handle) return;
        timers.delete(id);
        if (current?.status === 'verified') {
          if (+current.expiresAt <= Date.now()) relay('expired', current);
          else schedule(current);
        }
      } catch {
        if (!closed && timers.get(id) === handle) {
          timers.delete(id);
          schedule({ _id:id, expiresAt: Date.now()+5000 });
        }
      }
    }, Math.max(0, Math.min(delay, 2147483647)));
    timers.set(id, handle.unref());
  }
  changes.on('change', relay);
  if (restore) Incident.find({ status:'verified', expiresAt:{ $gt:new Date() } })
    .select('expiresAt').lean().then(rows => rows.forEach(schedule))
    .catch(() => console.warn('Expiry restoration unavailable. Clients still check expiry locally.'));
  return () => {
    closed = true;
    changes.off('change', relay);
    timers.forEach(clearTimeout);
    timers.clear();
  };
}
