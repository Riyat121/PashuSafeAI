import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import EmptyState from '../common/EmptyState.jsx';

const colors = {
  Pending: '#d97706',
  Expired: '#64748b',
  Active: '#4f46e5',
  Resolved: '#0e766c',
  Rejected: '#465672',
};

function IncidentChart({ statusCounts = {} }) {
  const data = [
    { status: 'Pending', incidents: statusCounts.pending || 0 },
    { status: 'Expired', incidents: statusCounts.expired || 0 },
    { status: 'Active', incidents: statusCounts.verified || 0 },
    { status: 'Resolved', incidents: statusCounts.resolved || 0 },
    { status: 'Rejected', incidents: statusCounts.rejected || 0 },
  ];
  const hasIncidents = data.some((item) => item.incidents > 0);

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      <div>
        <h2 className="text-sm font-semibold text-slate-900">Incident distribution</h2>
        <p className="mt-1 text-xs text-slate-500">Current records by review status</p>
      </div>
      {hasIncidents ? (
        <div className="mt-5 h-[225px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#eef1f6" />
              <XAxis dataKey="status" axisLine={false} tickLine={false} tick={{ fill: '#64748b', fontSize: 12 }} />
              <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} />
              <Tooltip
                cursor={{ fill: '#f8fafc' }}
                contentStyle={{ border: '1px solid #e2e8f0', borderRadius: 8, fontSize: 12 }}
              />
              <Bar dataKey="incidents" name="Incidents" radius={[4, 4, 0, 0]} maxBarSize={44}>
                {data.map((entry) => (
                  <Cell key={entry.status} fill={colors[entry.status]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <EmptyState
          title="No distribution to display"
          description="The chart will reflect incident status counts after reports are available."
        />
      )}
    </section>
  );
}

export default IncidentChart;
