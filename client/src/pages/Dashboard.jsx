import { latestInference } from '../services/detectionApi.js';
import { lazy, Suspense, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { motion } from 'framer-motion';
import { Activity, CheckCircle2, Clock3, Plus, ScanLine } from 'lucide-react';
import Button from '../components/common/Button.jsx';
import ErrorState from '../components/common/ErrorState.jsx';
import RecentIncidents from '../components/dashboard/RecentIncidents.jsx';
import StatsCard from '../components/dashboard/StatsCard.jsx';
import { fetchDashboardData } from '../redux/slices/incidentSlice.js';
import { Link } from 'react-router-dom';

const IncidentChart = lazy(() => import('../components/dashboard/IncidentChart.jsx'));

function Dashboard() {
  const inference = latestInference();
  const dispatch = useDispatch();
  const {
    stats,
    statusCounts,
    recentIncidents,
    dashboardLoading,
    dashboardError,
  } = useSelector((state) => state.incidents);

  const refresh = () => dispatch(fetchDashboardData());

  useEffect(() => {
    refresh();
    const timer = window.setInterval(refresh, 60000);
    return () => window.clearInterval(timer);
  }, []);

  if (dashboardError && !dashboardLoading && recentIncidents.length === 0) {
    return (
      <ErrorState
        title="Dashboard data is unavailable"
        message={dashboardError}
        onRetry={refresh}
      />
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 5 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="space-y-4"
    >
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand">Operations overview</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950 sm:text-[28px]">Roadside incident monitoring</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
            AI inference · {inference ? (inference.ok ? 'Last request succeeded' : 'Last request failed') + ' at ' + inference.time.toLocaleTimeString() : 'No result in this session'}
          </p>
        </div>
        <Link to="/journey" className="rounded-lg bg-slate-900 px-4 py-3 text-center text-sm font-semibold text-white">Start GPS journey</Link>
        <Button as={Link} to="/detection" className="w-full sm:w-auto">
          <ScanLine size={16} aria-hidden="true" />
          Detect Animal
        </Button>
      </div>

      <div className="overview grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatsCard label="Active verified" value={stats.verified} icon={CheckCircle2} tone="indigo" loading={dashboardLoading} />
        <StatsCard label="Pending review" value={stats.pending} icon={Clock3} tone="orange" loading={dashboardLoading} />
        <StatsCard label="Resolved" value={stats.resolved} icon={CheckCircle2} tone="green" loading={dashboardLoading} />
        <StatsCard label="All incidents" value={stats.total} icon={Activity} tone="blue" loading={dashboardLoading} />
      </div>
      <p className="text-sm text-slate-600">Included in all incidents · <b>{dashboardLoading ? '…' : statusCounts.expired ?? 0}</b> expired verified · <b>{dashboardLoading ? '…' : statusCounts.rejected ?? 0}</b> rejected. Neither triggers live warnings.</p>

      {dashboardError ? (
        <div className="rounded-lg border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-800" role="status">
          Some dashboard data could not be refreshed: {dashboardError}
          <button type="button" className="ml-2 font-semibold underline" onClick={refresh}>Retry</button>
        </div>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(300px,0.85fr)]">
        <Suspense fallback={<div className="skeleton min-h-[310px] rounded-lg" />}>
          <IncidentChart statusCounts={statusCounts} />
        </Suspense>
        <section className="flex flex-col justify-between rounded-lg border border-indigo-100 bg-indigo-50/60 p-5">
          <div>
            <div className="flex size-10 items-center justify-center rounded-lg border border-indigo-100 bg-white text-brand">
              <ScanLine size={18} aria-hidden="true" />
            </div>
            <h2 className="mt-5 text-base font-semibold text-slate-900">Report a roadside sighting</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Upload a photo for supported animal detection. AI-generated incidents remain pending until reviewed.
            </p>
          </div>
          <Button as={Link} to="/detection" variant="secondary" className="mt-6 w-full border-indigo-200 bg-white text-indigo-800 hover:bg-indigo-100">
            <Plus size={16} aria-hidden="true" />
            Start a detection
          </Button>
        </section>
      </div>

      <RecentIncidents
        incidents={recentIncidents}
        loading={dashboardLoading}
        error={dashboardError}
        onRetry={refresh}
      />
    </motion.div>
  );
}

export default Dashboard;
