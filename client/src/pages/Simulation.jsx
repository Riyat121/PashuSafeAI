import StreetLayer from '../components/map/StreetLayer.jsx';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, Marker, Polyline, Tooltip, useMap } from 'react-leaflet';
import { divIcon } from 'leaflet';
import { Activity, CheckCircle2, TriangleAlert, Maximize, Minimize, Radio, Volume2 } from 'lucide-react';
import 'leaflet/dist/leaflet.css';
import './map.css';
import './simulation.css';
import useSimulation from '../hooks/useSimulation.js';
import useVehicleMovement from '../hooks/useVehicleMovement.js';
import useVoiceAlert from '../hooks/useVoiceAlert.js';
import { useWarningVoice } from '../hooks/useHazardAlerts.js';
import { warningKey } from '../utils/alertUtils.js';
import { route } from '../utils/distanceUtils.js';
import { reportPoint } from '../data/noidaScenario.js';
import { formatDistance, markerStatus } from '../utils/mapUtils.js';
import ReportingVehicle from '../components/driver/ReportingVehicle.jsx';
import IncidentMarker from '../components/map/IncidentMarker.jsx';

const labels = { A:'Vehicle A', B:'Vehicle B', Control:'Control Room' };
const icon = role => divIcon({
  className:'road-car car-'+role,
  html: '<svg viewBox="0 0 48 48" aria-hidden="true"><g stroke="white" stroke-width="2"><rect x="9" y="2" width="30" height="44" rx="10" fill="currentColor"/><path d="M14 16l-1-7q11-5 22 0l-1 7ZM14 33h20l1 7H13Z" fill="#102039" stroke-width="1"/></g><path d="M13 6h6m10 0h6" stroke="#fcd34d" stroke-width="3"/><text x="24" y="30" text-anchor="middle" fill="white" font-size="16" font-weight="bold">'+role+'</text></svg>',
  iconSize:[44,44], iconAnchor:role==='A'?[45,14]:[22,22],
});
const vehicles = { A:icon('A'), B:icon('B') };


const Corridor = memo(function Corridor({ hazard, status }) {
  const map = useMap();
  useEffect(() => {
    const fit = () => map.fitBounds(route, { padding:[44,48], animate:false });
    map.on('resize', fit);
    return () => map.off('resize', fit);
  }, [map]);
  const row = useMemo(() => hazard && ({
    ...hazard, _id:hazard.id, simulated:true, status,
    roadName:'Noida–Greater Noida Expressway', address:'Simulation corridor',
    expiresAt:hazard.expiresAt ? new Date(hazard.expiresAt).toISOString() : null,
  }), [hazard,status]);
  return <>
    <Polyline positions={route} pathOptions={{weight:13,color:'white',opacity:0.85}}/>
    <Polyline positions={route} pathOptions={{weight:7,color:'#4338ca'}}/>
    <Marker position={reportPoint} icon={vehicles.A} title="Vehicle A">
      <Tooltip permanent direction="left" offset={[-40,6]}>A · Reporting</Tooltip>
    </Marker>
    {row && status && <IncidentMarker row={row} animalPin/>}
  </>;
});

function Lobby({ join, connection, busy }) {
  const [code,setCode] = useState('');
  const disabled = busy || connection !== 'Connected';
  return <div className="sim-lobby">
    <span className="sim-label"><Radio size={15}/> SIMULATION ONLY</span>
    <h2>One sighting, two vehicles</h2>
    <p>Create a control room, then enter its code in two more tabs to connect the vehicles.</p>
    <button className="primary" disabled={disabled} onClick={() => join({ create:true,role:'Control' })}>Create Control Room</button>
    <label>Join an existing session
      <input value={code} placeholder="8-character session code" maxLength={8}
        onChange={e => setCode(e.target.value.trim().toUpperCase())}/>
    </label>
    {['A','B'].map(role => <button key={role} disabled={disabled || !/^[A-F0-9]{8}$/.test(code)}
      onClick={() => join({role,code})}>Vehicle {role} · {role === 'A' ? 'Reporting Vehicle' : 'Approaching Vehicle'}</button>)}
    <small>Use a private session code. All reports are simulated and disappear after the room expires.</small>
  </div>;
}

