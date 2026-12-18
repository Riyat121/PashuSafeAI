import {useEffect,useRef,useState} from 'react';
import {Camera,Play,Pause,RotateCcw,Square} from 'lucide-react';
import api from '../services/api.js';
import {monitorPreview} from '../utils/preview.js';
import useCamera from '../hooks/useCamera.js';

export default function Feed({camera,state,room,token,command,update,compact=false}){
  const video=useRef(null), draft=useRef(null), busy=useRef(false), generation=useRef(0);
  const hardware=useCamera();
  const live=camera.source==='camera';
  const [url,setUrl]=useState(''),[running,setRunning]=useState(false),[error,setError]=useState('');
  const [interval,setIntervalMs]=useState(1750),[points,setPoints]=useState(camera.roi||[]);
  const [editing,setEditing]=useState(!camera.roi?.length),[drag,setDrag]=useState(-1);
  const [paused,setPaused]=useState(false);
  const action=useRef();
  action.current={update,command};
  useEffect(()=>()=>{if(url)URL.revokeObjectURL(url)},[url]);
  useEffect(()=>{
    if(!hardware.stream)return;
    return monitorPreview(video.current,hardware.stream,hardware.playbackReady,hardware.playbackFailed);
  },[hardware.stream,hardware.playbackReady,hardware.playbackFailed]);
  useEffect(()=>{if(hardware.status==='unavailable')setRunning(false)},[hardware.status]);
  useEffect(()=>{
    if(!running)return;
    const session=++generation.current;
    let controller,last=-1;
    async function sample(){
      const v=video.current;
      if(busy.current||!v||v.readyState<2||v.paused||v.ended)return;
      if(last===v.currentTime){setError('Playback stalled · feed unavailable');return;}
      last=v.currentTime;
      busy.current=true;
      controller=new AbortController();
      try{
        const canvas=document.createElement('canvas');
        const scale=Math.min(1,960/v.videoWidth,720/v.videoHeight);
        canvas.width=Math.round(v.videoWidth*scale);canvas.height=Math.round(v.videoHeight*scale);
        canvas.getContext('2d').drawImage(v,0,0,canvas.width,canvas.height);
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.78));
        if(session!==generation.current)return;
        if(!blob||blob.size>524288)throw Error('Check image size.');
        const body=new FormData();
        body.append('file',blob,'frame.jpg');
        const path=room?'rooms/'+room:'cameras/'+camera.id;
        const r=await api.post('/cctv/'+path+'/frame',body,{signal:controller.signal,withCredentials:!!token,
          headers:room?{}:{'X-CSRF-Token':token}});
        if(session===generation.current){setError('');action.current.update(r.data);}
      }catch(e){
        if(session===generation.current)setError((e.response?.data?.message||'Inference unavailable')+' · retrying');
      }finally{busy.current=false}
    }
    const timer=setInterval(sample,interval);
    sample();
    return ()=>{generation.current++;clearInterval(timer);controller?.abort()};
  },[running,interval,room,camera.id,token]);
  function pause(stop=false){
    video.current?.pause();setRunning(false);setPaused(!stop);
    if(stop){if(live)hardware.stopCamera();else if(video.current)video.current.currentTime=0}
    if(room)command('stop');
  }
  async function start(restart=false){
    if(!video.current||editing)return;
    try{
      if(restart){
        setRunning(false);
        if(room)await command('stop');
        if(!live)video.current.currentTime=0;
      }
      await video.current.play();
      setError('');setRunning(true);setPaused(false);
    }catch{setError('Playback unavailable. Check the selected feed.')}
  }
  function point(e){
    const r=e.currentTarget.getBoundingClientRect();
    return [(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height].map(x=>Math.max(0,Math.min(1,x)));
  }
  function load(e){
    const file=e.target.files[0];
    if(!file)return;
    if(!['video/mp4','video/webm'].includes(file.type)){setError('Choose MP4 or WebM.');return;}
    setUrl(URL.createObjectURL(file));setError('');setPaused(false);
  }
  async function save(){
    try{
      if(room){if(!await command('roi',{roi:points}))return;}
      else await api.patch('/cctv/cameras/'+camera.id,{roi:points},{withCredentials:true,headers:{'X-CSRF-Token':token}});
      setEditing(false);setError('');if(!room)update();
    }catch{setError('Could not save. Draw 3–24 ordered points and check access.')}
  }
  const [loop,setLoop]=useState(true);
  const calibration=!live&&!room;
  const ready=live?hardware.status==='ready':!!url;
  return <section className="cc-panel">
    <h2><Camera size={18}/>{camera.name}</h2>
    <p>{camera.id} · {camera.section} · {live?'Authorized camera':'Recorded CCTV simulation'}</p>
    {live?<button disabled={running||!!hardware.stream} onClick={hardware.startCamera}>Enable camera</button>:
      <input aria-label="Recorded CCTV video" type="file" accept="video/mp4,video/webm" disabled={running} onChange={load}/>}
    {room&&<label><input type="checkbox" checked={loop} onChange={e=>setLoop(e.target.checked)}/> Loop recording · simulation only</label>}
    <div className="cc-screen">
      <video loop={!!room&&loop} muted playsInline ref={video} src={live?undefined:url||undefined} onLoadedMetadata={e=>{
        if(!live)e.currentTarget.currentTime=.01;
      }} onEnded={()=>{setRunning(false);setError('Recording ended · feed unavailable');if(room)command('stop')}}
        onError={()=>{setRunning(false);setError('Video unavailable. Try another clip.')}}/>
      {!ready&&<span>Waiting for authorized footage</span>}
      {ready&&<svg ref={draft} viewBox="0 0 1000 1000" preserveAspectRatio="none"
        style={{touchAction:editing?'none':'auto'}} onPointerDown={e=>{
          if(!editing)return;
          const p=point(e),i=points.findIndex(q=>Math.hypot(q[0]-p[0],q[1]-p[1])<.035);
          e.currentTarget.setPointerCapture(e.pointerId);
          if(i>=0)setDrag(i);else if(points.length<24)setPoints([...points,p]);
        }} onPointerMove={e=>{if(editing&&drag>=0)setPoints(points.map((p,i)=>i===drag?point(e):p))}}
        onPointerUp={()=>setDrag(-1)} onPointerCancel={()=>setDrag(-1)}>
        <polygon points={points.map(([x,y])=>[x*1000,y*1000].join(',')).join(' ')} fill="#6366f12a" stroke="#a5b4fc" strokeWidth="5"/>
        {editing&&points.map(([x,y],i)=><circle key={i} cx={x*1000} cy={y*1000} r="15" fill="white" stroke="#4338ca" strokeWidth="4"/>)}
        {!editing&&running&&state.boxes.map(({box:[x,y,w,h],point,qualifies},i)=><g key={i} stroke={qualifies?'#fbbf24':'#d1d5db'} strokeWidth="6">
          <rect x={1000*x} y={1000*y} width={1000*w} height={1000*h} fill="none"/>
          <circle cx={point[0]*1000} cy={point[1]*1000} r="9"/></g>)}
      </svg>}
    </div>
    {editing?<><p>Tap around the carriageway. Drag a vertex to adjust.</p><div className="cc-actions">
      <button onClick={()=>setPoints([])}>Reset polygon</button>
      <button onClick={()=>setPoints(points.slice(0,-1))}>Undo</button>
      <button className="primary" disabled={points.length<3} onClick={save}>Save road region</button></div></>:
      <div className="cc-actions"><button disabled={running} onClick={()=>setEditing(true)}>Edit road region</button>
      <select aria-label="Sampling interval" value={interval} disabled={running} onChange={e=>setIntervalMs(+e.target.value)}>
        {[1500,1750,2000,3000,5000].map(x=><option key={x} value={x}>{x/1000} s</option>)}</select></div>}
    {calibration?<p>Calibration clip only · use a matching view. {camera.source==='adapter'?'Start the allowlisted adapter separately.':'Launch the isolated simulation below.'}</p>:<div className="cc-actions">
      <button className="primary" disabled={!ready||editing} onClick={()=>running?pause():start()}>
        {running?<Pause size={16}/>:<Play size={16}/>}{running?'Pause':paused?'Resume':'Start monitoring'}</button>
      <button disabled={!ready||editing} onClick={()=>start(true)}><RotateCcw size={15}/> Restart</button>
      <button disabled={!ready} onClick={()=>pause(true)}><Square size={15}/> Stop</button>
    </div>}
    {(hardware.error||error)&&<p role="alert">{hardware.error||error}</p>}
    <strong>{running&&!error?'Sampling':'Monitoring inactive or degraded'} · {state.boxes.length} last detected</strong>
    {state.boxes.map((b,i)=><p key={i} className={b.qualifies?'cc-gold':''}>{b.animalType} · {Math.round(b.confidence*100)}% · {b.zone} {b.qualifies?'· qualifying':'· ignored'}</p>)}
    <small>Only sampled frames leave this device. Keep this tab active. Background throttling, closing or pausing interrupts monitoring. Boxes show the latest sample. A missing detection never establishes clearance.</small>
  </section>;
}
