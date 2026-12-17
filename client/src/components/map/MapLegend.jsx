import { CircleCheck, Clock, Hourglass, TriangleAlert } from 'lucide-react';
import { statuses } from '../../utils/mapUtils.js';

const symbols = { pending:Clock, verified:TriangleAlert, resolved:CircleCheck, expired:Hourglass };
export default function MapLegend({ origin, demo }) {
  return <div className="map-key">
    {Object.entries(statuses).map(([key, status]) => {
      const Icon = symbols[key];
      return <span key={key}><Icon size={14} color={status.color} />{status.label}</span>;
    })}
    {origin && <span><i className="size-2.5 rounded-full bg-blue-600" />{demo ? 'Demo origin' : 'Your location'}</span>}
  </div>;
}
