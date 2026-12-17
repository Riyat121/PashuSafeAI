import {useEffect,useRef,useState} from 'react';
import {MapContainer,Marker,Polyline,CircleMarker,Tooltip,useMap} from 'react-leaflet';
import {divIcon} from 'leaflet';
import {Navigation,Volume2} from 'lucide-react';
import 'leaflet/dist/leaflet.css';
import StreetLayer from '../components/map/StreetLayer.jsx';
import {distanceMeters,formatDistance} from '../utils/mapUtils.js';
import useGeolocation from '../hooks/useGeolocation.js';
import {watchIncidents,socket} from '../services/socketService.js';
import useSocket from '../hooks/useSocket.js';
import api from '../services/api.js';
import {road,locate,end,crossing,match,project,levels,validFix,phrase,speechKey} from './match.js';

const vehicle=divIcon({className:'cc-car',iconSize:[32,32],iconAnchor:[16,16],
  html:'<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="15" fill="#4338ca" stroke="white" stroke-width="2"/><path fill="white" d="M6 10L26 22 14 21 10 27Z"/></svg>'});
function Follow({point}){
  const map=useMap();
  const last=useRef();
  useEffect(()=>{
    if(point&&(!last.current||distanceMeters(point,last.current)>400)){
      map.setView(point,14,{animate:false});last.current=point;
    }
  },[point,map]);
  return null;
}
export function RoadMap({point,hazards=[],cameras=[]}){
  return <div className="cc-map"><MapContainer center={point||cameras[0]?.position||road[7]} zoom={13} className="h-full">
    <StreetLayer/><Polyline positions={road} pathOptions={{color:'#fff',weight:10}}/>
    <Polyline positions={road} pathOptions={{color:'#4338ca',weight:5}}/>
    <Follow point={point}/>
    {point&&<Marker position={point} icon={vehicle} title="Journey position"/>}
    {[...hazards,...cameras].map(h=><CircleMarker key={h.id} center={h.position} radius={11}
      pathOptions={{color:'white',fillColor:h.status==='verified'?'#b91c1c':h.status?'#d97706':'#172554',fillOpacity:1,weight:3}}>
      <Tooltip>{h.name||h.animalType} · {h.status||h.segment}</Tooltip></CircleMarker>)}
  </MapContainer></div>;
}

function useSpeech(items,enabled,language,session){
  const spoken=useRef(new Set()),current=useRef(null);
  useEffect(()=>{
    spoken.current.clear();
    return ()=>{if(current.current)speechSynthesis.cancel();current.current=null};
  },[enabled,session,language]);
  useEffect(()=>{
    const synth=window.speechSynthesis;
    if(!synth||!enabled)return;
    const candidates=items.filter(h=>h.zone>0);
    if(current.current&&!candidates.some(h=>speechKey(h)===current.current)){
      synth.cancel();current.current=null;
    }
    if(synth.speaking||synth.pending)return;
    const h=candidates.find(x=>!spoken.current.has(speechKey(x)));
    if(!h)return;
    if(spoken.current.size>500)spoken.current.clear();
    for(let zone=1;zone<=h.zone;zone++)spoken.current.add(speechKey({...h,zone}));
    current.current=speechKey(h);
    const u=new SpeechSynthesisUtterance(phrase(h,language));
    u.lang=language;
    u.voice=synth.getVoices().find(v=>v.lang.startsWith(language.slice(0,2)))||null;
    synth.speak(u);
  },[items,enabled,language]);
}

