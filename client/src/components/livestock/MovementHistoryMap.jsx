import StreetLayer from '../map/StreetLayer.jsx';
import {MapContainer,CircleMarker,Popup,Tooltip} from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import {ist} from '../analytics/time.js';
export default function MovementHistoryMap({animal:a}){
  const events=a.history.map((r,i)=>({key:r._id,position:[...r.location.coordinates].reverse(),label:(i+1)+' · '+ist(r.reportedAt)}));
  if(a.localityPoint?.length===2)events.push({key:'local',position:[...a.localityPoint].reverse(),label:'Locality · '+(a.registeredLocality||'Approximate centre')});
  return <section className="stock-sheet space-y-3"><h2>Verified sighting locations</h2>
    <p className="text-xs">Indigo shows sightings. Teal marks the approximate registered locality. No continuous tracking or route is inferred.</p>
    {events.length?<MapContainer className="relative z-0 h-72 rounded-lg" bounds={events.map(e=>e.position)} boundsOptions={{padding:[35,35],maxZoom:16}}>
      <StreetLayer/>
      {events.map(e=><CircleMarker key={e.key} center={e.position} radius={9} pathOptions={{color:e.key==='local'?'#0d9488':'#4338ca',fillOpacity:.6}}>
        <Tooltip>{e.label}</Tooltip><Popup>{e.label}</Popup></CircleMarker>)}
    </MapContainer>:<p>No locations recorded.</p>}
    <p>{a.places.length} distinct areas · approximate 200 m grouping</p>
    {a.places.filter(p=>p.visits>1).map(p=><p key={p._id}>{p.roadName||p.location.coordinates.join(', ')} · {p.visits} visits</p>)}
    <h3>Related hotspots</h3>
    {a.hotspots===null?'Too many cases to calculate':a.hotspots.length?a.hotspots.map((h,i)=><p key={i}>{h.name} · {h.appearances} linked sightings · {h.recurring} recurring cases across this area</p>):'No matching clusters in the hotspot window.'}
  </section>;
}
