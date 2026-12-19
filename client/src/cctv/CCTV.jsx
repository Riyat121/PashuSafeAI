import {milestones} from './milestones.js';
import {useCallback,useEffect,useRef,useState} from 'react';
import {useSelector} from 'react-redux';
import {Link,useSearchParams} from 'react-router-dom';
import {Radio,Maximize,ShieldCheck} from 'lucide-react';
import {socket} from '../services/socketService.js';
import useSocket from '../hooks/useSocket.js';
import api from '../services/api.js';
import Feed from './Feed.jsx';
import Receiver,{RoadMap} from './Receiver.jsx';
import './cctv.css';

const time=value=>value?new Date(value).toLocaleTimeString():'—';
const health=(s,now)=>s.lastFrame&&now-s.lastFrame>12000?'Feed unavailable':s.health;
function useClock(){
  const [now,set]=useState(Date.now);
  useEffect(()=>{const id=setInterval(()=>set(Date.now()),500);return ()=>clearInterval(id)},[]);
  return now;
}
function Control({state:s,command,skew=0}){
  const now=useClock()+skew;
  return <section className="cc-panel">
    <h2><ShieldCheck size={18}/>{command?'Control Room':'Observations'}</h2>
    <div className="cc-facts"><div>Feed<b>{health(s,now)}</b></div><div>Last frame<b>{time(s.lastFrame)}</b></div>
      <div>Detection<b>{time(s.lastDetection)}</b></div><div>AI round trip<b>{s.latency?s.latency+' ms':'—'}</b></div></div>
    {!s.hazards.length&&<p>Awaiting consistent road detections</p>}
    {s.hazards.map(h=>{
      const pending=h.status==='pending', verified=h.status==='verified';
      const expired=(pending?h.until:h.expiresAt)<=now;
      return <article className="cc-case" key={h.id}>
        <b>{h.animalType} × {h.count} · {Math.round(h.confidence*100)}%</b>
        <h3>{pending?'Provisional hazard':verified?h.assigned?'Under response':'Authority verified':h.status}</h3>
        {h.unseen&&<p>No longer observed · field confirmation needed</p>}
        {expired&&(pending||verified)&&<p>Warning expired · review required</p>}
        <p>{h.reports} report(s) · {h.observations} observations</p>
        <p>First {time(h.first)} · Last {time(h.last)}</p>
        {command?<div className="cc-actions">
          {pending&&<><button className="primary" onClick={()=>command('verify',{id:h.id})}>Verify</button>
          <button onClick={()=>command('reject',{id:h.id})}>Reject</button></>}
          {verified&&<>{!h.assigned&&<button onClick={()=>command('assign',{id:h.id})}>Assign patrol</button>}
          <button className="primary" onClick={()=>command('resolve',{id:h.id})}>Resolve</button></>}
        </div>:<><p>Case {h.incidentId}</p><Link to="/authority">Open officer review →</Link></>}
      </article>
    })}
    <h3>Event timeline</h3>
    <ol>{s.history.map((event,i)=><li key={i}><time>{time(event.at)}</time> {event.text}</li>)}</ol>
    {command&&<button onClick={()=>command('reset')}>Reset scenario</button>}
  </section>;
}

