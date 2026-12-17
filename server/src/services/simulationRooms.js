import {setting} from './dedup.service.js';
import { randomBytes, randomUUID } from 'node:crypto';
import { detectionReferenceStore } from './detectionReference.service.js';

const roles = ['Control', 'A', 'B'];
const speeds = [30, 60, 90, 120];
const initialDrive = () => ({ state:'stopped', metres:0, speed:90, at:Date.now(), run:0 });
const fail = message => ({ error:message });

export function simulationRooms(io) {
  const rooms = new Map();

  function log(room, text) {
    room.history.push({ at:Date.now(), text });
    if (room.history.length > 60) room.history.shift();
  }

  function sync(room) {
    const { code, generation, hazard, history, drive } = room;
    io.to('sim:'+code).emit('sim:state', {
      code, generation, hazard, history, drive,
      participants: Object.keys(room.members), time:Date.now(), version:++room.version,
    });
  }

  function leave(socket) {
    const membership = socket.data.sim;
    if (!membership) return;
    const { room, role } = membership;
    socket.leave('sim:'+room.code);
    delete socket.data.sim;
    if (room.members[role] !== socket.id) return;
    delete room.members[role];
    room.last = Date.now();
    log(room, role + ' disconnected');
    sync(room);
  }

  function join(socket, msg) {
    if (!msg || !roles.includes(msg.role) || socket.data.sim) return fail('Leave the current session first.');
    const { role } = msg;
    let room;
    if (msg.create === true && role === 'Control') {
      if (rooms.size >= 64) return fail('Session limit reached.');
      let code;
      do { code = randomBytes(4).toString('hex').toUpperCase(); } while (rooms.has(code));
      room = { code, generation:0, version:0, history:[], drive:initialDrive(),
        members:{}, tokens:{}, hazard:null, warned:new Set(), last:Date.now() };
      rooms.set(code, room);
    } else {
      if (typeof msg.code !== 'string') return fail('Enter the session code.');
      room = rooms.get(msg.code);
      if (!room) return fail('Session unavailable. Check the code or create a new session.');
      if (room.tokens[role] && room.tokens[role] !== msg.token) return fail('Role reserved. Ask the participant to leave.');
    }
    if (room.members[role]) return fail('Role already connected.');
    socket.leave('operations');
    room.tokens[role] ??= randomUUID();
    room.members[role] = socket.id;
    socket.data.sim = { room, role };
    socket.join('sim:'+room.code);
    log(room, role + ' connected');
    sync(room);
    return { code:room.code, role, token:room.tokens[role] };
  }

  function action(socket, msg) {
    const membership = socket.data.sim;
    if (!membership || !msg || typeof msg.type !== 'string') return fail('Join a session first.');
    const { room, role } = membership;
    const { type, id } = msg;
    if (msg.code !== room.code || msg.generation !== room.generation ||
        room.members[role] !== socket.id) return fail('Session changed. Try again.');
    const h = room.hazard;
    const d = room.drive;
    const now = Date.now();
    if (role === 'Control' && type === 'reset') {
      room.generation++;
      for (const vehicle of ['A', 'B']) {
        if (!room.members[vehicle]) delete room.tokens[vehicle];
      }
      room.drive = initialDrive();
      room.resolved = {};
      room.hazard = null;
      room.warned.clear();
      room.history = [];
      log(room, 'Simulation reset');
    } else if (role === 'A' && ['manual','detect'].includes(type)) {
      if (h && ['pending','verified'].includes(h.status)) return fail('Finish the current report first.');
      if (msg.previous !== (h?.id ?? null)) return fail('Report changed.');
      let animalType = 'cow', animalCount = 1, confidence = null;
      if (type === 'detect') {
        if (typeof msg.detectionId !== 'string' || typeof msg.species !== 'string')
          return fail('Invalid detection reference.');
        const ref = detectionReferenceStore.get(msg.detectionId);
        if (!ref || ref.mode !== 'simulation' || ref.usedInRoom) return fail('Use a fresh simulation frame.');
        const matches = ref.detection.detections.filter(item =>
          item.animalType === msg.species && item.confidence >= 0.65);
        if (!matches.length) return fail('No qualifying detection for that species.');
        ref.usedInRoom = true;
        animalType = matches[0].animalType;
        animalCount = matches.length;
        confidence = Math.max(...matches.map(item => item.confidence));
        log(room, 'Vehicle A detected ' + animalType);
      }
      const previous=room.resolved?.[animalType];
      const isRecurring=!!previous && now-previous.at<=setting('RECURRENCE_WINDOW_DAYS',7)*86400000;
      if (isRecurring) log(room,'Recurring location - new review required');
      room.hazard = { reportCount:1,lastSeenAt:now,isRecurring,id:randomUUID(), animalType, animalCount, confidence,
        source:type === 'manual' ? 'manual' : 'ai', status:'pending', reportedAt:now,
        position:[28.5285,77.365] };
      room.warned.clear();
      log(room, type === 'manual' ? 'Vehicle A submitted a manual demo report' : 'Vehicle A reported a hazard');
    } else if (role==='B' && type==='corroborate' && h && h.id===id &&
        (h.status==='pending' || (h.status==='verified' && h.expiresAt>now)) &&
        now-h.lastSeenAt<=setting('DUPLICATE_WINDOW_MINUTES',5)*60000) {
      if (h.reportCount===2) return {};
      h.reportCount=2;
      h.lastSeenAt=now;
      log(room,'Vehicle B reported the same point - 2 reports, 1 incident');
    } else if (role === 'Control' && h && h.id === id &&
        ((h.status === 'pending' && ['verified','rejected'].includes(type)) ||
         (h.status === 'verified' && type === 'resolved'))) {
      h.status = type;
      if (type === 'verified') h.expiresAt = now + setting('HAZARD_TTL_MINUTES',10)*60000;
      if (type==='resolved') (room.resolved ??= {})[h.animalType]={at:now};
      log(room, 'Incident ' + type);
    } else if (role === 'B' && type === 'warning' && h?.id === id && h?.status === 'verified' &&
        h.expiresAt > now && msg.run === d.run && d.state === 'running' &&
        ['Advisory','Near','Close'].includes(msg.zone)) {
      if (room.warned.has(msg.zone)) return {};
      room.warned.add(msg.zone);
      log(room, 'Vehicle B received ' + msg.zone.toLowerCase() + ' warning');
    } else if (role === 'B' && msg.run === d.run &&
        ['start','pause','resume','restart','stop','speed','finish'].includes(type)) {
      if ((type === 'start' && d.state !== 'stopped') ||
          (type === 'resume' && d.state !== 'paused') ||
          (['pause','finish'].includes(type) && d.state !== 'running') ||
          (type === 'speed' && !speeds.includes(msg.speed))) return fail('Invalid drive change.');
      if (d.state === 'running') d.metres += (now-d.at)*d.speed/3600;
      d.at = now;
      if (type === 'speed') d.speed = msg.speed;
      else if (type === 'pause') d.state = 'paused';
      else if (type === 'finish') d.state = 'finished';
      else if (type === 'stop') { d.state = 'stopped'; d.metres = 0; }
      else {
        if (type !== 'resume') {
          d.run++;
          d.metres = 0;
          room.warned.clear();
        }
        d.state = 'running';
      }
      log(room, 'Vehicle B · ' + (type === 'speed' ? d.speed + ' km/h' : type));
    } else return fail('Action unavailable for this role or report.');
    sync(room);
    return {};
  }

  const timer = setInterval(() => {
    for (const room of rooms.values()) {
      if (!Object.keys(room.members).length && Date.now()-room.last > 900000) {
        rooms.delete(room.code);
      } else if (room.hazard?.status === 'verified' && room.hazard.expiresAt <= Date.now()) {
        room.hazard.status = 'expired';
        log(room, 'Incident expired');
        sync(room);
      }
    }
  }, 1000).unref();

  return {
    register(socket) {
      socket.on('sim:join', (msg, ack) => {
        if (typeof ack === 'function') ack(join(socket,msg));
      });
      socket.on('sim:action', (msg, ack) => {
        if (typeof ack === 'function') ack(action(socket,msg));
      });
      socket.on('sim:leave', () => {
        const member = socket.data.sim;
        if (member && member.role !== 'Control') delete member.room.tokens[member.role];
        leave(socket);
      });
      socket.on('disconnect', () => leave(socket));
    },
    close() { clearInterval(timer); rooms.clear(); },
  };
}
