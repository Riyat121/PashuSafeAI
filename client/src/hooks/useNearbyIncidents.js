import {canonicalRows} from '../utils/mapUtils.js';
import { socket, watchIncidents } from '../services/socketService.js';
import { useEffect, useRef, useState } from 'react';
import incidentApi from '../services/incidentApi.js';
import { startPolling, toLeaflet } from '../utils/mapUtils.js';
import { noidaScenario } from '../data/noidaScenario.js';

const configured = Number(import.meta.env.VITE_MAP_POLL_MS);
const interval = Number.isSafeInteger(configured) && configured >= 5000 ? configured : 15000;

async function load(origin, radius, signal) {
  if (origin) {
    const [latitude, longitude] = origin;
    const rows = await incidentApi.nearby({ latitude, longitude, radius, limit: 301 }, signal);
    if (!Array.isArray(rows)) throw new Error();
    return { rows: rows.slice(0, 300), limited: rows.length > 300 };
  }
  const rows = [];
  let pages;
  for (let page = 1; page <= 3; page++) {
    const data = await incidentApi.listIncidents({ page, limit: 100, map: true }, signal);
    pages = data.totalPages;
    if (!Array.isArray(data.incidents) || !Number.isSafeInteger(pages) || pages < 0) throw new Error();
    rows.push(...data.incidents);
    if (page >= pages) break;
  }
  return { rows, limited: pages > 3 };
}

const empty = { rows: [], loading: true };
export default function useNearbyIncidents(demo, origin, radius) {
  const [state, setState] = useState(empty);
  const [scenario] = useState(() => demo ? noidaScenario(Date.now()) : []);
  const refresh = useRef(null);
  const key = origin ? [origin, radius].join(':') : 'operations';

  useEffect(() => {
    let pending;
    let retry = false;
    const run = async () => {
      if (pending || document.hidden) return;
      const controller = new AbortController();
      pending = controller;
      setState(old => ({ ...(old.key === key ? old : empty), key, loading: true, error: '' }));
      try {
        const data = demo ? { rows: scenario } : await load(origin, radius, controller.signal);
        if (controller.signal.aborted) return;
        const valid = [];
        let invalid = 0;
        for (const row of data.rows) {
          if (row?.status === 'rejected') continue;
          if (!row || typeof row._id !== 'string' || !row._id ||
              !['pending','verified','resolved'].includes(row.status) ||
              typeof row.animalType !== 'string' || typeof row.source !== 'string' ||
              !Number.isSafeInteger(row.animalCount) || !toLeaflet(row.location?.coordinates) ||
              [row.address, row.roadName, row.reportedAt, row.expiresAt].some(v => v != null && typeof v !== 'string')) {
            invalid++;
            continue;
          }
          valid.push(row);
        }
        retry = false;
        setState({ key, rows: canonicalRows(valid), limited: data.limited, invalid, updated: Date.now() });
      } catch (error) {
        if (!controller.signal.aborted) retry = true;
        if (!controller.signal.aborted) setState(old => ({ ...old, loading: false,
          error: error.code === 'ECONNABORTED' ? 'Request timed out.' :
            error.isAxiosError ? 'Incident service unavailable.' : 'Invalid incident response.' }));
      } finally {
        if (pending === controller) pending = null;
      }
    };
    refresh.current = run;
    const unwatch = demo ? null : watchIncidents(() => {
      pending?.abort();
      pending = null;
      run();
    }, event => {
      if (!['rejected','resolved','expired'].includes(event.status)) return;
      setState(old => ({
        ...old,
        rows: old.rows.flatMap(row => {
          if (row._id !== event.id) return [row];
          if (origin || event.status === 'rejected') return [];
          return [{ ...row, status:event.status }];
        }),
      }));
    });
    let initial = true;
    const stop = startPolling(() => {
      if (initial || retry || demo || !socket.connected) run();
      initial = false;
    }, interval);
    const visible = () => { if (!document.hidden && socket.connected && !demo) run(); };
    document.addEventListener('visibilitychange', visible);
    return () => {
      stop();
      unwatch?.();
      document.removeEventListener('visibilitychange', visible);
      pending?.abort();
      refresh.current = null;
    };
  }, [key, origin, radius, scenario, demo]);

  return { ...(state.key === key ? state : empty), refresh: () => refresh.current?.() };
}