function Scenario(){
  const [params,setParams]=useSearchParams(),code=params.get('room'),role=params.get('role')||'Combined';
  const [entry,setEntry]=useState(''),[state,set]=useState(null),[error,setError]=useState(''),[full,toggle]=useState(false);
  const connection=useSocket();
  const accept=useCallback(data=>{
    if(data.code!==code)return;
    set(old=>old?.code===code&&old.version>data.version?old:{...data,skew:data.now-Date.now()});
    setError('');
  },[code]);
  useEffect(()=>{
    if(!code)return;
    let active=true;
    const sync=()=>api.get('/cctv/rooms/'+code).then(r=>active&&accept(r.data)).catch(()=>active&&setError('Room unavailable. Check the code or create a new scenario.'));
    const join=()=>socket.emit('cctv:watch',code,r=>active&&accept(r));
    socket.on('cctv:state',accept);socket.on('connect',join);
    if(socket.connected)join();
    sync();
    const timer=setInterval(sync,12000);
    return ()=>{active=false;clearInterval(timer);socket.off('connect',join);socket.off('cctv:state',accept);if(socket.connected)socket.emit('cctv:leave')};
  },[code,accept]);
  useEffect(()=>{
    const exit=e=>{if(e.key==='Escape')toggle(false)};
    window.addEventListener('keydown',exit);return ()=>window.removeEventListener('keydown',exit);
  },[]);
  async function command(type,fields={}){
    try{accept((await api.post('/cctv/rooms/'+code+'/control',{type,...fields})).data);return true}
    catch(e){setError(e.response?.data?.message||'Action not confirmed. Check connection.');return false}
  }
  const join=(room,view)=>setParams({room,role:view});
  const combined=role==='Combined';
  return <div className={'cc-shell '+(full?'cc-full':'')}>
    <div className="cc-head"><Radio size={18}/> <strong>CCTV to driver · Live demonstration</strong>
      <span>Simulation · {connection}</span></div>
    <p>Fictional road and GPS · recorded CCTV · real YOLO · temporary decisions only</p>
    {error&&<p role="alert">{error}</p>}
    {!code?<div className="cc-panel cc-lobby">
      <h2>Connect the three screens</h2><p>Create a room for a combined view or share its code with two more screens.</p>
      <button className="primary" onClick={async()=>{
        try{join((await api.post('/cctv/rooms')).data.code,'Combined')}catch{setError('Could not create room. Retry shortly.')}
      }}>Create CCTV room</button>
      <input aria-label="Room code" placeholder="12-character room code" value={entry} maxLength={12} onChange={e=>setEntry(e.target.value.trim().toUpperCase())}/>
      {['CCTV','Driver','Authority'].map(v=><button key={v} disabled={!/^[A-F0-9]{12}$/.test(entry)} onClick={()=>join(entry,v)}>Join as {v}</button>)}
    </div>:<>
      <div className="cc-actions"><code>{code}</code>
        {['Combined','CCTV','Driver','Authority'].map(v=><button key={v} aria-pressed={role===v} onClick={()=>join(code,v)}>{v}</button>)}
        <button onClick={()=>toggle(!full)}><Maximize size={15}/>{full?'Exit':'Present'}</button>
        <button onClick={()=>{toggle(false);setParams({});set(null);setError('')}}>Leave</button>
      </div>
      {state?.code===code&&<ol className="cc-progress" aria-label="Simulation milestones">
        {milestones(state.state,state.drive.session).map(([label,reached],i)=><li key={label} data-reached={reached}>
          <span aria-hidden="true">{reached?'✓':i+1}</span>{label}<span className="sr-only">{reached?' reached':' waiting'}</span>
        </li>)}
      </ol>}
      {state?.code===code&&<div className={combined?'cc-grid':'cc-single'}>
        {(combined||role==='CCTV')&&<Feed key={code+":"+state.resetId} camera={state.camera} room={code} command={command} update={accept} state={state.state}/>}
        {(combined||role==='Driver')&&<Receiver demo={state} command={command}/>}
        {(combined||role==='Authority')&&<Control state={state.state} command={command} skew={state.skew}/>}
      </div>}
    </>}
  </div>
}

