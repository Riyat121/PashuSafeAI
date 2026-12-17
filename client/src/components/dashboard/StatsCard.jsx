function StatsCard({ label, value, icon: Icon, tone = 'indigo', loading = false }) {
  const tones = {
    indigo: 'bg-indigo-50 text-indigo-700',
    orange: 'bg-orange-50 text-orange-700',
    blue: 'bg-blue-50 text-blue-700',
    green: 'bg-emerald-50 text-emerald-700',
  };

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[13px] font-medium text-slate-500">{label}</p>
          {loading ? (
            <div className="skeleton mt-3 h-8 w-20 rounded" />
          ) : (
            <p className="mt-2 text-[28px] font-semibold tracking-tight text-slate-900">
              {Number(value || 0).toLocaleString()}
            </p>
          )}
        </div>
        <div className={`flex size-10 items-center justify-center rounded-lg ${tones[tone] || tones.indigo}`}>
          <Icon size={19} strokeWidth={1.9} aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}

export default StatsCard;
