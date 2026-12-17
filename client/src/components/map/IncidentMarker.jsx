import { useEffect, useMemo, useRef } from 'react';
import { divIcon } from 'leaflet';
import { Marker, useMap } from 'react-leaflet';
import { statuses } from '../../utils/mapUtils.js';
import IncidentPopup from './IncidentPopup.jsx';

const paths = {
  pending: 'M12 6v6l4 2 M12 2a10 10 0 1 0 .01 0',
  verified: 'M12 7v6m0 4v.2 M12 2L1 21h22Z',
  resolved: 'M3 12l6 6L21 6',
  expired: 'M5 3h14M5 21h14M6 3v4l12 10v4M18 3v4L6 17v4',
};

function pin(status, animalPin) {
  return divIcon({
    className: 'hazard-pin', iconSize: [34,40], iconAnchor: animalPin ? [-6,34] : [17,39], popupAnchor: animalPin ? [23,-30] : [0,-34],
    html: '<svg viewBox="0 0 34 40" aria-hidden="true"><path fill="' + statuses[status].color +
      '" stroke="white" stroke-width="2" d="M17 39Q1 26 1 17a16 16 0 1 1 32 0Q33 26 17 39Z"/>' +
      '<path transform="translate(7 6) scale(.84)" stroke="white" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" fill="none" d="' + (animalPin ? 'M7 14Q12 7 17 14Q23 23 15 20Q12 19 9 20Q1 23 7 14Z M4 9v1M9 4v2M15 4v2M20 9v1' : paths[status]) + '"/></svg>',
  });
}

export default function IncidentMarker({ row, focus, animalPin }) {
  const map = useMap();
  const ref = useRef(null);
  const [lat, lng] = row.position;
  const position = useMemo(() => [lat, lng], [lat, lng]);
  const icon = useMemo(() => pin(row.status, animalPin), [row.status, animalPin]);
  useEffect(() => {
    if (!focus) return;
    map.setView(ref.current.getLatLng(), Math.max(15, map.getZoom()), { animate: false });
    ref.current.openPopup();
  }, [focus, map]);
  const label = (row.simulated ? 'Demo · ' : '') + row.animalType + ' · ' + statuses[row.status].label;
  return <Marker ref={ref} position={position} icon={icon} title={label}
    zIndexOffset={row.status === 'verified' ? 500 : 0}>
    <IncidentPopup row={row} />
  </Marker>;
}
