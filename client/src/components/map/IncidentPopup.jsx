import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Popup } from 'react-leaflet';
import { formatDistance, statuses } from '../../utils/mapUtils.js';
import { formatDate } from '../../utils/formatDate.js';

function Remaining({ expiry }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.ceil((Date.parse(expiry) - now) / 1000);
  return seconds > 0 ? Math.floor(seconds/60) + 'm ' + seconds%60 + 's left' : 'Expired';
}

export default function IncidentPopup({ row }) {
  const status = statuses[row.status];
  return <Popup maxWidth={260} minWidth={190} maxHeight={280} autoPanPadding={[20,30]}>
    <div className="hazard-detail">
      <strong style={{ color: status.color }}>{row.simulated && 'SIMULATED · '}{status.label}</strong>
      <h3 className="text-lg font-semibold capitalize">{row.animalType} × {row.latestAnimalCount ?? row.animalCount}
          <small className="block text-xs font-medium normal-case">{row.reportCount ?? 1} {(row.reportCount??1)===1?'report':'reports'}{row.isRecurring?' / Recurring location':''}</small></h3>
      <div>Last seen {formatDate(row.lastSeenAt || row.reportedAt)}</div>
      <div>{row.roadName || 'Road unavailable'}</div>
      <div>{row.address || 'Address unavailable'}</div>
      <div className="text-slate-500">{row.position.map(n => n.toFixed(5)).join(', ')}</div>
      <hr className="my-2 border-slate-200" />
      <div>Source · {row.source === 'ai' ? 'AI' : row.source}
        {Number.isFinite(row.confidence) && ' · ' + Math.round(row.confidence*100) + '% confidence'}</div>
      <div>Reported · {formatDate(row.reportedAt)}</div>
      {row.status === 'verified' && <Remaining expiry={row.expiresAt} />}
      {row.status === 'expired' && <div>Expired · {formatDate(row.expiresAt)}</div>}
      {row.distance != null && <div>{formatDistance(row.distance)} straight-line</div>}
      {!row.simulated && <Link className="mt-2 block font-semibold" to={'/incidents?incident=' + encodeURIComponent(row._id)}>View Incident →</Link>}
    </div>
  </Popup>;
}
