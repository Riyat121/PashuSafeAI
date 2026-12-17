import { useCallback, useEffect, useRef, useState } from 'react';
import { socket } from '../services/socketService.js';
import useSocket from './useSocket.js';

const storage = 'pashu-simulation-member';
function saved() {
  try { return JSON.parse(sessionStorage.getItem(storage)); } catch { return null; }
}

export default function useSimulation() {
  const connection = useSocket();
  const current = useRef(saved());
  const [member,setMember] = useState(current.current);
  const [state,setState] = useState(null);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const attempt = useRef(0);
  const join = useCallback(params => {
    if (!socket.connected) return setError('Wait for a connection.');
    const request = ++attempt.current;
    setBusy(true);
    setError('');
    socket.timeout(5000).emit('sim:join', params, (err, result) => {
      if (request !== attempt.current) return;
      setBusy(false);
      if (err) {
        setError('Connection interrupted. Rejoining…');
        if (socket.connected) socket.disconnect().connect();
        return;
      }
      if (result.error) {
        setError(result.error);
        setMember(null);
        setState(null);
        current.current = null;
        sessionStorage.removeItem(storage);
        return;
      }
      current.current = result;
      sessionStorage.setItem(storage,JSON.stringify(result));
      setMember(result);
    });
  }, []);

  useEffect(() => {
    const update = next => {
      if (current.current && current.current.code !== next.code) return;
      setState(old => old?.code === next.code && old.version >= next.version
        ? old : { ...next, received:Date.now() });
    };
    const reconnect = () => { if (current.current) join(current.current); };
    const disconnect = () => { attempt.current++; setBusy(false); setState(null); };
    socket.on('sim:state', update);
    socket.on('connect', reconnect);
    socket.on('disconnect', disconnect);
    const timer = socket.connected ? setTimeout(reconnect,0) : null;
    return () => {
      clearTimeout(timer);
      attempt.current++;
      socket.off('sim:state',update);
      socket.off('connect',reconnect);
      socket.off('disconnect',disconnect);
      if (socket.connected) socket.emit('sim:leave');
    };
  }, [join]);

  const leave = () => {
    attempt.current++;
    if (socket.connected) socket.emit('sim:leave');
    sessionStorage.removeItem(storage);
    current.current = null;
    setMember(null);
    setState(null);
    setError('');
    setBusy(false);
  };

  function send(type, extra = {}) {
    if (!socket.connected || !state || !member) return;
    setError('');
    const msg = { type, code:state.code, generation:state.generation, run:state.drive.run,
      id:state.hazard?.id, previous:state.hazard?.id ?? null, ...extra };
    socket.timeout(5000).emit('sim:action',msg,(err,response) => {
      if (current.current?.code !== msg.code) return;
      if (err) setError('Change not confirmed. Check the session before retrying.');
      else if (response.error) setError(response.error);
    });
  }
  return { connection, member, state, error, join, leave, send, busy };
}
