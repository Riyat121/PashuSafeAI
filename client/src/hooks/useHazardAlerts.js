import { useEffect, useRef, useState } from 'react';
import incidentApi from '../services/incidentApi.js';
import { watchIncidents } from '../services/socketService.js';
import { nearest, radius, warningKey, warningText, rememberWarning } from '../utils/alertUtils.js';
import { distanceMeters } from '../utils/mapUtils.js';

export function useWarningVoice(item, voice, session, muted = false, memory) {
  const local = useRef(new Set());
  const spoken = memory || local;
  const key = warningKey(item);
  useEffect(() => {
    if (spoken.current.session !== session) {
      spoken.current.clear();
      spoken.current.session = session;
    }
  }, [session,spoken]);
  useEffect(() => {
    if (!key || muted) voice.cancelNearby();
    if (!key || !voice.enabled || spoken.current.has(key)) return;
    if (muted || voice.speakNearby(warningText(item))) {
      rememberWarning(spoken.current,item);
    }
  }, [key, item, muted, voice.enabled, voice.speakNearby, voice.cancelNearby]);
  useEffect(() => () => voice.cancelNearby(), [voice.cancelNearby, session]);
}

export default function useHazardAlerts(fix, session, voice, detections) {
  const [rows,setRows] = useState([]);
  const [ready,setReady] = useState(false);
  const [error,setError] = useState(false);
  const [now,setNow] = useState(Date.now);
  const [trend,setTrend] = useState(null);
  const previous = useRef(new Map());
  const latest = useRef(fix);
  const fetchNow = useRef(null);
  const active = Boolean(fix && session);
  useEffect(() => {
    latest.current = fix;
    fetchNow.current?.(false);
  }, [fix]);
  useEffect(() => {
    previous.current.clear();
    setTrend(null);
    setRows([]);
    setReady(false);
    setError(false);
    if (!active) return;
    let last, pending, timer;
    function load(force = true) {
      const point = latest.current;
      if (!point) return;
      const coords = [point.latitude,point.longitude];
      if (!force && last && distanceMeters(last, coords) < 100) return;
      pending?.abort();
      const controller = new AbortController();
      pending = controller;
      last = coords;
      // Small buffer allows local distance checks while the vehicle moves.
      incidentApi.nearby({ latitude:point.latitude, longitude:point.longitude,
        radius:Math.min(50000,radius+200), limit:301 }, controller.signal)
        .then(data => {
          if (controller.signal.aborted) return;
          if (!Array.isArray(data)) throw new Error();
          setReady(true);
          setRows(data.filter(r => typeof r?._id === 'string'));
          setError(false);
        }).catch(() => {
          // Keep time-limited verified reports until expiry or invalidation.
          if (!controller.signal.aborted) setError(true);
        });
    }
    fetchNow.current = load;
    timer = setTimeout(load,0);
    const poll = setInterval(load,15000);
    const clock = setInterval(() => setNow(Date.now()),500);
    const stop = watchIncidents(load, event => {
      if (['expired','resolved','rejected'].includes(event.status)) {
        pending?.abort();
        setRows(old => old.filter(r => r._id !== event.id));
      }
    });
    return () => {
      clearTimeout(timer);
      clearInterval(poll);
      clearInterval(clock);
      pending?.abort();
      stop();
      fetchNow.current = null;
    };
  }, [active,session]);

  useEffect(() => {
    if (!active) return;
    const item = nearest(rows, fix, previous.current, Date.now());
    if (item) {
      if (item.trend === 'Unknown' && trend?.id === item.id) item.trend = trend.trend;
      if (!previous.current.has(item.id) || Math.abs(previous.current.get(item.id)-item.distance) >= 3)
        previous.current.set(item.id,item.distance);
      if (previous.current.size > 600) previous.current.delete(previous.current.keys().next().value);
    }
    setTrend(item);
  }, [rows,fix,active,now]);
  const alert = active && rows.some(row => row._id === trend?.id && Date.parse(row.expiresAt) > Date.now())
    ? trend : null;
  useWarningVoice(alert,voice,session,detections.some(d => d.animalType === alert?.animalType));
  return { alert, error, ready };
}
