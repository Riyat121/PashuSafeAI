# Module 15 · Presentation and verification

## Navigation

The former eleven links are now eight. All existing URLs remain available.

| Group | Open | Previous entry or additional route |
|---|---|---|
| Monitoring | Overview / | Dashboard, recent records and the public incident list at /incidents |
| Monitoring | CCTV Monitoring /monitoring | AI Detection /detection, recorded room launch, protected /authority/cctv |
| Monitoring | Live Hazard Map /map | Existing public map |
| Driver Safety | Driver Mode /driver-mode | GPS by default, old /journey link, dashcam at /driver-mode?mode=dashcam |
| Authority | Authority Portal /authority | Officer queues and searchable incident history |
| Authority | Hotspot Analytics /analytics | Repeated sightings, investigation and interventions |
| Authority | Livestock Registry /livestock | Tag and ownership records |
| Demonstration | Experience Live Demo /cctv-demo | CCTV demonstration. Previous vehicle simulation remains at /simulation |

The public overview uses incident counts and excludes simulation rooms. Camera health remains inside officer access. High-risk location investigations require sign-in. Demo milestones record events across the room. Driver Alerted means a connected driver or combined view rendered an in-range warning for the current journey. It does not indicate that a person saw it or heard audio. A role watching only a camera cannot acknowledge delivery. Authority response includes verification or rejection. Reset the scenario between demonstrations.

## Manual checks

1. Use a checkout configured for an isolated test replica set. Follow [local startup](CCTV_GUIDE.md) for the three terminals and the [officer seed procedure](../README.md) for a fictional account. Open http://localhost:5173/ and confirm the three primary actions. Check the mobile menu and the public incident list through Recent incidents.
2. Open CCTV Monitoring. Choose Image Detection, select a small authorized JPEG (800 × 600 works for testing), enter 28.5285 and 77.365 and submit only against the isolated database. Check detection counts, boxes and pending review. Choose Live Camera Monitoring and Manage cameras while signed out. Confirm the officer sign-in screen and return to camera management after login.
3. Open Driver Mode. Start a GPS journey and deny permission. Confirm warnings pause and no camera is requested. End the journey, allow location in site settings and restart while stationary. Use Test Voice and a supported language. Switch to Dashcam Detection, select a recorded driving clip and test start, pause, resume and stop. A dashcam report can write to the test database.
4. Open Experience Live Demo. Create a room. Keep Combined visible and press Present. For three windows use the same room code in CCTV, Driver and Authority. Only one window should run the recording. Use the [recording and polygon instructions](CCTV_GUIDE.md). Start monitoring and confirm the first three milestones after a stable sighting. Enable voice in one driver view. Select 240 km/h for accelerated playback, then Start journey. Watch for the fourth milestone at 2 km. Wait for 1 km, 500 m and 200 m before verification. Restart the journey for a second pass. Verify, assign and resolve. Confirm the last two milestones, removal of the warning and no new public incidents. Use Reset scenario to clear the room.
5. In Authority Portal search Incident history, open Review, verify a fictional report and check Active hazards. Check Assigned, Resolved and the separate Rejected and Expired filters. The overview shows pending review alongside totals. Inspect Analytics for recurring locations and possible causes. Use only fictional livestock records to check tag lookup and sighting history.
6. Repeat the layout checks in browser device mode at 320, 375, 390, 768, 1024 and 1440 pixels. Check overflow, readable controls, map layout and the mobile menu.

## Deployment

Only the existing web service needs a new build after approval. React, the officer history query and the room banner acknowledgement must be released together. No changes to the Python service, environment variables, Render blueprint, billing, MongoDB schema or existing authentication are required. Rooms remain process-local. Restarting the web service clears them.

## Screenshots

- overview · [Desktop](screenshots-module15/overview.png) · [Mobile](screenshots-module15/overview-mobile.png)
- monitoring · [Desktop](screenshots-module15/monitoring.png) · [Mobile](screenshots-module15/monitoring-mobile.png)
- recording · [Desktop](screenshots-module15/recording.png) · [Mobile](screenshots-module15/recording-mobile.png)
- live · [Desktop](screenshots-module15/live.png) · [Mobile](screenshots-module15/live-mobile.png)
- map · [Desktop](screenshots-module15/map.png) · [Mobile](screenshots-module15/map-mobile.png)
- driver · [Desktop](screenshots-module15/driver.png) · [Mobile](screenshots-module15/driver-mobile.png)
- dashcam · [Desktop](screenshots-module15/dashcam.png) · [Mobile](screenshots-module15/dashcam-mobile.png)
- authority · [Desktop](screenshots-module15/authority.png) · [Mobile](screenshots-module15/authority-mobile.png)
- cctv · [Desktop](screenshots-module15/cctv.png) · [Mobile](screenshots-module15/cctv-mobile.png)
- analytics · [Desktop](screenshots-module15/analytics.png) · [Mobile](screenshots-module15/analytics-mobile.png)
- livestock · [Desktop](screenshots-module15/livestock.png) · [Mobile](screenshots-module15/livestock-mobile.png)
- demo · [Desktop](screenshots-module15/demo.png) · [Mobile](screenshots-module15/demo-mobile.png)
- warning · [Desktop](screenshots-module15/warning.png) · [Mobile](screenshots-module15/warning-mobile.png)

[Combined](screenshots-module15/combined.png) · [Near warning](screenshots-module15/near.png) · [Resolved](screenshots-module15/resolved.png) · [History](screenshots-module15/history.png)

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Cattle sample and derived imagery adapted from [Kim Hansen (Slaunger)](https://commons.wikimedia.org/wiki/File:Cow_(Fleckvieh_breed)_Oeschinensee_Slaunger_2009-07-07.jpg) under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).

## Local verification · 19 December

124 tests passed (36 frontend, 67 backend, 21 AI). The production Vite build succeeded with environment file loading disabled. A temporary Express production instance, local replica set, fictional officer, Chromium and CPU YOLO were used. All twelve principal page or mode layouts were checked for document overflow at the six requested widths. Public legacy URLs remained available. Protected routes redirected to login and the officer returned to camera management after signing in. The mobile sidebar opened Driver Mode, which started and ended GPS alerts without requesting a camera. Recorded dashcam playback ran and issued successful requests.

The original 5.5 MB sample exceeded the 4 MB production uploader limit. An 800 × 600 in-memory JPEG copy produced a cow detection, one pending record and a successful officer verification from History. The separate CCTV room used an animated cattle photograph encoded as a short WebM. Combined and separate views synchronized, all four provisional stages appeared before officer action, four speech requests were captured, and verification and resolution propagated. The simulation check found zero incident records and zero public CCTV alerts.

Physical GPS, camera hardware, highway video, audible speech and the hosted release remain unverified. Analytics and registry were checked for authenticated page loading and layout. Their full investigation and ownership transfer workflows were not manually replayed. Width checks do not establish usability on every device.

[Image result](screenshots-module15/image-result.png) · [Active queue](screenshots-module15/active-review.png) · [Mobile navigation](screenshots-module15/navigation-mobile.png) · [Dashcam playback](screenshots-module15/dashcam-running.png)
