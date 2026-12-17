import { LocateFixed, Maximize, Minimize, Minus, Plus } from 'lucide-react';
import { useMap } from 'react-leaflet';

export default function MapControls({ locate, demo, full, toggleFull, locating }) {
  const map = useMap();
  return <div className="map-tools" onDoubleClick={e => e.stopPropagation()}>
    <button title={demo ? 'Centre on demo origin' : 'Use current location'} disabled={locating} onClick={locate}><LocateFixed size={18} /></button>
    <button title="Zoom in" onClick={() => map.zoomIn()}><Plus size={18} /></button>
    <button title="Zoom out" onClick={() => map.zoomOut()}><Minus size={18} /></button>
    <button title={full ? 'Exit fullscreen' : 'Fullscreen'} onClick={toggleFull}>{full ? <Minimize size={17}/> : <Maximize size={17}/>}</button>
  </div>;
}
