import { useEffect, useState } from 'react';
import { alongRoute, routeLength, reportMetres } from '../utils/distanceUtils.js';
import { zoneFor } from '../utils/alertUtils.js';

export default function useVehicleMovement(state) {
  const [tick,setTick] = useState(Date.now);
  const drive = state.drive;
  useEffect(() => {
    // Continue checking hazard expiry when paused. Background tabs use wall time.
    const id = setInterval(() => setTick(Date.now()), drive.state === 'running' ? 50 : 500);
    return () => clearInterval(id);
  }, [drive.state]);
  const now = Math.max(tick,state.received) + state.time - state.received;
  const metres = drive.metres + (drive.state === 'running' ? Math.max(0, now-drive.at)*drive.speed/3600 : 0);
  const remaining = reportMetres - metres;
  const h = state.hazard;
  const active = h?.status === 'verified' && h.expiresAt > now && remaining >= 0;
  const alert = active && drive.state === 'running' ? {
    id:h.id, animalType:h.animalType, distance:remaining, zone:zoneFor(remaining), trend:'Approaching',
  } : null;
  return { now, position:alongRoute(metres), remaining, alert, finished:metres >= routeLength };
}