export default function Receiver({demo,command}){
  const gps=useGeolocation(), connection=useSocket();
  const [watch,setWatch]=useState(false),[rows,setRows]=useState([]),[voice,setVoice]=useState(false);
  const [speed,setSpeed]=useState(120),[language,setLanguage]=useState('en-IN');
  const [clock,tick]=useState(Date.now),[error,setError]=useState(''),[hindi,setHindi]=useState(false);
  const previous=useRef(new Map());
  useEffect(()=>{
    const refresh=()=>setHindi(!!window.speechSynthesis?.getVoices().some(v=>v.lang.startsWith('hi')));
    refresh();window.speechSynthesis?.addEventListener('voiceschanged',refresh);
    return ()=>window.speechSynthesis?.removeEventListener('voiceschanged',refresh);
  },[]);
  useEffect(()=>{
    const t=setInterval(()=>tick(Date.now()),demo?150:500);
    return ()=>clearInterval(t);
  },[!!demo]);
  useEffect(()=>{
    if(!watch||demo)return;
    let controller,timer;
    const load=()=>{
      clearTimeout(timer);
      timer=setTimeout(async()=>{
        controller?.abort();
        const c=new AbortController();controller=c;
        try{
          const response=await api.get('/cctv/alerts',{signal:c.signal});
          if(!c.signal.aborted){setRows(response.data);setError('')}
        }catch{if(!c.signal.aborted)setError('Refresh failed · last known reports only')}
      },100);
    };
    const off=watchIncidents(load);
    socket.on('cctv:changed',load);
    const poll=setInterval(load,10000);load();
    return ()=>{off();socket.off('cctv:changed',load);clearInterval(poll);clearTimeout(timer);controller?.abort()};
  },[watch,!!demo]);
  const d=demo?.drive,now=clock+(demo?.skew||0);
  const metres=d?.start?Math.min(end,Math.max(0,(now-d.start)*d.speed/3600)):0;
  const point=locate(metres),active=demo?!!d.start&&metres<end:watch;
  const fix=demo?{latitude:point[0],longitude:point[1],speed:d.speed/3.6,heading:(project(point).bearing+360)%360,accuracy:3,timestamp:now}:gps.position;
  const fresh=validFix(fix,now);
  const hazards=demo?demo.state.hazards.map(h=>({...h,expiresAt:h.status==='pending'?(h.unseen?0:h.until):h.expiresAt})):rows;
  const items=active&&fresh?hazards.map(h=>match(h,fix,now,previous.current.get(h.id)?.anchor)).filter(Boolean).sort((a,b)=>a.distance-b.distance):[];
  useEffect(()=>{
    if(!active||!fresh){previous.current.clear();return}
    const pos=[fix.latitude,fix.longitude],offset=project(pos).offset;
    const next=new Map();
    for(const h of hazards){
      const old=previous.current.get(h.id);
      const current={offset,direct:distanceMeters(pos,h.position)};
      const moved=old && (Math.abs(offset-old.last.offset)>Math.max(fix.accuracy*2,10) ||
        Math.abs(current.direct-old.last.direct)>Math.max(fix.accuracy*2,10));
      next.set(h.id,!old?{last:current,anchor:current}:moved?{last:current,anchor:old.last}:old);
    }
    previous.current=next;
  },[fix,active,fresh,hazards]);
  useSpeech(items,voice&&active,language,d?.start||watch);
  const closest=items[0],canSpeak=!!(window.speechSynthesis&&window.SpeechSynthesisUtterance);
  return <section className="cc-panel cc-driver">
    <h2><Navigation size={18}/> {demo?'Approaching driver':'Receive warnings'}</h2>
    <p>{demo?'Simulated GPS · Noida–Greater Noida Expressway':'GPS only · No camera access required'}</p>
    <div className={'cc-banner '+(closest?closest.status:'')} role="status">
      {closest?<><b>{closest.status==='verified'?'Verified':'Provisional'} · {levels[closest.zone]} · {closest.animalType}</b>
        <strong>{formatDistance(closest.distance)} {closest.approach?'ahead':'nearby'}</strong>
        {closest.eta!=null?'Approx. '+closest.eta+' s · ':''}{closest.confidence}</>:
        <><strong>{demo&&metres>=end?'Journey complete':!active?'Journey idle':!fresh?'Waiting for reliable GPS':demo&&metres>crossing?'Section passed':'Monitoring'}</strong>
        {demo&&metres<=crossing?formatDistance(crossing-metres)+' to camera · '+(active?d.speed:0)+' km/h':'No current approach alert'}</>}
    </div>
    {items.slice(1).map(h=><p key={h.id}>{h.status==='pending'?'Provisional':'Verified'} · {h.animalType} · {formatDistance(h.distance)}</p>)}
    {error&&<p role="alert">{error}</p>}
    {connection!=='Connected'&&<p role="alert">Live connection interrupted · updates may be delayed</p>}
    {!demo&&watch&&!fresh&&<p role="alert">{gps.error?.includes('denied')?'Location permission denied.':gps.error?'Location unavailable or stale.':'Checking position and accuracy.'} Warnings paused.</p>}
    <RoadMap point={demo?point:fresh&&watch?[fix.latitude,fix.longitude]:null} hazards={items}/>
    <div className="cc-actions">
      {demo&&<select disabled={active} value={speed} aria-label="Simulation speed" onChange={e=>setSpeed(+e.target.value)}>
        {[60,90,120,180,240].map(v=><option key={v} value={v}>{v} km/h</option>)}</select>}
      <button className="primary" onClick={()=>{
        if(demo)return command(active?'end':'drive',{speed});
        if(watch){gps.stopWatching();setRows([]);setVoice(false);setError('')}else gps.startWatching();
        setWatch(!watch)
      }}>{active?'End journey':'Start journey'}</button>
      <button disabled={!canSpeak} aria-pressed={voice} onClick={()=>setVoice(!voice)}><Volume2 size={16}/>{!canSpeak?'Visual only':voice?'Voice on':'Enable voice'}</button>
      <select aria-label="Speech language" value={language} onChange={e=>setLanguage(e.target.value)}>
        <option value="en-IN">English</option><option disabled={!hindi} value="hi-IN">हिन्दी{hindi?'':' · unavailable'}</option>
      </select>
    </div>
    <small>Prototype distances · approximate monitored section, not lane position or stopping guidance. Test only while stationary. No alert does not establish safety.</small>
    <details><summary>Journey details</summary><p>{fresh?('Accuracy ±'+Math.round(fix.accuracy)+' m · '+(fix.speed!=null?Math.round(fix.speed*3.6)+' km/h':'Speed unknown')+' · '+(fix.heading!=null?Math.round(fix.heading)+'°':'Heading unknown')):'No usable fix'} · {connection}</p><p>Matching runs on this device. Street tiles use an external provider.</p></details>
    {!demo&&<a href="/driver-mode">Optional camera reporting → Driver Mode</a>}
  </section>
}
