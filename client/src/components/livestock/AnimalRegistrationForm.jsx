import {OwnerOptions} from './OwnerProfile.jsx';
export default function AnimalRegistrationForm({data,save,busy,open}){
  return <section className="stock-sheet space-y-4"><h2>Register an animal</h2>
    <p>Internal record only. Use a locality centre, never a residential address. Leave the owner blank for unidentified livestock.</p>
    <form className="grid gap-3 sm:grid-cols-2" onSubmit={e=>{
      e.preventDefault();const f=e.target;
      save('',{...Object.fromEntries(new FormData(f)),review:f.review.checked},r=>open(r.animalId));
    }}>
      <label>Species<select name="species">{data.species.map(s=><option key={s}>{s}</option>)}</select></label>
      <label>Gender<select name="gender"><option>unknown</option><option>female</option><option>male</option></select></label>
      {Object.entries({earTagId:'Existing ear tag ID',breed:'Breed',colour:'Colour',approximateAge:'Approximate age in years',
        distinguishingFeatures:'Distinguishing features',registeredLocality:'Registered locality',latitude:'Locality latitude',longitude:'Locality longitude'}).map(([k,v])=>
        <label key={k}>{v}<input name={k} maxLength={120}/></label>)}
      <label>Verified owner<select name="ownerId"><option value="">Unidentified</option><OwnerOptions owners={data.owners}/></select></label>
      <label>Ownership effective from · IST (default now)<input name="effective" type="datetime-local"/></label>
      <label><input type="checkbox" name="review"/> Unlinked ownership needs review</label>
      <button className="stock-button" disabled={busy}>Save animal</button>
    </form>
  </section>;
}
