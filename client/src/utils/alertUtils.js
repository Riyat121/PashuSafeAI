import { distanceMeters, toLeaflet, markerStatus } from './mapUtils.js';
import { direction } from './distanceUtils.js';

const env = import.meta.env || {};
const config = [env.VITE_MONITOR_M, env.VITE_ADVISORY_M, env.VITE_NEAR_M, env.VITE_CLOSE_M]
  .map((v,i) => Number(v ?? [2000,1000,500,200][i]));
export const [radius, advisory, near, close] = config.every((v,i) =>
  Number.isInteger(v) && v > 0 && v <= 50000 && (!i || v < config[i-1]))
  ? config : [2000,1000,500,200];

export function zoneFor(distance) {
  if (!Number.isFinite(distance) || distance < 0 || distance > radius) return null;
  return distance <= close ? 'Close' : distance <= near ? 'Near' :
    distance <= advisory ? 'Advisory' : 'Monitoring';
}

export function nearest(rows, fix, previous, now) {
  if (!fix) return null;
  const from = [fix.latitude,fix.longitude];
  const choices = [];
  for (const row of rows) {
    const to = toLeaflet(row.location?.coordinates);
    if (!to || row.simulated || markerStatus(row,now) !== 'verified') continue;
    const distance = distanceMeters(from,to);
    const zone = zoneFor(distance);
    if (!zone) continue;
    const trend = direction(from,to,fix.heading,previous.get(row._id),distance);
    choices.push({ reportCount:row.reportCount ?? 1, id:row._id, animalType:row.animalType, distance, zone, trend });
  }
  choices.sort((a,b) => a.distance-b.distance);
  return choices.find(item => item.trend !== 'Moving away') || choices[0] || null;
}

export function warningKey(item) {
  if (!item || !item.zone || item.zone === 'Monitoring' || item.trend === 'Moving away') return null;
  return item.id + ':' + item.zone;
}

export function warningText(item) {
  const label = ['cow','buffalo'].includes(item.animalType) ? 'Cattle' :
    ['dog','horse','sheep','goat'].includes(item.animalType) ? item.animalType : 'Animal';
  const metres = Math.max(1,Math.round(item.distance));
  return 'Caution. ' + label + ' reported approximately ' + metres + ' metres away.';
}

// Entering a closer zone also consumes less urgent zones for that sighting.
export function rememberWarning(seen, item) {
  const key = warningKey(item);
  if (!key || seen.has(key)) return false;
  for (const zone of ['Advisory','Near','Close']) {
    seen.add(item.id + ':' + zone);
    if (zone === item.zone) break;
  }
  while (seen.size > 600) seen.delete(seen.values().next().value);
  return true;
}
