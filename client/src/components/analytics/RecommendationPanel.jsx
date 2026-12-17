export default function RecommendationPanel({data,run,busy}){
  return <section className="sheet space-y-3"><h2>Possible contributing factors · unverified clues</h2>
    <p>{data.demo?'Use fictional local context.':'Optional Overpass lookup sends only rounded location, radius and map filters.'}</p>
    <button disabled={busy} className="primary" onClick={()=>run({action:'lookup'})}>Investigate location</button>
    {data.area&&<p>{data.area.message} · {data.area.features.join(', ')||'No usable features'}</p>}
    <p className="text-xs">Missing map data cannot rule out a feature. Markets do not prove waste and a fence may be intact.</p>
    {data.suggestions.map((r,i)=><div className="rounded-r-lg border-l-4 border-amber-500 bg-amber-50 p-3" key={i}>
      <b>{r.factor} · {r.status}</b><p>{r.observation}. {r.action}.</p>
      <p className="text-xs text-slate-500">{r.limit}</p></div>)}
  </section>;
}
