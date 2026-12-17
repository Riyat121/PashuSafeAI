import {useEffect,useRef,useState} from 'react';
import jsQR from 'jsqr';
import {authApi} from '../../services/authApi.js';

export function decode(source,w,h){
  const scale=Math.min(1,1280/Math.max(w,h));
  const canvas=document.createElement('canvas');
  canvas.width=w*scale;canvas.height=h*scale;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(source,0,0,canvas.width,canvas.height);
  return jsQR(ctx.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height)?.data;
}
export default function QRScanner({mode,onFound}){
  const video=useRef(null),epoch=useRef(0),timer=useRef(null);
  const [active,set]=useState(false),[error,fail]=useState('');
  function stop(){
    epoch.current++;
    clearInterval(timer.current);
    video.current?.srcObject?.getTracks().forEach(t=>t.stop());
    if(video.current) video.current.srcObject=null;
    set(false);
  }
  useEffect(()=>()=>stop(),[]);
  async function lookup(value,method){
    stop();fail('');
    const id=epoch.current;
    if(!value||method==='qr'&&!/^(?:[a-f0-9]{32}|[a-f0-9-]{36})$/.test(value)) return fail('No valid PashuSafe code found.');
    try{
      const r=await authApi.livestock(mode,'/lookup',method==='qr'?{qr:value}:{tag:value});
      if(id===epoch.current) onFound(r,method);
    }catch(e){if(id===epoch.current) fail(e.response?.data?.message||'Lookup unavailable.');}
  }
  async function upload(e){
    const file=e.target.files[0];e.target.value='';
    if(!file)return;
    stop();const id=epoch.current;
    let image;
    try{
      if(file.size>8000000) throw Error();
      image=await createImageBitmap(file);
      if(id===epoch.current) lookup(decode(image,image.width,image.height),'qr');
    }catch{fail('Use a clear QR image smaller than 8 MB.');}finally{image?.close();}
  }
  async function start(){
    stop();fail('');set(true);
    const id=epoch.current;
    try{
      const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
      if(id!==epoch.current){stream.getTracks().forEach(t=>t.stop());return;}
      const v=video.current;
      v.srcObject=stream;await v.play();
      if(id!==epoch.current)return;
      timer.current=setInterval(()=>{
        if(v.readyState<2)return;
        const value=decode(v,v.videoWidth,v.videoHeight);
        if(value) lookup(value,'qr');
      },350);
    }catch{if(id===epoch.current){stop();fail('Camera unavailable. Upload a QR image or enter a tag.');}}
  }
  return <div className="space-y-2">
    <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();lookup(e.target.tag.value.trim(),'ear_tag');}}>
      <input className="min-w-0 flex-1 rounded-lg border border-slate-300 p-2" aria-label="Ear tag lookup" name="tag" placeholder="Ear tag ID" required maxLength={48}/>
      <button className="rounded-lg bg-indigo-700 px-3 py-2 text-white">Find tag</button>
    </form>
    <div className="flex flex-wrap gap-3 font-semibold text-indigo-700">
      <button type="button" onClick={active?stop:start}>{active?'Stop camera':'Scan QR'}</button>
      <label className="cursor-pointer focus-within:underline">Upload QR image<input className="sr-only" type="file" accept="image/png,image/jpeg" onChange={upload}/></label>
    </div>
    <video hidden={!active} ref={video} muted playsInline className="max-h-60 w-full"/>
    {error&&<p role="alert" className="text-red-700">{error}</p>}
  </div>;
}
