import { Circle, CircleMarker, Tooltip } from 'react-leaflet';

export default function UserLocationMarker({ origin, radius, demo }) {
  return <>
    <Circle center={origin} radius={radius} pathOptions={{ color:'#2563eb', weight:1.5, fillOpacity:0.07, dashArray:'6 4' }} interactive={false} />
    <CircleMarker center={origin} radius={8} pathOptions={{ color:'white', weight:3, fillColor:'#2563eb', fillOpacity:1 }}>
      <Tooltip>{demo ? 'Simulated origin' : 'Your shared location'}</Tooltip>
    </CircleMarker>
  </>;
}
