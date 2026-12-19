import {lazy} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import {modes} from './navigation.js';

const Detection=lazy(()=>import('../pages/Detection.jsx'));
const Driver=lazy(()=>import('../pages/DriverMode.jsx'));
const CCTV=lazy(()=>import('../cctv/CCTV.jsx'));

export default function Workspace({driver=false}){
  const [params]=useSearchParams();
  const options=driver?modes.driver:modes.monitoring;
  const selected=options.findIndex(([,url])=>url.endsWith('?mode='+params.get('mode')));
  const index=Math.max(selected,0);
  return <div className="space-y-4">
    <nav aria-label={driver?'Driver options':'Monitoring options'} className="flex flex-col gap-2 md:flex-row">
      {options.map(([label,url,description],i)=><Link key={label} to={url} aria-current={index===i?'page':undefined}
        className={'min-w-0 flex-1 rounded-xl border p-3 text-sm '+(index===i?'border-indigo-700 bg-indigo-50 text-indigo-900':'border-slate-200 bg-white text-slate-800 hover:border-indigo-400')}>
        <strong>{label}</strong><span className="mt-1 block text-xs leading-5 text-slate-600">{description}</span>
      </Link>)}
    </nav>
    {driver?(index?<Driver/>:<CCTV view="journey"/>):index===0?<Detection/>:
      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-xl font-bold">{options[index][0]}</h2>
        <p className="max-w-2xl text-sm leading-6">{index===1?
          'Create a room, choose MP4 or WebM footage and outline the road. Loop playback for continuous monitoring. Reports and warnings stay inside the room.':
          'Connect an authorized browser camera or inspect a registered camera and its latest frame. RTSP requires a separately configured local adapter. No government feeds are connected by default.'}</p>
        <Link className="inline-block rounded-lg bg-indigo-700 px-4 py-3 text-sm font-semibold text-white" to={index===1?'/cctv-demo':'/authority/cctv'}>
          {index===1?'Open recorded simulation':'Manage cameras · Officer access'}</Link>
      </section>}
  </div>
}