function Registry(){
  const token=useSelector(s=>s.auth.csrfToken);
  const [data,set]=useState([]),[id,select]=useState(''),[error,setError]=useState('');
  const [,navigate]=useSearchParams();
  const now=useClock(),version=useRef(0);
  useSocket();
  const reload=useCallback(async()=>{
    const n=++version.current;
    try{const r=await api.get('/cctv/cameras',{withCredentials:true});if(n===version.current){set(r.data.cameras);setError('')}}
    catch{if(n===version.current)setError('Unable to load cameras. Check your officer session.')}
  },[]);
  useEffect(()=>{
    const subscribe=()=>socket.emit('operations:subscribe',()=>{});
    subscribe();socket.on('connect',subscribe);socket.on('cctv:changed',reload);
    reload();const timer=setInterval(reload,6000);
    return ()=>{clearInterval(timer);socket.off('connect',subscribe);socket.off('cctv:changed',reload);socket.emit('operations:leave')};
  },[reload]);
  const headers={'X-CSRF-Token':token};
  const camera=data.find(c=>c.id===id)||data[0];
  async function register(e){
    e.preventDefault();
    const form=e.currentTarget,v=Object.fromEntries(new FormData(form));
    try{
      const r=await api.post('/cctv/cameras',{...v,position:[+v.latitude,+v.longitude]},{headers,withCredentials:true});
      form.reset();select(r.data.id);reload();
    }catch(e){setError(e.response?.data?.message||'Registration failed.')}
  }
  const hazards=data.flatMap(c=>c.state.hazards);
  const counts={'Registered':data.length,'Operational':data.filter(c=>c.enabled&&['Monitoring','Animal suspected'].includes(health(c.state,now))).length,
    'Unavailable':data.filter(c=>!c.enabled||health(c.state,now)==='Feed unavailable').length,
    'Active animals':data.reduce((n,c)=>n+(['Monitoring','Animal suspected'].includes(health(c.state,now))?c.state.boxes.length:0),0),
    'Provisional':hazards.filter(h=>h.status==='pending'&&!h.unseen&&h.until>now).length,
    'Verified':hazards.filter(h=>h.status==='verified'&&h.expiresAt>now).length};
  return <div className="cc-shell"><div className="cc-head"><strong>CCTV monitoring</strong><Link to="/authority">Incident response →</Link></div>
    <div className="cc-facts">{Object.entries(counts).map(([k,v])=><div key={k}>{k}<b>{v}</b></div>)}</div>
    {error&&<p role="alert">{error}</p>}
    <details open={!camera} className="cc-panel"><summary>Register camera</summary>
      <form onSubmit={register}>
        {Object.entries({id:'Camera ID',name:'Camera name',road:'Road name',segment:'Segment ID',section:'Monitored section',latitude:'Latitude',longitude:'Longitude'}).map(([name,label])=>
          <label key={name}>{label}<input name={name} required maxLength={96} type={['latitude','longitude'].includes(name)?'number':'text'} step="any"/></label>)}
        <label>Carriageway<select name="direction"><option value="unknown">Both / unknown</option><option value="forward">Toward Greater Noida</option><option value="reverse">Toward Noida</option></select></label>
        <label>Source<select name="source"><option value="recording">Recorded · simulation only</option><option value="camera">Authorized browser camera</option><option value="adapter">Authorized local adapter</option></select></label>
        <button className="primary">Register camera</button>
      </form><small>Use section coordinates. NX-98 identifies the configured corridor. Never enter a camera URL or credentials.</small>
    </details>
    <div className="cc-actions">{data.map(c=><button key={c.id} aria-pressed={camera?.id===c.id} onClick={()=>select(c.id)}>{c.name} · {c.enabled?health(c.state,now):'Disabled'}</button>)}</div>
    {camera&&<div className="cc-grid">
      <section className="cc-panel"><h2>{camera.name}</h2><p>{camera.id} · {camera.road} · {camera.segment} · {camera.direction} · {camera.section}</p>
        <RoadMap key={camera.id} cameras={[camera,...data.filter(c=>c.id!==camera.id)]}/>
        <button onClick={async()=>{try{await api.patch('/cctv/cameras/'+camera.id,{enabled:!camera.enabled},{headers,withCredentials:true});reload()}catch{setError('Action unavailable')}}}>{camera.enabled?'Disable':'Enable'} camera</button>
      </section>
      {camera.enabled?<Feed key={camera.id} camera={camera} state={camera.state} update={reload} token={token}/>:<div>Monitoring disabled</div>}
      <Control state={camera.state}/>
    </div>}
    {camera?.enabled&&camera.source==='recording'&&<button className="primary" onClick={async()=>{
      try{const r=await api.post('/cctv/cameras/'+camera.id+'/scenario',{},{headers,withCredentials:true});location.assign('/cctv-demo?room='+r.data.code+'&role=Combined')}
      catch{setError('Could not open isolated simulation.')}
    }}>Monitor recording in isolated simulation</button>}
  </div>
}
export default function CCTV({view}){
  if(view==='registry')return <Registry/>;
  if(view==='journey')return <div className="cc-shell cc-journey"><Receiver/></div>;
  return <Scenario/>;
}
