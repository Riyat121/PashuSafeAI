export default function HotspotRanking({rows,select}){
  return <section className="sheet min-w-0"><h2>Investigation priority</h2>
    <div className="max-h-72 overflow-auto"><table className="mobile-records w-full text-left text-xs">
      <thead><tr>{['Location','Cases','Reports','Priority'].map(h=><th key={h} className="p-2">{h}</th>)}</tr></thead>
      <tbody>{rows.map((r,i)=><tr key={r.id} className="border-t border-slate-100 hover:bg-indigo-50">
        <td data-field="Location" className="py-4 pr-2"><button className="text-left font-semibold text-indigo-700" onClick={()=>select(r)}>
          {r.roadName||r.roadId||'Location '+(i+1)}</button><div>{r.dominant} · {r.peak.name}:00</div></td>
        <td data-field="Cases" className="p-2">{r.confirmed}</td><td data-field="Reports" className="p-2">{r.reportCount}</td>
        <td data-field="Priority"><span className="priority" data-level={r.priority}>{r.priority} · {r.total}</span></td>
      </tr>)}</tbody></table></div>
    <p className="mt-3 text-xs text-slate-500">Scores guide field review only. They do not estimate collision probability.</p>
  </section>;
}
