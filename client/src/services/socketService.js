import { io } from 'socket.io-client';
import api from './api.js';

export const socket = io(new URL(api.defaults.baseURL, window.location.href).origin, {
  autoConnect:false, reconnection:true,
});

let status = 'Disconnected';
const listeners = new Set();
function update(next) {
  status = next;
  listeners.forEach(fn => fn());
}
socket.on('connect', () => update('Connected'));
socket.on('disconnect', () => update(socket.active ? 'Reconnecting' : 'Disconnected'));
socket.on('connect_error', () => update('Disconnected'));
socket.io.on('reconnect_attempt', () => update('Reconnecting'));

let closeTimer;
export function subscribe(fn) {
  listeners.add(fn);
  clearTimeout(closeTimer);
  if (!socket.active) socket.connect();
  return () => {
    listeners.delete(fn);
    if (!listeners.size) closeTimer = setTimeout(() => socket.disconnect(), 0);
  };
}
export const getStatus = () => status;

const names = ['created','verified','rejected','resolved','expired','updated'];
export function watchIncidents(refresh, invalidate) {
  let timer;
  function changed(event) {
    if (event) invalidate?.(event);
    clearTimeout(timer);
    timer = setTimeout(refresh, 80);
  }
  function connect() {
    socket.emit('operations:subscribe');
    changed();
  }
  if (socket.connected) socket.emit('operations:subscribe');
  socket.on('connect', connect);
  for (const name of names) socket.on('incident:' + name, changed);
  return () => {
    clearTimeout(timer);
    socket.off('connect', connect);
    for (const name of names) socket.off('incident:' + name, changed);
    if (socket.connected) socket.emit('operations:leave');
  };
}
