import { Search } from 'lucide-react';
import { clearFilters } from '../../utils/mapUtils.js';

export default function MapFilters({ filters, change, nearby }) {
  const field = (name, label, values) => <select aria-label={label} value={filters[name]}
    onChange={e => change({ ...filters, [name]:e.target.value })}>
    <option value="">{label}</option>
    {values.map(v => <option key={v} value={v}>{v === 'ai' ? 'AI' : v[0].toUpperCase()+v.slice(1)}</option>)}
  </select>;
  return <div className="map-filters">
    <label className="relative col-span-2">
      <Search size={15} className="absolute top-2.5 left-3 text-slate-400"/>
      <input type="search" aria-label="Search incidents" placeholder="Animal, road, address or ID" value={filters.search}
        onChange={e => change({ ...filters, search:e.target.value })}/>
    </label>
    {field('animalType','All animals',['cow','buffalo','dog','goat','horse','sheep','other'])}
    {field('source','All sources',['ai','manual','patrol','fleet'])}
    {!nearby && <>
      {field('status','All statuses',['pending','verified','resolved','expired'])}
      <select aria-label="Hazard history" value={filters.scope} onChange={e => change({ ...filters, scope:e.target.value })}>
        <option value="all">All incidents</option>
        <option value="active">Active hazards only</option>
        <option value="history">Historical incidents</option>
      </select>
    </>}
    <button className="col-span-2 justify-self-end text-indigo-700" onClick={() => change(clearFilters)}>Clear filters</button>
  </div>;
}
