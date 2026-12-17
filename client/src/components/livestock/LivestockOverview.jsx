const labels={registered:'Registered animals',unidentified:'Unidentified',owners:'Owners',repeat:'Repeat sightings',pending:'Ownership reviews',reclaimed:'Reclaimed'};
export default function LivestockOverview({stats}){
  return <section className="stock-sheet grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6">
    {Object.entries(labels).map(([k,v])=><div key={k} className="border-l-2 border-teal-500 pl-3">
      <p className="text-xs text-slate-500">{v}</p><strong className="text-2xl">{stats[k]}</strong></div>)}
  </section>;
}
