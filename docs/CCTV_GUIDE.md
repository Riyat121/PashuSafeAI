# Module 14 · CCTV monitoring and driver warnings

## Rehearsal

Use an authorized, anonymized recording playable in Chrome or Edge. Choose a stationary view with at least 10 seconds of visible cattle, including their feet. The repository does not supply highway footage. For a test only, make a short screen recording of the bundled ai-service/tests/samples/cattle.jpg with gentle continuous zoom. Label this as a moving still, not field evidence. Identical frames are rejected.

1. Follow README installation, YOLO weights and dedicated local replica set setup. Use an isolated development checkout configured only for that database. Never point tests at the hosted database. From the repository root run these commands in separate PowerShell terminals.

```powershell
cd ai-service
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```
```powershell
npm.cmd --prefix server run dev
```
```powershell
npm.cmd --prefix client run dev
```

2. Visit http://localhost:5173/cctv-demo and choose **Create CCTV room**. Use **Combined** and **Present** for one screen. For three windows use the same room code in each, choosing CCTV, Driver and Authority. Keep the CCTV window visible. Only that browser plays the footage. Other participants receive structured events. Anyone with the code can operate this fictional scenario.
3. Choose the file. Use **Edit road region**, **Reset polygon**, tap around the carriageway in order, **Save road region**. Exclude shoulders and fields. Use at least three corners. For a negative test keep the animal's feet outside the polygon.
4. Keep **Loop recording** checked. Choose **Start monitoring** on CCTV and wait for a provisional case. On Driver choose 60 km/h, English or an available Hindi voice, **Test Voice**, then **Enable voice** and **Start journey**. Confirm the device actually plays the test. At 2.5 km expect a provisional monitoring banner immediately. Expand **Warning diagnostics** to inspect matching. Keep the animal visible during the approach. Four successful absence samples can withdraw the warning even during replay.
5. Leave the case provisional for the first run. At 60 km/h expect preliminary, advisory, near and critical stages approximately 30, 90, 120 and 138 seconds after starting. Expect silence after passing at about 150 seconds. For a quick run choose 240 km/h (accelerated simulation only). Use **Pause journey** and **Resume journey** to hold position without stopping the recording. **Restart journey** returns to the starting position and **Reset journey** returns to idle. On a second approach choose **Verify**, **Assign patrol** and **Resolve**. Check removal in Driver. **Reset scenario** clears the room and unloads the recording. Disable looping to test end-of-video and stale warning expiry. No new observation for 120 seconds expires a provisional warning by default. A stopped feed never proves clearance.
6. For hosted testing after an authorized release, open the HTTPS web origin plus /cctv-demo on each device. Warm both services, wait for model readiness and repeat steps 2–5 with one active recording. Use the same web instance. Check developer tools for successful frame responses and Socket.IO connectivity. A restart loses rooms. Use only fictional sessions on the public demo. Do not register a live source for this rehearsal.

## Officer and receiver

On an isolated installation seed an officer using the README authority procedure. Sign in at /authority/login and open /authority/cctv. Register a unique short ID, name, highway, segment, direction, road section and approximate section latitude and longitude. Select the camera and calibrate its polygon against the matching view. For recordings use **Monitor recording in isolated simulation** and reselect the local file. Only the polygon transfers to a fictional camera. For authorized browser video use **Enable camera**, save the region and start monitoring. For the adapter use a calibration clip from the same viewpoint. Check last frame, detection time and health. Disable the camera to block further ingestion.

Live sources create pending reports through the existing incident service. Review, verify, assign and resolve through /authority. Ordinary incident aggregation, history and analytics rules apply. Generic species detection cannot identify a registered animal or owner. Live monitoring writes to MongoDB. Use a separate test database for rehearsals.

Open /journey on a stationary test device over HTTPS or localhost. Start the journey, allow location and optionally enable speech. No camera is required. Deny GPS in a second session to check paused warnings. For corridor tests use browser location emulation with successive fresh points along client/src/cctv/match.js and distanceUtils.js. Use NX-98 toward Greater Noida, with the monitored section near 28.5285, 77.365. Check both travel directions. Do not interact with a device while driving.

## How decisions work

The browser samples compressed JPEGs every 1.75 seconds by default and skips overlapping work. The original recording stays local. Express calls the existing protected YOLO service. Each box's bottom midpoint approximates ground contact. Boundary and outside detections do not qualify. Consecutive qualifying observations of a species update one hazard. Animal count is per frame, observations are repeated sightings and reports are incident submissions. Absence across successful samples can withdraw a provisional warning. Verified resolution remains with officers. Stalled, flat, identical or failed frames are not absence evidence. These checks cannot detect all obstructions or spoofed streams.

The driver matches rounded section coordinates locally against an illustrative corridor. Reliable heading or movement determines approach. Unknown routes or uncertain direction reduce confidence and suppress escalation. GPS fixes must be under 15 seconds old with accuracy at most 100 m. Prototype distances are 3000, 2000, 1000, 500 and 200 m. Speech is suppressed by incident, status and zone. Distances, time estimates and camera positions are approximate. No lane precision, validated stopping distance, guaranteed delivery or background operation is claimed.

## Configuration

No new secrets are needed for recorded simulation. Keep existing Render secrets, same-origin web service and one CPU inference worker. Optional web service variables are CCTV_CONFIDENCE_PERCENT (65), CCTV_STABLE_FRAMES (2), CCTV_ABSENT_FRAMES (4), CCTV_PROVISIONAL_SECONDS (120) and CCTV_PUBLIC_PROVISIONAL (false). Only explicit true enables pending CCTV alerts on the live receiver. This setting does not change other incident APIs. VITE_CCTV_ZONES_M is an optional public comma-separated build setting for five descending distances in metres.

