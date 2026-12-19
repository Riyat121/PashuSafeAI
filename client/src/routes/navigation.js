export const groups = [
  ['Monitoring', [['Overview','/'],['CCTV Monitoring','/monitoring'],['Live Hazard Map','/map']]],
  ['Driver Safety', [['Driver Mode','/driver-mode']]],
  ['Authority', [['Authority Portal','/authority'],['Hotspot Analytics','/analytics'],['Livestock Registry','/livestock']]],
  ['Demonstration', [['Experience Live Demo','/cctv-demo']]],
];

export function section(path) {
  return ({'/detection':'/monitoring','/authority/cctv':'/monitoring','/journey':'/driver-mode',
    '/incidents':'/authority','/simulation':'/cctv-demo'})[path] || path;
}
export const modes = {
  monitoring:[
    ['Image Detection','/detection','Analyze a photo and submit a location-based report.'],
    ['Recorded Video Monitoring','/monitoring?mode=video','Run real detection on a recording in an isolated simulation.'],
    ['Live Camera Monitoring','/monitoring?mode=live','Manage authorized cameras with an officer account.']
  ],
  driver:[
    ['GPS-Based Safety Alerts','/driver-mode','Receive location-based warnings without using a camera.'],
    ['Dashcam Detection','/driver-mode?mode=dashcam','Detect and report sightings using a camera or driving video.']
  ]
};