function DriveControls({ drive, send, voice }) {
  const running = drive.state === 'running';
  const paused = drive.state === 'paused';
  return <>
    <label>Simulated speed
      <select value={drive.speed} onChange={e => send('speed',{speed:Number(e.target.value)})}>
        {[30,60,90,120].map(s => <option key={s} value={s}>{s} km/h</option>)}
      </select>
    </label>
    <button className="primary" disabled={drive.state === 'finished'}
      onClick={() => send(running ? 'pause' : paused ? 'resume' : 'start')}>
      {running ? 'Pause' : paused ? 'Resume' : drive.state === 'finished' ? 'Drive complete' : 'Start Drive'}
    </button>
    <div className="flex gap-2"><button onClick={() => send('restart')}>Restart</button>
      <button onClick={() => send('stop')}>Stop</button></div>
    <button disabled={voice.unsupported} onClick={voice.enabled ? voice.disable : voice.enable}>
      <Volume2 size={16}/>{voice.unsupported ? 'Visual only · voice unavailable' : voice.enabled ? 'Voice on · disable' : 'Enable voice alerts'}
    </button>
  </>;
}

function Session({ member, state, send, leave, connection, voice, memory, error }) {
  const [full,setFull] = useState(false);
  const { role,code } = member;
  const { drive,hazard,participants,generation } = state;
  const motion = useVehicleMovement(state);
  const timeline = useRef(null);
  useEffect(() => { timeline.current.scrollTop = timeline.current.scrollHeight; }, [state.history]);
  const run = [code,generation,drive.run].join(':');
  const item = role === 'B' ? motion.alert : null;
  useWarningVoice(item,voice,run,false,memory);
  const sent = useRef(new Set());
  useEffect(() => { sent.current.clear(); }, [run]);
  const warning = warningKey(item);
  useEffect(() => {
    if (warning && !sent.current.has(run+warning)) {
      sent.current.add(run+warning);
      send('warning',{zone:item.zone});
    }
  }, [run,warning]);
  useEffect(() => {
    if (role === 'B' && motion.finished && drive.state === 'running') send('finish');
  }, [role,motion.finished,drive.state]);
  useEffect(() => {
    const key = e => { if (e.key === 'Escape') setFull(false); };
    window.addEventListener('keydown',key);
    return () => window.removeEventListener('keydown',key);
  }, []);
  const status = hazard && markerStatus({ status:hazard.status,
    expiresAt:hazard.expiresAt && new Date(hazard.expiresAt).toISOString() },motion.now);
  const active = status === 'verified';
  const passed = motion.remaining < 0;
  const level = !active ? 'No verified hazard' : passed ? 'Hazard passed' :
    motion.alert?.zone || (drive.state === 'running' ? 'Outside radius' : 'Drive ' + drive.state);

  return <section className={'sim-session' + (full ? ' presenting' : '')}>
    <header>
      <span className="sim-label"><Radio size={15}/> SIMULATION</span>
      <strong>{labels[role]}</strong>
      <span>Room <b className="font-mono tracking-widest">{code}</b></span>
      <span className="text-xs">{connection}</span>
      <button title={full ? 'Exit presentation' : 'Fullscreen presentation'} onClick={() => setFull(!full)}>
        {full ? <Minimize size={16}/> : <Maximize size={16}/>}</button>
      <button onClick={leave}>Leave</button>
    </header>
    <div className="sim-layout">
      <div className="sim-stage">
        <div className="sim-readout"  data-zone={motion.alert?.zone}>
          <div><small>Vehicle B · route distance</small><strong>{active && !passed ? formatDistance(motion.remaining) : '—'}</strong></div>
          <div><small>{active ? hazard.animalType : "Warning level"}</small><strong aria-live="polite">{level}</strong></div>
          <div><small>Speed</small><strong>{drive.state === 'running' ? drive.speed : 0} km/h</strong></div>
        </div>
        <div className="sim-map">
          <MapContainer bounds={route} boundsOptions={{padding:[44,48]}} className="h-full w-full">
            <StreetLayer/>
            <Corridor hazard={hazard} status={status}/>
            <Marker position={motion.position} icon={vehicles.B} zIndexOffset={900} title="Vehicle B">
              <Tooltip permanent direction="top" offset={[0,-22]}>B · {drive.state}</Tooltip>
            </Marker>
          </MapContainer>
        </div>
        <footer>Illustrative Noida corridor · Prototype zones only. Not stopping distances or driving guidance.</footer>
      </div>
      <aside className="sim-panel scrollbar-thin">
        {error && <p role="alert" className="text-orange-800">{error}</p>}
        <div className="flex flex-wrap gap-2">
          {Object.keys(labels).map(key => <span key={key} className={participants.includes(key) ? 'participant online' : 'participant'}>{labels[key]}</span>)}
        </div>
        <div className="sim-report">
          <strong>{hazard ? hazard.animalType + ' × ' + hazard.animalCount + ' · ' + hazard.status : 'Waiting for Vehicle A'}</strong>
          {hazard && <p>{hazard.reportCount} {hazard.reportCount===1?'report':'reports'}{hazard.isRecurring?' / Recurring location':''}</p>}
          {role==='B' && (active || status==='pending') && hazard.reportCount===1 &&
            <button onClick={()=>send('corroborate')}>Report same point (demo)</button>}
          <small>{hazard ? (hazard.source === 'ai' ? 'YOLO · ' + Math.round(hazard.confidence*100) + '%' : 'Manual demo') + ' · ' + hazard.position.join(', ') : 'A is stationary at ' + reportPoint.join(', ')}</small>
        </div>
        {role === 'A' && <ReportingVehicle key={generation} send={send} locked={active || status === 'pending'}/>}
        {role === 'B' && <DriveControls drive={drive} send={send} voice={voice}/>}
        {role === 'Control' && <>
          {status === 'pending' && <div className="flex gap-2"><button className="primary" onClick={() => send('verified')}><CheckCircle2 size={18}/>Verify</button>
            <button onClick={() => send('rejected')}>Reject</button></div>}
          {active && <button className="primary" onClick={() => send('resolved')}>Resolve</button>}
          <button onClick={() => send('reset')}>Reset simulation</button>
        </>}
        <h3 className="mt-2 font-semibold">Live timeline</h3>
        <ol ref={timeline} className="sim-timeline scrollbar-thin">
          {state.history.map(({text,at},i) => <li key={i}>{/warn|close|near|advisory/i.test(text) ? <TriangleAlert size={15}/> : /verif|resolv/i.test(text) ? <CheckCircle2 size={15}/> : <Activity size={15}/>}<time>{new Date(at).toLocaleTimeString('en-GB')}</time>{text}</li>)}
        </ol>
      </aside>
    </div>
  </section>;
}

export default function Simulation() {
  const sim = useSimulation();
  const voice = useVoiceAlert();
  const memory = useRef(new Set());
  return <div className="simulation">
    {sim.error && !sim.state && <p role="alert" className="mb-2 rounded-md bg-orange-50 p-3 text-orange-900">{sim.error}</p>}
    {!sim.member && <a href="/cctv-demo" className="block rounded-xl bg-indigo-700 p-4 text-center font-semibold text-white">CCTV simulation · One Camera. Every Approaching Vehicle. →</a>}
    {!sim.member ? <Lobby {...sim}/> : sim.state ? <Session {...sim} voice={voice} memory={memory}/> :
      <div className="sim-lobby">Restoring session {sim.member.code}… <button onClick={sim.leave}>Leave</button></div>}
  </div>;
}
