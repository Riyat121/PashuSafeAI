import { ArrowUpRight, Construction } from 'lucide-react';
import EmptyState from '../components/common/EmptyState.jsx';
import { Link } from 'react-router-dom';

function ModulePlaceholder({ title, description }) {
  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand">Upcoming module</p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">{title}</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">{description}</p>
      </div>
      <section className="rounded-lg border border-slate-200 bg-white">
        <EmptyState
          icon={Construction}
          title="Not available in this release"
          description="This navigation area is reserved for a future PashuSafe AI module. No sample or fabricated data is shown."
          action={
            <Link to="/" className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:text-indigo-800">
              Return to overview <ArrowUpRight size={14} />
            </Link>
          }
        />
      </section>
    </div>
  );
}

export default ModulePlaceholder;