For an authorized adapter, register source adapter. Set CCTV_ADAPTER_ID and a distinct random CCTV_ADAPTER_SECRET (at least 32 characters) on Express and the private edge host only. On the edge host set CCTV_WEB_ORIGIN to the HTTPS web origin without trailing slash, CCTV_RTSP_URL privately to the approved RTSP stream with a literal RFC1918 IPv4 address, CCTV_ALLOWED_ENDPOINT to that exact IP and port separated by a colon (default port 554), and optionally CCTV_INTERVAL_SECONDS (1.5–5). Restrict outbound traffic at the firewall to the approved camera and backend, including protection against redirected connections. Only then set CCTV_EGRESS_RESTRICTED=yes. The flag is an operator acknowledgement and cannot enforce firewall rules. Never paste streams into the portal or command line.

Use a separate edge Python environment with requests and opencv-python-headless installed. Run python ai-service/cctv_adapter.py from the root. The adapter reconnects for each sample and posts a compressed JPEG over HTTPS. It supports one configured camera per backend key. No RTSP listener or additional Render service is required.

## Pilot boundaries

The browser must remain open and active. Use a single active feed for the demo. The server has one analysis slot, a 512 KiB JPEG limit and a 50-frame per minute IP limit. Room state is process-local and camera listings are bounded to 100. Assess hosted cold starts and memory separately. Physical camera, RTSP, GPS, audible speech, field precision and sustained load require independent validation.

## Visual credits

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Cattle frames, crops and overlays adapted from the [Fleckvieh photograph by Kim Hansen (Slaunger)](https://commons.wikimedia.org/wiki/File:Cow_(Fleckvieh_breed)_Oeschinensee_Slaunger_2009-07-07.jpg) under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). Retain attribution and share adaptations under the applicable terms.

## Local verification · 17 December 2026

All 119 automated tests passed (66 Express, 32 frontend, 21 Python including real model tests). Vite production build passed with production mode explicitly selected, environment files disabled and output in a temporary directory. A separate test-mode build used development API routing and failed browser checks. Use production mode when serving the bundle via Express.

Chromium ran against local Express, CPU YOLO and a new isolated MongoDB replica set. The input was an animated cattle photograph encoded as WebM. This validates transport and real model execution on a controlled input. There was no highway dataset or live camera in this test.

| Single local rehearsal | Result |
|---|---|
| First qualifying observation to automatic hazard | 1,243 ms |
| Creation to driver Socket.IO event parsing | 3 ms on loopback |
| Creation to visible provisional banner | 2,654 ms including travel into range |
| Express call to AI service including transport | 143 ms on the generating sample |
| Sample spacing | 1,707 / 1,754 / 1,763 ms, approximately 0.57 frames/s |
| Peak Windows working set | Python 247.8 MiB, Node 105.3 MiB, separate processes |
| Duplicate handling | Four observations on one hazard. Four distinct verified speech requests, one per audible zone |
| Simulation persistence | Zero incidents after three-screen and combined playback |

Verified provisional display, verification, assignment, passing, resolution, pause, resume, restart and stop. Speech was intercepted to count requests. The mobile driver layout fit a 375 px viewport. A separate isolated run denied anonymous access, registered an officer camera, posted recompressed test JPEGs, created one pending incident on frame two, updated it on frame three and rejected an exact repeat with HTTP 422. The live alerts endpoint returned zero pending and one after officer verification. GPS denial paused warnings with zero camera calls. No secret variable references were found in the checked frontend source. This is not a full log audit or a hosted performance benchmark.

[Camera](screenshots-cctv/cctv.png) · [Provisional](screenshots-cctv/provisional.png) · [Verified](screenshots-cctv/verified.png) · [Mobile](screenshots-cctv/driver-mobile.png) · [Control](screenshots-cctv/control.png) · [Combined](screenshots-cctv/combined.png) · [Officer](screenshots-cctv/officer.png)

An injected HTTP 503 displayed a retry message. Subsequent real inference generated the hazard automatically. A browser fix aged 60 seconds left warnings paused.

## 18 December warning regression

The old starting point was 4,360 m upstream. At 60 km/h it took about 142 seconds to reach speech range, exceeding the default lifetime of a single sighting. The starting offset now uses route distance to the camera minus 2,500 m. Monitoring appears immediately for an eligible existing hazard. Speech begins within 2 km. A later detection inside that range uses the current stage immediately.

Local Chromium and real CPU YOLO used a short animated cattle still. A 60 km/h journey requested preliminary speech without review and the loop produced 19 observations on one hazard. Combined mode at accelerated speed requested four distinct provisional announcements. In one in-range run the first qualifying observation preceded creation by 1,423 ms and the banner by 1,432 ms. These are local timings, excluding the wait for the first sample. Audio requests were intercepted. Test the actual device, original video and hosted conditions separately.

[60 km/h preliminary](screenshots-cctv/preliminary-60.png) · [Automatic combined view](screenshots-cctv/combined-automatic.png) · [Critical stage](screenshots-cctv/critical.png)

## Module 15 · Consolidated navigation

Use Experience Live Demo (/cctv-demo) for the six-stage presentation. CCTV Monitoring (/monitoring) groups image reports, recorded simulation and protected camera access. Driver Mode (/driver-mode) starts with GPS alerts. Dashcam Detection is opt-in. Authority Portal includes searchable history and seven queue views. Existing deep links remain available. See the [walkthrough, screenshots and local verification](MODULE_15.md).
