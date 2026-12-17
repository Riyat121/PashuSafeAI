export default function ResolveIncidentModal({ types }) {
  return <label>Resolution type
    <select name="resolutionType" required defaultValue="">
      <option value="" disabled>Choose an outcome</option>
      {types.map(type => <option value={type} key={type}>{type.replaceAll('_',' ')}</option>)}
    </select>
  </label>;
}
