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

  return (
    <motion.div
      initial={{ opacity: 0, y: 5 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="space-y-4"
    >
      <section className="rounded-xl border border-indigo-100 bg-white p-5 sm:p-6">
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Detect Animals. Warn Drivers. Prevent Collisions.</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">AI-powered road monitoring and location-based early warnings for animal-related road hazards.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button as={Link} to="/cctv-demo">Experience Live Demo</Button>
          <Button as={Link} to="/driver-mode" variant="secondary">Start Driver Mode</Button>
          <Button as={Link} to="/map" variant="secondary">View Hazard Map</Button>
        </div>
      </section>
      <div className="flex flex-wrap justify-between gap-2 text-sm text-slate-600"><span>Incident records · includes history · excludes simulation rooms</span><Link className="font-semibold text-indigo-700" to="/analytics">Investigate high-risk locations · Officer access →</Link></div>
      {dashboardError&&!recentIncidents.length?<ErrorState title="Dashboard data is unavailable" message={dashboardError} onRetry={refresh}/>:<>
      <div className="overview grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatsCard label="Active hazards" value={stats.verified} icon={CheckCircle2} tone="indigo" loading={dashboardLoading} />
        <StatsCard label="Pending verification" value={stats.pending} icon={Clock3} tone="orange" loading={dashboardLoading} />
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

      <RecentIncidents
        incidents={recentIncidents}
        loading={dashboardLoading}
        error={dashboardError}
        onRetry={refresh}
      />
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

      </>}
      <details className="rounded-lg border bg-white p-4 text-sm"><summary className="cursor-pointer font-semibold">System status</summary>
        <p>Last AI request · {inference?(inference.ok?'Succeeded':'Failed')+' at '+inference.time.toLocaleTimeString():'No result in this session'}</p>
      </details>
    </motion.div>
  );
}

export default Dashboard;
