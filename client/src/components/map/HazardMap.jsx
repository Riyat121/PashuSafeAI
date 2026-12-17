import StreetLayer from './StreetLayer.jsx';
import { useEffect } from 'react';
import { MapContainer, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { noida } from '../../utils/mapUtils.js';
import IncidentMarker from './IncidentMarker.jsx';
import UserLocationMarker from './UserLocationMarker.jsx';
import MapControls from './MapControls.jsx';
import MapLegend from './MapLegend.jsx';

function View({ frame }) {
  const map = useMap();
  useEffect(() => {
    if (frame) map.fitBounds(frame.bounds, { padding:[25,25], maxZoom:16, animate:false });
  }, [map, frame]);
  return null;
}

export default function HazardMap({ rows, focus, origin, radius, frame, demo, ...controls }) {
  return <div className="map-canvas">
    <MapContainer center={demo ? origin : noida} zoom={demo ? 13 : 12} zoomControl={false} className="h-full w-full">
      <StreetLayer/>
      <View frame={frame}/>
      {origin && <UserLocationMarker origin={origin} demo={demo} radius={radius}/>}
      {rows.map(row => <IncidentMarker row={row} key={row._id} focus={focus?.id === row._id ? focus : null}/>)}
      <MapControls demo={demo} {...controls}/>
    </MapContainer>
    <MapLegend origin={origin} demo={demo}/>
  </div>;
}
