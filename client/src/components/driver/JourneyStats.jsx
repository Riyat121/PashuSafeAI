import { Activity, Clock3, Gauge, Mic2, ScanLine, ShieldCheck } from 'lucide-react';

const metrics = [
  { key: 'duration', label: 'Journey duration', icon: Clock3 },
  { key: 'framesAnalyzed', label: 'Frames analyzed', icon: ScanLine },
  { key: 'detectionEvents', label: 'Detection events', icon: Activity },
  { key: 'voiceWarnings', label: 'Voice warnings', icon: Mic2 },
  { key: 'incidentsReported', label: 'Incidents reported', icon: ShieldCheck },
  { key: 'averageInferenceMs', label: 'Avg. inference', icon: Gauge },
];

function JourneyStats({ values }) {
  return (
    <section className="rounded-lg border border-slate-700 bg-slate-900/80 p-4">
      <h2 className="text-sm font-semibold text-slate-100">Journey statistics</h2>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {metrics.map(({ key, label, icon: Icon }) => (
          <div key={key} className="min-h-[74px] rounded-md border border-slate-800 bg-slate-950/70 px-3 py-2.5">
            <p className="flex items-center gap-1.5 text-[10px] font-medium text-slate-500">
              <Icon size={12} /> {label}
            </p>
            <p className="mt-2 text-lg font-semibold tabular-nums text-slate-100">
              {values[key]}
              {key === 'averageInferenceMs' ? <span className="ml-1 text-[10px] font-medium text-slate-500">ms</span> : null}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

export default JourneyStats;
