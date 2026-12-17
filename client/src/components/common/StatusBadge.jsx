import { incidentStatus } from '../../utils/mapUtils.js';

const statusStyles = {
  pending: 'bg-amber-50 text-amber-900 ring-amber-200',
  verified: 'bg-blue-50 text-blue-700 ring-blue-200',
  resolved: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  expired: 'bg-violet-50 text-violet-800 ring-violet-200',
  rejected: 'bg-slate-100 text-slate-600 ring-slate-200',
};

function StatusBadge({ status = 'pending', expiresAt }) {
  status = incidentStatus(status, expiresAt);
  const label = status.charAt(0).toUpperCase() + status.slice(1);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs font-semibold ring-1 ring-inset ${statusStyles[status] || statusStyles.rejected}`}
    >
      <span className="size-1.5 rounded-full bg-current" />
      {label}
    </span>
  );
}

export default StatusBadge;
