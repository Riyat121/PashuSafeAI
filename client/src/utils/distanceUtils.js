import { distanceMeters } from './mapUtils.js';
import { reportPoint } from '../data/noidaScenario.js';

export function direction(from, to, heading, previous, distance) {
  if (Number.isFinite(previous) && Math.abs(previous-distance) >= 3)
    return previous > distance ? 'Approaching' : 'Moving away';
  if (!Number.isFinite(heading)) return 'Unknown';
  const rad = Math.PI/180;
  const bearing = Math.atan2((to[1]-from[1])*Math.cos(from[0]*rad), to[0]-from[0]);
  const alignment = Math.cos(bearing-heading*rad);
  return alignment > 0.6 ? 'Approaching' : alignment < -0.6 ? 'Moving away' : 'Unknown';
}

// Illustrative Noida Expressway centreline. A is stationary at the reporting point.
export const route = [
  [28.5363,77.3520], [28.53425,77.3556], [28.5319,77.3595],
  [28.5294,77.3635], reportPoint, [28.5259,77.3690],
  [28.5237,77.3721], [28.52135,77.3757], [28.5187,77.3792],
];
const offsets = [0];
for (let i=1; i<route.length; i++)
  offsets.push(offsets[i-1] + distanceMeters(route[i-1],route[i]));
export const reportMetres = offsets[route.indexOf(reportPoint)];
export const routeLength = offsets.at(-1);

export function alongRoute(metres) {
  const index = offsets.findIndex((value,i) => i > 0 && value >= metres);
  if (index < 0) return route.at(-1);
  const start = route[index-1];
  const fraction = Math.max(0, metres-offsets[index-1])/(offsets[index]-offsets[index-1]);
  return start.map((v,i) => v + (route[index][i]-v)*fraction);
}
