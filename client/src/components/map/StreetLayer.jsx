import { useEffect, useRef, useState } from 'react';
import { TileLayer, useMap } from 'react-leaflet';

export default function StreetLayer() {
  const map = useMap();
  const layer = useRef(null);
  const [state, setState] = useState('loading');
  useEffect(() => {
    const node = map.getContainer();
    const tiles = layer.current;
    let timeout;
    function loading() {
      clearTimeout(timeout);
      timeout = setTimeout(() => setState('missing'), 9000);
    }
    function check() {
      const images = [...tiles.getContainer().querySelectorAll('img')];
      if (!images.length || images.some(image => !image.complete)) return;
      clearTimeout(timeout);
      setState(images.every(image => image.naturalWidth) ? 'ready' : 'missing');
    }
    const resize = new ResizeObserver(() => map.invalidateSize({animate:false}));
    resize.observe(node);
    tiles.on('loading', loading).on('load', check);
    loading();
    check();
    return () => {
      resize.disconnect();
      tiles.off('loading', loading).off('load', check);
      clearTimeout(timeout);
    };
  }, [map]);
  return <>
    <TileLayer ref={layer} url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      maxZoom={19} updateWhenIdle keepBuffer={1}
      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'/>
    {state !== 'ready' && <div className="street-state" role="status">
      {state === 'loading' ? 'Loading streets…' : 'Schematic · street tiles unavailable'}
      {state === 'missing' && <button type="button" onClick={e => {
        e.stopPropagation();
        setState('loading');
        layer.current.redraw();
      }}>Retry</button>}
    </div>}
  </>;
}
