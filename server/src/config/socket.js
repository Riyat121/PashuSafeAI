import { registerCctv } from '../services/cctvRooms.js';
import { Server } from 'socket.io';
import { relayIncidents } from '../services/incidentEvents.js';
import { simulationRooms } from '../services/simulationRooms.js';

export function attachSockets(http, { restore = true } = {}) {
  const origin = process.env.CLIENT_URL || 'http://localhost:5173';
  const io = new Server(http, {
    cors: { origin }, maxHttpBufferSize: 8192,
    allowRequest: (req, done) => done(null, !req.headers.origin || req.headers.origin === origin),
  });
  const cleanup = relayIncidents(io, restore);
  const closeCctv = registerCctv(io);
  const rooms = simulationRooms(io);
  io.on('connection', socket => {
    socket.on('operations:subscribe', ack => {
      if (!socket.data.sim) socket.join('operations');
      if (typeof ack === 'function') ack(!socket.data.sim);
    });
    socket.on('operations:leave', () => socket.leave('operations'));
    rooms.register(socket);
  });
  http.once('close', () => { cleanup(); rooms.close(); closeCctv(); });
  return io;
}
