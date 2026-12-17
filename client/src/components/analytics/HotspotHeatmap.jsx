import StreetLayer from '../map/StreetLayer.jsx';
import {MapContainer,CircleMarker,Tooltip} from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
export default function HotspotHeatmap({rows,select}){
  const points=rows.map(r=>[...r.coordinates].reverse());
  const max=Math.max(...rows.map(r=>r.confirmed));
  return <section className="sheet min-w-0">
    <h2>Incident density</h2>
    <MapContainer className="relative z-0 h-72 rounded-lg" bounds={points} boundsOptions={{padding:[40,40],maxZoom:15}}>
      <StreetLayer/>
      {rows.map((r,i)=>{
        const weight=r.confirmed/max;
        const color=weight>.7?'#dc2626':weight>.4?'#ea7908':'#0d9488';
        return <CircleMarker key={r.id} center={points[i]} radius={9+19*Math.sqrt(weight)}
          pathOptions={{color,weight:2,fillOpacity:.46}} eventHandlers={{click:()=>select(r)}}>
          <Tooltip>{r.roadName||'Unnamed road'} · {r.confirmed} incidents</Tooltip>
        </CircleMarker>;
      })}
    </MapContainer>
    <p className="mt-3 text-xs text-slate-500">Relative frequency · <b className="text-teal-700">Low</b> / <b className="text-amber-700">Medium</b> / <b className="text-red-700">High</b> · Select a circle to investigate</p>
  </section>;
}
