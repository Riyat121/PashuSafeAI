import {useEffect,useState} from 'react';
import QRCode from 'qrcode';
export default function AnimalQRCode({animal:a,demo}){
  const [src,set]=useState('');
  useEffect(()=>{
    let alive=true;
    QRCode.toDataURL(a.qrRef,{width:400,margin:4,errorCorrectionLevel:'M'}).then(url=>{if(alive)set(url);});
    return ()=>{alive=false;};
  },[a.qrRef]);
  return <div className="text-center">
    <div id="animal-print">
      <b>{demo?'SIMULATED · ':''}PashuSafe AI · Internal ID</b>
      {src&&<img className="mx-auto w-40" alt="Animal QR" src={src}/>}
      <p className="font-mono font-semibold">{a.animalId}</p><p>{a.species} · {a.earTagId||'No tag'}</p>
      <p className="text-xs">No government certification</p>
    </div>
    {src&&<div className="mt-3 flex justify-center gap-4 text-xs font-semibold text-indigo-700">
      <a download={a.animalId+'.png'} href={src}>Download QR</a><button onClick={()=>window.print()}>Print card</button>
    </div>}
  </div>;
}
