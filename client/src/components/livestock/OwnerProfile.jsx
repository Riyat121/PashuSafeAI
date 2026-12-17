export function OwnerOptions({owners}){
  return owners.filter(o=>o.verificationStatus==='verified').map(o=><option key={o.ownerId} value={o.ownerId}>{o.name} · {o.ownerId} · {o.contactNumber}</option>);
}
export default function OwnerProfile({owner,owners,save,busy,demo}){
  if(owner!==undefined)return <div><h3>Current owner</h3>
    {owner?<><p>{owner.name} · {owner.verificationStatus}</p><p>{owner.ownerId} · {owner.contactNumber||'No number'}</p>
      <p>{[owner.village,owner.district,owner.state].filter(Boolean).join(', ')}</p></>:<p>No confirmed owner linked</p>}</div>;
  return <section className="stock-sheet space-y-4"><h2>Owner directory</h2>
    {!demo&&<form className="grid gap-3 sm:grid-cols-2" onSubmit={e=>{
      e.preventDefault();const f=e.currentTarget;
      save('/owners',{...Object.fromEntries(new FormData(f)),verified:f.verified.checked},()=>f.reset());
    }}>
      {Object.entries({name:'Owner name',contactNumber:'Optional phone',village:'Village',district:'District',state:'State'}).map(([key,label])=>
        <label key={key}>{label}<input name={key} maxLength={100} required={key==='name'}/></label>)}
      <label><input type="checkbox" name="verified"/> I verified this owner in person</label>
      <p className="text-xs">No Aadhaar numbers, identity documents or residential addresses.</p>
      <button disabled={busy} className="stock-button">Create owner</button>
    </form>}
    {owners.map(o=><div key={o.ownerId} className="flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-2">
      <span>{o.name} · {o.ownerId} · {o.contactNumber}</span>
      {o.verificationStatus==='verified'?<b>Verified</b>:<button disabled={busy} onClick={()=>{
        if(window.confirm('Confirm you verified this owner in person?'))save('/owners/'+o.ownerId+'/verify',{});
      }}>Confirm verification</button>}</div>)}
  </section>;
}
