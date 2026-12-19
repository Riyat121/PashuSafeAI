export function milestones(state,session) {
  const rows=state.hazards;
  return [
    ['Camera Monitoring',!!state.lastFrame],
    ['Animal Detected',!!state.lastDetection],
    ['Hazard Created',rows.length>0],
    ['Driver Alerted',!!session && rows.some(h=>h.bannerSession===session)],
    ['Authority Response',rows.some(h=>['verified','resolved','rejected'].includes(h.status))],
    ['Resolved',rows.some(h=>h.status==='resolved')]
  ];
}
