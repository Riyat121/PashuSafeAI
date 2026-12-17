export default function LivestockTable({data,query,change,open}){
  return <section className="stock-sheet space-y-4">
    <form className="flex flex-wrap items-end gap-2" onSubmit={e=>{e.preventDefault();change({...Object.fromEntries(new FormData(e.target)),page:1});}}>
      <label className="grow">Search<input name="search" placeholder="Animal ID, tag, locality or owner" defaultValue={query.search}/></label>
      {['species','status'].map(k=><label key={k} className="capitalize">{k}<select name={k} defaultValue={query[k]}>
        <option value="">All</option>{data[k==='species'?'species':'statuses'].map(v=><option key={v} value={v}>{v.replaceAll('_',' ')}</option>)}</select></label>)}
      <button className="stock-button">Apply filters</button>
    </form>
    <div className="overflow-auto"><table className="mobile-records w-full text-left text-xs">
      <thead><tr>{['Animal / tag','Species','Locality','Owner','Status','Sightings'].map(h=><th key={h}>{h}</th>)}</tr></thead>
      <tbody>{data.rows.map(r=><tr key={r.animalId}>
        <td data-field="Animal / tag"><button className="whitespace-nowrap font-semibold text-indigo-700" onClick={()=>open(r.animalId)}>{r.animalId}</button><p>{r.earTagId||'No tag'}</p></td>
        <td data-field="Species">{r.species}</td><td data-field="Locality">{r.registeredLocality||'Unknown'}</td><td data-field="Owner">{r.owner||'Unlinked'}</td>
        <td data-field="Status">{r.registrationStatus.replaceAll('_',' ')} {r.ownershipStatus==='disputed'&&'· disputed'}</td>
        <td data-field="Sightings">{r.count} {r.review&&<b className="text-amber-700">Review</b>}</td>
      </tr>)}</tbody></table></div>
    {!data.total&&<p>No matching livestock records. Register an animal or change the filters.</p>}
    <div className="flex flex-wrap justify-between gap-2"><button disabled={query.page<=1} onClick={()=>change({...query,page:query.page-1})}>Previous</button>
      <span>{data.total} animals · Page {query.page} of {Math.max(1,Math.ceil(data.total/8))}</span>
      <button disabled={query.page*8>=data.total} onClick={()=>change({...query,page:query.page+1})}>Next</button></div>
  </section>;
}
