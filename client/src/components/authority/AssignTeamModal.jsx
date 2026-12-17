export default function AssignTeamModal({ teams, current }) {
  return <label>Simulated response team
    <select required name="assignedTeam" defaultValue="">
      <option value="" disabled>Choose a team</option>
      {teams.filter(t=>t !== current).map(team => <option key={team}>{team}</option>)}
    </select>
    <span className="text-xs text-slate-600">Records an assignment only. No dispatch or notification will be sent.</span>
  </label>;
}
