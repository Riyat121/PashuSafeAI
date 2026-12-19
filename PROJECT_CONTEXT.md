# PashuSafe AI

Module 12 verification, 17 December 2026. IIT Madras Road Safety Hackathon 2027. Prioritize one repeatable detection-to-resolution demonstration over expanding scope. See the root and AI service READMEs for setup. Defaults below come from source. Local environment files were excluded.

## Architecture and implemented modules

1. **Backend** — `server/src/server.js` waits for MongoDB before listening on port 5000. `app.js` configures a single CORS origin, parsers, routes and error middleware. Controllers wrap service results in success/data responses. GET `/api/v1/health` reports databaseStatus even when disconnected. Check the body. It does not check YOLO.
2. **Incidents** — `server/src/routes/incident.routes.js` mounts under `/api/v1/incidents`. POST creates, GET lists with filters and pagination, GET `/:id` reads detail. Mongoose stores GeoJSON Point coordinates in longitude, latitude order with a 2dsphere index. PATCH `/:id/status` atomically accepts pending → verified or rejected, then verified → resolved. Verification sets a ten-minute expiry. GET `/nearby` uses latitude, longitude and radius in metres (default 2000, maximum 50000). Only verified, unexpired records qualify. Lists retain history.
3. **Inference** — `ai-service/app/main.py` loads local YOLO26n weights once per process. Check GET `/health` for modelLoaded. FastAPI validates JPEG/PNG uploads, bounds decoded dimensions and runs detection in a thread pool with a per-model lock. Defaults are CPU, 640 input and 0.50 confidence. Only cow, dog, horse and sheep pass the model and Express filters. Buffalo, goat and other are available in the incident schema only.
4. **Integration** — `server/src/services/ai.service.js` forwards multipart file to FastAPI on port 8000 at POST `/api/v1/detect`, validates counts, labels and box bounds, and maps upstream errors. Express POST `/detect` also requires latitude and longitude. Positive results create or merge a report per species with count, mean confidence and shared timestamp in one transaction. Empty results return 200 without writes. POST `/detect/annotated` independently runs inference and returns JPEG without persistence.
5. **Web app** — React, Vite, Tailwind, lazy BrowserRouter pages, Redux Toolkit slices and Axios under `client/src`. Dashboard counts, chart, recent records, filters, incident details and image submission use real APIs. The Authority Portal handles protected review actions. Default API base is http://localhost:5000/api/v1. Match VITE_API_BASE_URL at build time and CLIENT_URL to the exact browser origin (default http://localhost:5173). Serve SPA routes with an index fallback.
6. **Driver Mode prototype** — `useAnimalDetection.js` samples browser camera or local video as JPEG up to 640 pixels every 1.5 seconds, skips overlapping requests and backs off on errors. Two qualifying samples at 0.65 trigger a species event, two misses clear it. Voice is opt-in. POST `/analyze` runs real inference and returns a temporary ID on positives. POST `/report-detection` consumes cached results plus coordinates. Simulation is the default and never saves. Live mode needs GPS for automatic reporting. References last 120 seconds by default, capped at 500, in one Express process. Restart loses them. Reporting uses a separate server threshold of 0.65 and 60-second cooldown by journey, rounded location and individual species.

## Module boundaries

| Module | Current boundary and next increment |
| --- | --- |
| 7 Map | Implemented. See Module 7 below. |
| 8 Nearby warnings | Implemented with Socket.IO, local proximity checks and isolated simulation rooms. |
| 9 Authority | Implemented. See Module 9 below. |
| 10 Duplicates and expiry | Implemented with transactional report grouping, expiry, recurrence and optional consented evidence. |
| 11 Hotspots | Implemented with officer investigations, intervention comparisons and an isolated history scenario. |
| 12 Livestock | Implemented. Officer-only internal registration, QR identification, linked incident history and welfare follow-up. |
| 13 Verification and deployment | Server, client and AI regression suites plus dedicated replica-set verification exist. Repeat the browser rehearsal on demo hardware. |

## Module 6.5 changes

- Driver Mode reads frame statistics and errors from the detection hook. Undefined values previously prevented the page from rendering. Pause keeps the session and counters. Resume reuses that session. Restart during a journey begins a new session at zero. Stop and natural completion end the session and retain final statistics until the next start. Effect cleanup clears sampling, timers and pending browser requests.
- The browser samples even when navigator.onLine reports offline. Failed inference displays an error and backs off. Driver Mode shares the layout's backend health check. Backend health alone does not prove model readiness.
- Each analysis returns expiresAt in epoch milliseconds for a positive reference. The browser keeps the latest visible stable species and waits for GPS without pausing inference. The fix must be at most 15 seconds old. The sighting must be younger than two sample intervals or three seconds, whichever is longer. A missing animal is immediately excluded from a pending submission. Two misses clear the presence event by default.
- The client sends animalTypes, a detectionId, coordinates and a live locationTimestamp. The server checks selected species against cached boxes and applies its confidence threshold. Mixed frames require explicit selection. Older single-species requests can omit the selection. Stability is measured by the browser across samples. The server validates the referenced frame and supplied timestamp, but cannot independently prove the camera source, GPS or multi-frame history.
- One submission sequence per continuous sighting and location retries transient errors up to three times after 1, 2 and 4 seconds. It reuses the same reference and coordinates, checks freshness before retrying and stops on cancellation. A successful replay returns the saved result. Reusing Mongo IDs also guards against duplicate writes after an uncertain commit. Aborting the browser cannot undo a committed transaction.
- In-flight reservations prevent simultaneous saves. Only successful writes start the timed cooldown for a species and location rounded to three decimal places. Speech uses its own cooldown. Failed sequences can be attempted again on a new sighting. The reference cache and cooldowns remain process-local.
- Generic incident creation rejects AI provenance, confidence and administrative fields. The internal AI transaction still supplies confidence. No authentication was added.
- GET /api/v1/incidents?summary=true&limit=6 provides recent rows, totalRecords and statusCounts in one request. The verified count in this summary is active only. Expired verified records remain stored and have a separate expired count. A missing expiry is treated as inactive. The ordinary verified list includes historical rows. Dashboard refreshes every minute. Redux ignores superseded list, detail, dashboard and upload responses.

## Module 6.5 verification results

| Check | Result |
| --- | --- |
| Server npm test | 33 passed. Route tests stub external services and database operations. |
| Client npm test | 7 passed. Delayed GPS, disappearance, expiry, bounded retries, cancellation, cooldown separation and Redux races. |
| AI pytest with RUN_REAL_MODEL_TESTS=1 | 17 passed including local YOLO26n weights, cow, two horses, blank image and annotated output. These samples do not measure field accuracy. |
| Production client build | Passed using fresh temporary output directories. |
| npm run verify:db | Passed on an isolated local MongoDB 8.0 single-node replica set. Connection, real transaction, two persisted species, GeoJSON, 2dsphere, pending exclusion, verification, nearby inclusion, resolution, expiry, retained history and summary count changes passed. Removed two owned records. Missing TEST_MONGO_URI stopped before connection. |
| Headless Chromium rehearsal | Passed against a production build, Express, real FastAPI/YOLO and an isolated replica set. Uploaded cattle.jpg and loaded dashboard. Used a generated WebM from the sample at a 500 ms sampling interval. Pause, resume, restart, reset, automatic end, manual stop, offline browser hint and zero simulation writes passed. |
| Failure rehearsal | Injected HTTP 503 and observed recovery. A synthetic camera stream and controlled GPS callbacks exercised stale and delayed fixes. Dropping a successful response caused a retry with the original reference. One live record and one reported incident were counted. |

Browser checks were one-off runs with the client and API served on one origin. Physical camera, real GPS, audible speech, separate-origin deployment, field accuracy and application database configuration remain unverified. No existing application credentials were needed.

## Repeating the checks on Windows

Start in the project root in each PowerShell terminal. Use the installed dependencies or follow the READMEs first. Weights and samples are ignored by Git. Confirm ai-service/models/yolo26n.pt and ai-service/tests/samples/cattle.jpg are present.

```powershell
Push-Location server
npm.cmd test
Pop-Location
Push-Location client
npm.cmd test
npm.cmd run build -- --outDir "$env:TEMP\pashu-build-$([guid]::NewGuid())"
Pop-Location
Push-Location ai-service
$env:RUN_REAL_MODEL_TESTS = '1'
$env:YOLO_OFFLINE = 'true'
.\.venv\Scripts\python.exe -B -m pytest -p no:cacheprovider -qs
Pop-Location
```

### Dedicated test replica set

Use a free local port 27165 and a new directory. In terminal 1 run the installed MongoDB 8.0 binary and leave it running. Never point this setup at an existing data directory.

```powershell
$dir = New-Item -ItemType Directory -Path "$env:TEMP\pashu-test-$([guid]::NewGuid())"
& 'C:\Program Files\MongoDB\Server\8.0\bin\mongod.exe' --dbpath $dir.FullName --port 27165 --bind_ip 127.0.0.1 --replSet pashuTest --oplogSize 50
```

In terminal 2, after the new server starts, initialize it once. Wait for primary election before verification.

```powershell
Set-Location server
node --input-type=module -e "import mongoose from 'mongoose'; await mongoose.connect('mongodb://127.0.0.1:27165/admin?directConnection=true'); await mongoose.connection.db.admin().command({replSetInitiate:{_id:'pashuTest',members:[{_id:0,host:'127.0.0.1:27165'}]}}); await mongoose.disconnect()"
Start-Sleep -Seconds 5
$env:TEST_MONGO_URI = 'mongodb://127.0.0.1:27165/pashusafe_test?replicaSet=pashuTest'
npm.cmd run verify:db
```

The script reads only TEST_MONGO_URI for connection settings. A dedicated database named pashusafe_test or pashusafe_test_<suffix> is required. It initializes model indexes, then removes only records matching both its generated IDs and unique marker. It leaves the database and indexes intact. Use a quiet database for the count comparison.

### Manual application rehearsal

1. Keep terminal 1 running. In terminal 2 use these process-only settings to isolate manual demo data from automated checks. The application entry point normally loads its own configuration. The unused dotenv path here prevents loading the existing file.

```powershell
$env:DOTENV_CONFIG_PATH = "$env:TEMP\unused-$([guid]::NewGuid())"
$env:MONGO_URI = 'mongodb://127.0.0.1:27165/pashusafe_test_demo?replicaSet=pashuTest'
$env:CLIENT_URL = 'http://localhost:5173'
$env:AI_SERVICE_URL = 'http://127.0.0.1:8000'
$env:PORT = '5000'
npm.cmd start
```

2. In terminal 3 run the AI service.

```powershell
Set-Location ai-service
$env:YOLO_OFFLINE = 'true'
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

3. In terminal 4 run the web app.

```powershell
Set-Location client
$env:VITE_API_BASE_URL = 'http://localhost:5000/api/v1'
npm.cmd run dev -- --port 5173 --strictPort
```

4. Check http://localhost:5000/api/v1/health for connected and http://127.0.0.1:8000/health for modelLoaded true. Open http://localhost:5173/detection and upload cattle.jpg at latitude 12 and longitude 77. Click Detect Animals & Report. Confirm one pending cow on the dashboard and in Incidents.
5. Use the Module 9 authenticated portal instructions in README.md to verify, assign, reconfirm, reject or resolve demo incidents. Anonymous status changes now return 401.

6. Open /driver-mode. Select Video simulation, choose a compatible MP4 or WebM with an animal visible for several seconds, enter both coordinates and start. Pause for five seconds and confirm Frames analyzed holds steady. Resume, restart and check counters reset. Let the video finish. Start journey should return. Confirm no extra incidents. Start again and press Stop mid-clip.
7. While stationary, select Live camera and grant access. Enable speech and start with GPS off. Show a clear cow image until a stable event appears. Enable GPS while still showing the animal. Confirm a single pending report after a fresh fix. Stop the journey and confirm the camera releases. Stop and restart FastAPI during a separate simulation to check the warning and recovery.
8. Stop the demo processes with Ctrl+C, leaving MongoDB until last. Close the temporary shells to discard their process settings. Manual demo records remain in the isolated demo database.

## Module 7 · Interactive Hazard Map

Open /map from Live Hazard Map. The database view starts at Noida (28.5355, 77.3910), zoom 12. Noida is a starting view, never a GPS reading. No API key is required. The map route loads Leaflet 1.9.4 and React Leaflet 5.0.0 on demand.

### How the pieces work

1. Leaflet is the map engine. It turns geographical coordinates into screen positions, handles zoom and dragging, and draws map layers. React Leaflet connects React components and state to those layers. A change in the incident list changes the markers while the underlying map stays mounted.
2. OpenStreetMap supplies the background street images. The browser requests visible tiles from https://tile.openstreetmap.org/{z}/{x}/{y}.png with standard browser caching and referrer behaviour. Keep the visible copyright link, allow browser identification and avoid prefetching or offline tile downloads. See the [OSM tile policy](https://operations.osmfoundation.org/policies/tiles/). Street imagery needs network access. A failed tile does not erase incidents.
3. LiveMap owns the selected source, filters, GPS snapshot and layout. useNearbyIncidents calls the existing Axios incidentApi. Express routes each GET through the incident controller and service to MongoDB. The controller wraps the result and Axios unwraps it. The hook validates rows, removes duplicate IDs and reports invalid records. No map action writes incidents.
4. Operations mode requests GET /api/v1/incidents?map=true&limit=100&page=1 and follows up to three pages. Express excludes rejected reports and sorts equal report times by ID. The list shows the latest 300 eligible reports at most. Fit matching incidents brings offscreen records into view. Filters and counts apply to the loaded set, independent of zoom. They cover animal, source, status, active or historical scope and a text search across road, address, animal and ID. History means resolved or expired.
5. MongoDB stores Point coordinates as [longitude, latitude]. The utility toLeaflet checks for exactly two finite numbers within range and returns a new [latitude, longitude] pair. For example [77.3910, 28.5355] becomes [28.5355, 77.3910]. IncidentMarker renders a custom SVG pin. A clock marks pending, a warning triangle marks active verified, a check marks resolved and an hourglass marks expired. Click a pin or a list row to see details. Real popups link to /incidents?incident=<id>.
6. Use current location explicitly requests a GPS fix through the existing geolocation hook. The map stops watching after the fix. Press the location control again to update it. The GPS coordinates and selected radius are sent to Express for nearby queries. Nearby mode calls GET /api/v1/incidents/nearby with latitude, longitude, radius and limit=301. MongoDB uses the location 2dsphere index and $geoNear to find verified, unexpired records nearest first. The extra result signals whether the nearest 300 were truncated. Existing calls without a limit retain their previous behaviour.
7. The blue dot is the shared fix or labelled demo origin. Leaflet draws a translucent circle in metres for 500 m, 1, 2, 5 or 10 km. Nearby mode restricts results to that circle. All locations keeps the circle as a reference. Distances are straight-line surface estimates, not driving routes. Nearby uses MongoDB distances. Local scenarios and operations rows use the haversine formula.
8. Fallback polling defaults to 15 seconds. Set VITE_MAP_POLL_MS in the client environment before starting or building for a different interval (minimum 5000 ms). Hidden tabs skip map requests and refresh on return. The refresh button runs the same fetch. One request sequence runs at a time. Changing source, query or leaving cancels old work. Last successful results stay visible with an error if refresh fails. Only explicit navigation, locating, fitting or changing radius adjusts the view.
9. The map and incident badges share the verified expiry rule. A timer targets the next expiry independently of polling. At the deadline the record becomes grey and leaves active results. Operations history remains accessible. An absent or invalid expiry never counts as active. Use a device with an accurate clock.
10. Explore Demo Scenario remounts the map with six fictional records from client/src/data/noidaScenario.js. The demo has a fixed origin and relative timestamps. It never queries or saves incidents and provides no links to real records. The global backend health indicator and background tile requests remain independent. Return to database unmounts the demo. Reopening demo resets its timeline.

### Manual map rehearsal

1. Follow the isolated application steps above. Open /map, expand Incidents on mobile, and confirm the browser waits for an explicit location request. Use Fit matching incidents to find the uploaded cow, select its row and open View Incident.
2. Verify the test record as described above. To test nearby without travelling, use browser developer tools to simulate the same coordinates in the isolated environment. Choose Use current location, change radius and verify the distance. Deny permission in a fresh session and confirm browsing remains available.
3. Explore Demo Scenario. Expect six fictional records including two active hazards. Select Active hazards only. After 90 seconds the cow expires and only the buffalo remains active. Clear filters and choose Historical incidents to find the cow. Return to database and confirm no demo records remain.
4. Pan, zoom and wait through a polling interval. Check that the view stays put. Test manual refresh, fullscreen, Escape, the mobile list and attribution. Disconnect the API to check the stale-data notice. A venue network that blocks OSM may prevent background imagery even in demo mode.

### Module 7 verification

- Client 14/14, server 35/35 and AI 17/17 passed. The Vite production build passed with a fresh output directory.
- An isolated MongoDB replica set passed the database verifier. Headless Chromium exercised a real YOLO photo upload, dashboard, database map popup and detail URL, nearby API with simulated GPS, demo filters, automatic expiry using a controlled browser clock, and a 375 × 812 mobile layout with attribution. A separate network-enabled desktop run loaded OSM street tiles.
- The recorded video and simulated live-camera checks use fixture footage and synthetic GPS. Device camera, GPS accuracy, physical mobile touch behaviour and venue connectivity still need rehearsal. The database used for testing is independent of the configured application database.

## Module 8 · Real-time communication

See [README — Live Simulation and nearby warnings](README.md#module-8--live-simulation-and-nearby-warnings) for the exact local commands, two- and three-tab instructions, threshold settings and beginner walkthrough. Start with the test replica set above. Open /simulation on localhost:5173 and use a new tab per role.

### Architecture and privacy

- Express connects to MongoDB before the HTTP server starts. server/src/config/socket.js attaches Socket.IO on the same port and applies CLIENT_URL. The client derives the origin from VITE_API_BASE_URL. A WebSocket is an open two-way channel. Socket.IO adds named messages, rooms, fallback transport and reconnection. socket.emit sends a message and socket.on receives one. The shared socketService owns the connection per tab.
- incident.service.js publishes after a manual save, after a committed AI transaction for uploads and Driver Mode, and after a successful status transition. incidentEvents.js emits incident:created, incident:verified, incident:rejected, incident:resolved and incident:expired. Changes also emit incident:updated. Only the ID and status enter the operations room. Expiry timers recheck the stored status, reload outstanding deadlines at startup and never delete records.
- There is no real incident mutation command on the socket. Real transitions require officer authentication and CSRF confirmation in every environment. Simulation tokens cannot authorize them.
- The map coalesces event notifications, refetches bounded REST data and keeps zoom, filters and the client expiry timer. It refreshes after reconnection or visibility restoration. VITE_MAP_POLL_MS is the fallback interval when disconnected or retrying an unsuccessful load. The Module 7 demo still uses only its local data.
- Driver Mode queries nearby verified hazards while sampling and with a permitted fix or explicitly supplied video coordinates. It rechecks after socket changes, reconnect, movement and periodically. An extra 200 m query margin allows local recalculation between queries. The GPS fix is sent to Express as a nearby query, never as a socket broadcast. The dedicated simulation does not use real GPS or real incident data.
- Haversine estimates surface distance. Heading and distance changes help distinguish approach from retreat, but cannot establish which road a vehicle uses. The default thresholds are 2,000 m monitoring, 1,000 m advisory, 500 m near and 200 m close. The nearest relevant active report takes priority. Suppression follows incident ID and zone and resets on a new journey or simulated run. Speech is optional and shares a gap with camera alerts.

### Room lifecycle

- Control Room creates a random eight-character code. A and B claim distinct roles. The server holds private rejoin tokens, checks role permissions, report identity, generation and drive run, and sends ordered, versioned snapshots only to the room. The client stores the returning role in sessionStorage. A lost connection triggers a rejoin. An Express restart requires a new code.
- Vehicle A loops local video, uses the existing frame analysis hook in simulation mode, and draws YOLO boxes on the matching sampled frame. It sends a detection reference and species. The server accepts unused, unexpired simulation references with matching detections at confidence 0.65 or above. Manual mode is explicitly labelled. Neither route calls the real incident service.
- A is stationary at the Noida Expressway reporting point (28.5285, 77.365). B interpolates along an illustrative polyline using server time, elapsed duration and speed. The browser subtracts travelled metres from the route length to A. It stops alerts when that difference becomes negative. No GPS stream is required. The timeline logs server timestamps and B's visual warning receipt even when speech is off.
- Rooms are process-local, capped at 64, with one report under review at a time and the most recent 60 timeline entries. Empty rooms expire after 15 minutes. Reset invalidates earlier commands and clears vehicle reservations for absent roles. Use one server process for the demonstration.

### Verification

Server 38/38, client 20/20 and AI 17/17 tests passed. Production build and isolated database checks passed. Chromium exercised three tabs with real YOLO inference on a WebM generated from the cattle test photo, A's report appearing in B and Control Room, verification, all three warning levels, passing the point, resolution and reset. The isolated incident collection remained empty. Manual fallback and rejection, presentation mode and rejoining B after reload also passed.

A second isolated browser exercise created a real pending report, confirmed the live map update, verified it via local REST, advanced a simulated GPS fix and checked that resolution removed the warning. The prior production restriction was superseded by Module 9. Existing dashboard, photo upload, map expiry, recorded playback and delayed GPS retry checks passed. Browser speech was instrumented to count messages, not to verify audible output. The isolated multi-tab check used the fallback background. A separate network-enabled test loaded the OSM tiles and verified attribution. Rehearse tile access, physical GPS and audible voice on the presentation device.

## Module 9 · Authority authentication and response

See [Module 9 Windows setup and walkthrough](README.md#module-9--authority-portal) for installation, environment variables, the masked seed prompt, login, test reports, anonymous 401 checks and lifecycle rehearsal. Use the dedicated replica set from this document. Module 9 supersedes the legacy status command in older setup notes.

1. Account creation is CLI-only. From server run npm.cmd run seed:authority with DEMO_MONGO_URI pointing explicitly at pashusafe_test_demo and all AUTHORITY_* process variables set. The command never falls back to MONGO_URI. Separate JWT_SECRET, JWT_TTL_MINUTES, HAZARD_TTL_MINUTES and DEMO_TEAMS settings govern the running server. No changes to existing environment files are needed.
2. Authentication proves who is signed in. The Authority model normalizes unique email and hashes passwords with bcrypt. POST /api/v1/auth/login compares the password and sets a signed JWT in an HTTP-only, SameSite Strict cookie. Secure is enabled in production. GET /auth/me under the same API root restores identity. React holds only the profile and CSRF confirmation in memory. Logout increments sessionVersion so even copied old tokens fail. Tabs use BroadcastChannel for sign-in and sign-out changes.
3. Authorization checks what the officer can do. ProtectedRoute guards /authority and redirects guests to /authority/login. Server middleware checks the JWT, database account, active flag, version, role, origin and CSRF header as appropriate. Driver Mode and simulations have no registration requirement. The global Axios client stays public. Only authApi opts into credentialed cross-origin requests.
4. The protected review queue paginates at ten rows. Search covers exact incident ID and partial location, animal or team names. Counts are database-wide. Assigned is a subset of Active. Expired is its own queue of inactive verified records. The review dialog shows a small Leaflet map and reporter details. Optional consented demo crops are covered in Module 10. A model confidence score cannot establish road obstruction.
5. The incident service delegates to review.service.js. Conditional updates push a history entry alongside each status or team change. A pending report can be verified or rejected. Verified reports can be resolved. Expired verified reports can also be reconfirmed. The default warning lifetime is ten minutes. Assigning a simulated team requires a current active report and matching previous team. No real notification is sent.
6. Private fields are omitted from ordinary Mongoose reads and explicitly projected out of geospatial aggregation. Socket.IO invalidations contain only ID and status. Assignment emits updated without cancelling the expiry timer. Reconfirmation renews it. Officer tabs re-fetch protected views. Map and driver clients obtain public data. Room actions still use the separate in-memory simulation service.
7. Limitations include account-wide logout, per-process rate limits, same-site cookie deployment, descriptive jurisdiction only, no image archive and no real dispatch. Use HTTPS and a private signing key in production. The CLI is a demo provisioner, not a public registration service.

### Verification

Run npm.cmd --prefix server test, npm.cmd --prefix client test and npm.cmd --prefix client run build from the root. With a dedicated TEST_MONGO_URI use npm.cmd --prefix server run verify:authority. The latter creates a generated test officer and two marked records, checks private and public responses, validates real socket payloads and removes only its fixtures.

Isolated checks passed for server tests (40), client tests (21), AI tests (17), the production build, real database transactions and the authority workflow. Two Chromium tabs exercised a seeded account, anonymous redirect, session restoration, verification, assignment, expiry and reconfirmation, resolution, rejection and logout. Public detail, list, summary and nearby responses omitted private fields. A public map and Driver Mode tab using simulated GPS saw the verified hazard, then resolution cleared the warning and updated the marker. The three-tab simulation passed real YOLO reporting, three warning levels, resolution, reset, manual fallback, rejection and zero simulation writes. No existing application database was used.

## Module 10 - Grouping sightings, recurrence and temporary evidence

### How reports become incidents

A report describes one observation. An incident is the case that appears on the map. Geospatial deduplication uses MongoDB's 2dsphere index and $geoNear to find candidate cases close to a report. Distance limits how far apart the observations can be. Time reduces the chance that an old sighting absorbs a fresh event.

| Server setting | Default | Meaning |
| --- | ---: | --- |
| DUPLICATE_RADIUS_METERS | 100 | Distance from the original incident point |
| DUPLICATE_WINDOW_MINUTES | 5 | Time from the last observation |
| RECURRENCE_RADIUS_METERS | 150 | Distance from a resolved case |
| RECURRENCE_WINDOW_DAYS | 7 | Look back from the new observation to resolution |
| HAZARD_TTL_MINUTES | 10 | Warning lifetime from verification or reconfirmation |
| EVIDENCE_ENABLED | false | Opt in to restricted still-image storage |
| EVIDENCE_HOURS | 24 | Crop lifetime, maximum 168 hours |
| EVIDENCE_ALLOWED_SHA256 | empty | Comma-separated hashes of approved local files |

These thresholds are prototype assumptions. GPS proximity cannot identify an individual animal. A pending or actively verified case can accept a matching species. Conflicting roadId, roadName or roadDirection values prevent a merge. Missing fields leave uncertainty on parallel roads. Supply consistent segment and direction labels. Location comparisons use straight-line distance.

If two drivers see three cows, reportCount becomes 2. The original animalCount remains 3. If a subsequent report sees two cows, latestAnimalCount becomes 2 and reportCount becomes 3. The original reportedAt remains unchanged. firstSeenAt and lastSeenAt track observation times, including delayed GPS reports. Older cases fall back to their original timestamp and count. Officers can inspect the most recent 30 report sources and counts. Older reports remain in IncidentReport. Public case source and confidence describe the original report.

**Retries and concurrency.** Send a new random Idempotency-Key header for each independent POST to /api/v1/incidents or /api/v1/incidents/detect. Reuse it with the same payload after a timeout. The upload form sends a requestId for the current selection. Select the file anew for a fresh observation. The server uses a unique report ID scoped by source and species. A replay returns the existing case. Changed data under that key yields 409. Legacy callers without keys get a best-effort 30-second exact-payload check on open cases. Two identical unkeyed observations can therefore undercount. Driver Mode reuses the cached reference's per-species ID and keeps separate in-memory cooldowns for each journey, species and location.

All reporting needs a transaction-capable replica set. Before searching, competing writers update a shared gate for each species in sorted order. MongoDB retries write conflicts, so a second transaction can see the first case. The tradeoff is that reports of one species serialize even across distant roads. The case and reports commit together. Socket.IO then sends only an ID and status. Clients reload the case and retain warning history by ID and distance zone.

**Expiry and resolution.** Extra reports never verify a case or extend a warning. Expiry ends warnings while preserving the verified record in Expired. Officers may reconfirm after checking again. Fresh sightings near expired cases require review. Resolution records an officer's decision to close the incident. The next compatible sighting after resolution can start a new pending case linked to the most recent qualifying resolved case. “Recurring location” describes a place. Its confirmed recurrence counter advances only on first verification. The new ID allows a fresh warning. Rejected records cannot absorb new sightings.

### Implementation and limitations

- server/src/services/dedup.service.js owns the report schema, geospatial query, per-species transaction gates and replay checks. incident.service.js validates manual and trusted AI input. review.service.js keeps conditional transitions and history together. No Incident TTL index is used.
- evidence.service.js is disabled by default. Explicit uploader consent and an operator-reviewed SHA-256 allowlist are required. Skip files with identifiable people or plates. Sharp writes a metadata-free animal crop to private local storage outside public assets. Officer-only reads expire immediately at the deadline. Cleanup runs at startup and every five minutes. Storage can disappear on ephemeral hosting. No video retention or automatic redaction. The README includes setup commands.
- simulationRooms.js keeps a fixed-point second report and resolved locations in memory. It never calls the persistent report service. A restart loses rooms, cached frames and cooldowns. Road identity is supplied by reporters. Missing road information may cause false merges. Module 11 adds a separate analytics scenario.

### Judge walkthrough

1. Follow the Module 9 isolated replica set and officer setup. Install server dependencies with npm.cmd ci on a fresh checkout. Start FastAPI, Express and Vite as in Modules 8 and 9. Use the optional evidence settings above before starting Express. Never point the rehearsal at a live reporting database.
2. Open /simulation in three tabs. Create a Control Room and join as A and B. Use A's YOLO report or Manual demo hazard. Verify, start B's drive and click **Report same point (demo)** during an approach. B reports the fixed hazard point independently of its animated position. Check for two reports on one marker and one speech request per zone. Resolve, then submit the same species from A without resetting. Look for **Recurring location** and a fresh pending case. Verify and restart the drive. Reset clears the room's memory. No simulation operation writes incidents or evidence.
3. For persistent reporting open /detection, /map and /authority. Upload the approved cattle JPEG at 28.5285, 77.365 with direction northbound and consent. Submit, inspect the officer preview and verify. Repeat the unchanged submission and check that the count stays at one. Reload the upload page, reselect the image and use 28.5286, 77.365 with the same direction. Look for two reports on one case and an unchanged warning expiry.
4. Try southbound to see a separate case. Resolve the northbound case and submit a fresh northbound sighting. Verify the recurring case once. For a quick expiry test set HAZARD_TTL_MINUTES to 1 before startup. Wait one minute, check Expired and the nearby view, then reconfirm after review.

### Verification

Run npm.cmd --prefix server test, npm.cmd --prefix client test and npm.cmd --prefix client run build from the root. In ai-service set RUN_REAL_MODEL_TESTS to 1 and YOLO_OFFLINE to true, then run .\.venv\Scripts\python.exe -B -m pytest -p no:cacheprovider -q. With the isolated Module 9 TEST_MONGO_URI, run npm.cmd --prefix server run verify:module10. This requires permission to create a random pashusafe_test_ database on that dedicated replica set. It uses temporary storage, clears its own fixtures and never falls back to MONGO_URI.

On 16 December 2026, 40 server, 22 client and 17 AI tests passed. The production build passed. verify:db, verify:authority and verify:module10 passed on disposable MongoDB replica sets. Coverage included competing submissions, delayed observations, retries, road and species conflicts, expired case handling, recurrence, evidence privacy and cleanup. Chromium verified a consented real YOLO upload merged into one map entry and a signed-in officer viewed the crop. Verification, assignment, reconfirmation, resolution, rejection, public map and nearby alerts, and cross-tab logout passed. Three simulation tabs exercised real inference on a clip made from the cattle sample, a second report, three speech requests, resolution, recurrence, reset and zero incident writes. Speech was intercepted. Rehearse actual sound, camera and GPS on the presentation device while stationary. See Module 11 for the subsequent analytics work.

## Module 11 practical guide

### Rehearsal for judges

1. Use the Module 9 isolated replica set, seeded officer and Express/Vite startup instructions. Sign in at http://localhost:5173/authority and choose **Hotspot Analytics** or visit http://localhost:5173/analytics. A fresh database should show an empty state. Historical analytics requires no running AI service.
2. Choose **Explore simulation**. Keep Last 30 days and All species. The banner reads “Simulated historical data — demonstration only”. Four weighted circles represent 43 fictional confirmed incidents with 83 reports along the Noida corridor. No claims are made about these real-world locations.
3. Select **Sector 150 crossing** on the map or in the table. Show the priority breakdown, 18 cattle sightings, morning pattern and incident history. Click **Investigate location**. Explain that a mapped fence only suggests what to inspect. The fictional lookup works without Overpass.
4. Add a note and click **Open investigation**. Choose **Record findings**, select damaged fencing and describe a fictional inspection. Submit. Choose **Confirm cause**, select the finding, check the field confirmation and add a note. Choose **Assign inspection**, enter a simulated repair team and describe the repair in Notes. This records an assignment without dispatching anyone.
5. To demonstrate a new repair, choose **Record intervention** and Fence repair. The simulated completion uses the current time. The comparison shows **Monitoring in progress**. Use Monitor results to set a follow-up date. Expand the audit history to review the sequence.
6. Open **Knowledge Park turn**. Its existing fictional intervention has six confirmed cases before and one after over equal seven-day periods, a change of −83.3%. Select 14 days to see eight before and two after. **Sector 142 verge** is still under monitoring. Close the panel and choose **Return to real data**.
7. The historical scenario lives in server memory per officer and IST day. It resets on restart, date rollover or cache eviction. Use a fresh demo officer or restart before rehearsing again. A restart also clears live simulation rooms, so finish the three-tab demo first. The two simulations share no incident data.

### How to read the dashboard

**Aggregation** means summarizing many records. A MongoDB aggregation pipeline selects cases by original reportedAt and optional species and projects only the fields needed. Node groups the results into days, IST hours, species and places. Each canonical case counts once, even if several people reported it. Report totals include all associated reports of selected cases, including pending cases. Rejected cases are omitted throughout. Confirmed includes verified cases even after warning expiry, plus resolved cases. Active is the currently unexpired verified subset of the selected cohort. Recurrence rate divides confirmed recurring cases by confirmed cases. Resolution time runs from original report to resolution in minutes. The mean averages the durations. The median is the middle duration or average of the middle pair.

Preset ranges roll back from now. A rolling day can touch two calendar dates. Custom ranges include both selected IST dates through the current time. Maximum 90 days. Hourly and daily charts count original sightings of confirmed cases. The most frequent hour is the earliest tied maximum. A concentration of reports can also reflect traffic or reporting patterns.

**Clustering** groups nearby confirmed cases. The Haversine formula estimates straight-line distance on a spherical Earth from longitude and latitude. The DBSCAN-style algorithm starts at a sighting, checks for enough neighbours including itself and expands through other dense neighbourhoods. Sparse isolated observations stay off the heatmap. A chain can extend farther than the search radius. Known road ID, name or direction conflicts block a merge. The cluster learns known road fields as it grows. Missing information can still cause mistaken groupings, especially on parallel roads. No road routing or lane matching is performed.

The Leaflet heatmap uses weighted circles at mean coordinates. Larger circles show more cases. Teal indicates up to 40% of the busiest cluster's count, orange up to 70%, red above 70%. Colours change with the selection. The ranking uses a separate **investigation priority** score. Add the following contributions and cap each separately.

| Factor | Points each | Cap | Server variable |
| --- | ---: | ---: | --- |
| Confirmed incident | 4 | 40 | HOTSPOT_FREQUENCY_POINTS |
| Incident reported in the past seven days | 5 | 20 | HOTSPOT_RECENT_POINTS |
| Confirmed recurring incident | 5 | 20 | HOTSPOT_RECURRENCE_POINTS |
| Verified and unresolved, including expired | 5 | 20 | HOTSPOT_UNRESOLVED_POINTS |

Low is 0–29, Medium 30–54, High 55–79 and Critical 80–100. These are prototype review priorities. They cannot predict collisions or establish an accident probability. Defaults are HOTSPOT_RADIUS_METERS=200, HOTSPOT_MIN_INCIDENTS=3 and HOTSPOT_WINDOW_DAYS=30. The service refuses more than 2,000 matching records per analysis or intervention query. Narrow the selection if needed. Density expansion can do quadratic work on a dense dataset.

### Investigating possible causes

OpenStreetMap is a community map. Overpass searches its mapped features. External investigation is off by default. To enable it, set OVERPASS_ENABLED=true and optionally OVERPASS_RADIUS_METERS=500 before starting Express. Only an officer's explicit lookup in real mode can query Overpass. The request contains a centre rounded to three decimals, radius and feature filters. The approximate area is disclosed to the provider. No incident records, identities or inspection notes are sent. Do not enable when sharing approximate location is inappropriate. Requests have an eight-second client timeout, a 15-second process-wide cooldown and a one-day in-memory cache of up to 100 areas. Results use at most 150 features. Respect the public endpoint's limits. Map tiles are a separate online dependency. The ranked table and fictional context work if tiles fail.

Rules link observations to inspection steps. A market prompts a waste review. It cannot prove garbage accumulation. A fence may be intact. Missing tags cannot establish absence. Repeated sightings in the same clock hour suggest a patrol time. At least two confirmed cases within the first 14 days after the latest action suggest follow-up. An unknown cause calls for a site visit. Officers must record a finding before confirming it. Only a human confirmation of damaged fencing produces the repair recommendation. Authenticated actions record officer ID, timestamp, action and notes. Team assignment is free text and sends no notification.

### Intervention comparison

The comparison counts confirmed cases of all species within the configured radius of the saved investigation point on compatible roads. Dashboard filters do not change it. For a period of N days, count [completion − N days, completion) and [completion, completion + N days). Choose 7 or 14. Percentage change is 100 × (after − before) / before. With a zero baseline the percentage is undefined. An incomplete follow-up window hides the after count and percentage. For real interventions enter the actual completion time in IST. New simulated work always starts now.

Elapsed windows only establish calendar availability. Missing coverage, traffic changes, reporting behaviour, overlapping interventions and weather can affect totals. No fleet trip exposure is recorded, so no per-100-trip rate is displayed. If measured trips become available, divide each period's incidents by its own trips and multiply by 100. Observational changes cannot prove that the intervention caused a reduction.

### API and verification

The existing authority session protects /analytics and all /api/v1/analytics routes. Use GET /overview, /hotspots, /trends, /species or /peak-hours under that API prefix. GET /dashboard supplies all five datasets together for the UI. Query with days=1, 7, 30 or 90, or from and to in YYYY-MM-DD format. Optional species filters one animal type. mode=real is the default. mode=demo selects the separate in-memory dataset after authentication.

GET /hotspots/:id loads a selected investigation. POST to the same path with X-CSRF-Token, matching mode, action and notes. Actions include lookup, open, assign, inspect, confirm, intervene, monitor and close. Lookup needs no notes. Edits require the latest reference and version. Reopen if a stale edit returns 409. The server recomputes the cluster from the same filters. A cluster ID hashes current member IDs. Persistent investigations retain original location and reference, match overlapping incident IDs first and then compatible nearby geography. Ambiguous matches require narrower filters. Cases remain stored when a cluster drops below the minimum. Select a wider date range to find the cluster again. The panel shows up to five recent comparisons. Closing locks the record.

From the root use npm.cmd --prefix server test, npm.cmd --prefix client test and npm.cmd --prefix client run build. Run the AI suite as in Module 10. In the isolated Module 9 test terminal with TEST_MONGO_URI configured, run npm.cmd --prefix server run verify:analytics from the root. It creates a random dedicated test database on that replica set with disposable fixtures. No application URI fallback. server/scripts/check-analytics-browser.js exports checkAnalytics(page) for a signed-in Playwright page on a fresh isolated server. It uses demo actions and checks empty state, maps, charts, investigation actions, both comparison states and a 375-pixel viewport.

### Module 11 implementation notes

server/src/routes/analytics.routes.js enforces officer access and CSRF on writes. analytics.controller.js resolves server-side selections. analytics.service.js handles bounded MongoDB aggregation and geography. historicalDemo.js generates relative IST dates. context.service.js isolates optional lookups and deterministic suggestions. investigation.service.js persists HotspotInvestigation changes with version checks or uses per-officer memory in demonstration mode. The existing Axios authority client, protected route and client/src/components/analytics components power Analytics.jsx.

Verification on 16 December 2026 passed 48 backend, 22 frontend and 17 AI tests plus the production build. Disposable replica sets passed verify:db, verify:authority, verify:module10 and verify:analytics. Chromium displayed three charts and four circles, recorded a simulated finding, confirmation, team assignment and new intervention, showed monitoring and historical comparisons, and passed the 375 px width check. No simulation incident or investigation documents were written. External lookup failure was tested with an injected failure. No live Overpass lookup was sent. Rehearse officer sign-in and switching datasets on the presentation laptop before adding further modules. See Module 12 for the subsequent registry implementation.

## Module 12 livestock registry and traceability

### Demonstration for judges

1. Follow the Module 9 isolated demonstration setup with the seeded test officer. From a fresh checkout install client dependencies with npm.cmd --prefix client ci. Run Express and Vite. QR identification and historical views work without starting inference.
2. Sign in at http://localhost:5173/authority and choose **Livestock Registry**. Open http://localhost:5173/livestock and click **Explore livestock simulation**. Keep the amber simulation banner visible. The registry contains eight registered animals including a transfer, two additional unidentified records and five fictional owners with non-contactable details.
3. Enter TAG-101 and click **Find tag**. Open PS-DEMO-101 and choose **Download QR**. Review the printable identification card. It contains the animal's internal ID, species, tag and code. It has no owner contact information.
4. Click **Back to registry** and **Upload QR image**. Choose the downloaded PNG. For camera scanning, display the PNG on a second screen and choose **Scan QR**. Use localhost or HTTPS, grant camera access and keep the code in view. The browser stops the camera on successful decoding, cancellation or leaving the scanner. The image upload and manual tag lookup work without camera permission.
5. Show the five confirmed sightings, the separate teal locality marker and the transfer timeline. Compare the earlier and later owners shown on the incident history. These sightings are fictional events from the Module 11 Sector 150 crossing.
6. Choose a historical incident in **Owner follow-up**, click **Preview simulated notification** and explain that no message is sent. Select a status, enter fictional notes, optionally record escaped or lost, an explanation and a future follow-up date. Save the follow-up. PS-DEMO-102 demonstrates disputed ownership and PS-DEMO-103 demonstrates reclamation.
7. Open Hotspot Analytics, choose **Explore simulation**, then select Sector 150 crossing. Inspect the identified and unidentified profile counts and repeated appearances. Select an animal ID to reopen its demonstration profile. No owner names or numbers appear in this summary.
8. Return to the real registry. The fictional animals are absent. The demonstration uses in-memory records per officer and IST day. Changes disappear after a server restart, date rollover or eviction from the 40-session cache. The QR references for the fictional animals remain reproducible. Demo registration is preloaded. Use fictional values only during testing.

### Rehearsing persistent registration and linking

Use only the isolated Module 9 demo database for these steps. The normal registry writes to the connected database.

1. In **Owners**, enter a fictional name and optionally a non-contactable test number. Complete the verification check only when appropriate, or leave the record pending and confirm it later. Only verified owners can be linked. Contact numbers are masked in directories and selectors. A linked current owner's full record is restricted to the officer profile.
2. Choose **Register animal**. Record the species and optional tag, characteristics and locality. Use a locality centre if coordinates are available. Never enter a residential address, Aadhaar number, identity document or unrelated personal information. Leave ownership blank for unidentified animals, or mark an unlinked case for review. The registry uses fictional internal identifiers with no government certification or Pashu Aadhaar validation.
3. To demonstrate a transfer, create and verify a second fictional owner. In the animal profile expand **Record transfer**, select the new owner and enter the effective time in IST and verification notes. An empty time means now. Ownership entries must progress in time. A verified initial ownership date may predate registration when supported by the officer's evidence.
4. In Authority Portal open a same-species incident. Verify it independently or select a resolved case. Expand **Livestock identification**. Search by ear tag, scan or upload a QR. Review characteristics and select the identification method. Choose **Confirm and link** or **Reject identification**, enter notes, check the decision and submit. Repeat for each animal. Choose **Correct link** to remove an error with a reason. The audit retains the earlier decision.
5. Return to the profile and refresh. Confirm one sighting per linked incident even when the original case has many reports. After a correction the inactive association drops out of the map, totals and hotspot counts. Previous contact entries remain in the audit.

### How the records work

LivestockOwner stores a minimal owner record. Livestock stores a server-generated animalId, optional normalized earTagId, opaque qrRef, characteristics, date and registration state, a reference to the current owner and dated ownership, association and follow-up entries. MongoDB unique indexes prevent duplicate tags while allowing multiple missing tags. Optimistic version checks reject conflicting changes. Refresh after a conflict.

The qrcode library renders the opaque reference into a PNG. jsQR decodes camera pixels and uploaded images locally. Only the reference is used to look up a record through an authenticated request. A QR is a lookup key that can be copied. Possession alone cannot verify an animal, owner or officer. YOLO recognizes visual animal categories. It has no reliable individual identity or ownership information. Officers must inspect an animal and explicitly decide an association. GPS proximity, movement patterns and appearance never establish an automatic link.

The latest decision for each animal and incident controls whether that case counts. Only confirmed links to verified or resolved cases count, including expired verified history. The Leaflet map uses the incident's reported point and time. A separate approximate locality centre is rounded to three decimals. Nearby compatible points within 200 metres of a group's first sighting form one approximate area. Overlapping points can hide one another, so use the chronological list too. No route, live GPS tracking or continuous movement is inferred. Base tiles need network access. Only record area centres appropriate for map display.

The dashboard counts repeat animals from two distinct cases. A separate administrative flag defaults to three confirmed cases in 30 days, configured with LIVESTOCK_REVIEW_COUNT and LIVESTOCK_REVIEW_DAYS. Profiles include seven-day and 30-day counts and the last sighting. Pending reviews include disputed ownership and unlinked records marked under review. Reclaimed counts include animals with a recorded reclamation on a still-linked case. Hotspot totals count linked profiles only. Unidentified means a tracked record without established identity. Unlinked sightings cannot reveal how many distinct animals were present.

The owner at sighting time is the latest ownership entry effective by the original report time. Earlier events with no dated owner remain unknown. Contact attempts retain their original owner reference. Officers can document an explanation, dispute, loss, escape, reclamation, referral, next date or closure. Dates do not trigger reminders. These records support human follow-up. They do not assign legal responsibility, issue fines or notices, or send SMS, email or WhatsApp messages.

### Architecture, limits and checks

The protected React route uses the existing officer session, credentialed Axios client and CSRF token. Express mounts /api/v1/livestock with the same officer role guard as the authority portal. Requests require mode=real or mode=demo and writes require the matching mode in the body. GET / lists eight animals per page. GET /lookup accepts qr or tag. GET /:id reads the profile. GET /incident/:id returns officer-only association history. POST / registers animals, POST /owners adds owners, POST /owners/:id/verify confirms verification and POST /:id/actions accepts transfer, confirm, reject, correct and follow actions. Public incident records and Socket.IO messages receive no registry or owner data.

This prototype supports up to 1,000 animals and 1,000 owners for in-memory dashboard filtering. Histories are embedded per animal. Related hotspot calculation skips windows above 2,000 confirmed incidents. All authorized officers share access. Registration and verification rely on officer judgement. The audit is application history, without tamper-proof external storage. Use fictional data for the hackathon.

Run npm.cmd --prefix server test, npm.cmd --prefix client test and npm.cmd --prefix client run build. Use the AI test command from Module 10. With the dedicated replica set and TEST_MONGO_URI from Module 9 run npm.cmd --prefix server run verify:livestock. It uses a randomly named test database on that replica set, creates a temporary officer and removes its own fixtures. No MONGO_URI fallback. server/scripts/check-livestock-browser.js exports checkLivestock(page) for a signed-in Chromium Playwright page against a fresh isolated server.

Future possibilities require separate authorization and assessment. An authorized livestock registry could validate a tag after permission and data-sharing review. An RFID reader could reduce manual entry. Muzzle biometrics would require consent, independent accuracy testing and human review of uncertain matches. GPS collars would require location privacy controls, retention limits and clear separation from historical incident points. None of these integrations is active.

### Module 12 implementation notes

The server files are models/livestock.model.js, services/livestock.service.js, services/livestockDemo.js and routes/livestock.routes.js under server/src. The analytics controller calls hotspotLivestock only for protected hotspot detail. Historical simulation shares incident IDs with historicalDemo.js. Registry actions live on the animal document, keeping public incidents and socket payloads independent of private decisions. The browser components are in client/src/components/livestock. IncidentAnimals is mounted in the officer review dialog. QR generation and scanning use qrcode and jsqr.

On 17 December 2026 the server suite passed 54 tests, client suite 23 and AI suite 17. Production build and all five isolated verification scripts passed. Chromium verified printing to PDF with the owner section hidden, downloading and reloading a QR image, decoding a synthetic camera stream and stopping its tracks, five sightings plus the separate locality marker, an owner follow-up, 375 px profile width, analytics regression, stored owner and animal creation, incident confirmation and correction. Demo actions left the isolated registry, owner, incident and investigation collections empty before persistent tests began. A physical camera and printer still need rehearsal. No deployment was started.

## Module 13 · Presentation and responsive interface

The final UI pass keeps the existing APIs, schemas, authentication, incident lifecycle and YOLO configuration. There are no new runtime dependencies. See [presentation captures](docs/screenshots-final/) and the [downloadable archive](docs/screenshots-final.zip). The earlier audit captures remain available for comparison.

### Changes and operating boundaries

- Driver Mode puts verified proximity information ahead of the preview. Camera detections remain separate from distance estimates. A failed nearby refresh labels the most recent valid result and retains the existing expiry, location and socket invalidation checks. No fresh fix means no current proximity estimate. Stop and voice controls stay within reach on smaller screens during active journeys. Expand Journey statistics & diagnostics for confidence, samples, timing and counters.
- Camera readiness waits for successful playback. Playback rejection, a video error or a disconnected track releases the stream and stops an active camera journey. Old playback callbacks cannot mark a replaced stream ready. Camera and GPS use remain opt-in. Test only while stationary.
- The shared simulation uses vehicle SVGs, a paw marker, high-contrast route, timed event icons and distinct warning levels. Vehicle B animates between positions supplied by the existing route calculation. Presentation mode hides the surrounding workspace. Escape exits. Room reports stay in memory.
- StreetLayer centralizes resizing and tile state across map, simulation, officer review, hotspot and registry views. The restricted browser run reproduced missing tiles. The network-enabled run loaded the same provider. A labelled schematic grid retains overlays during failures. Retry after restoring connectivity. No downloaded tile pack or alternate geography is used.
- The dashboard separates API and database connectivity, Socket.IO state and the most recent inference request observed by the current page session. The request indicator resets on a full reload. It cannot establish present model readiness. Check FastAPI health and run a known sample before presenting. Counts use the existing dashboard response. Expired and rejected cases remain part of history.
- Officer review highlights animal count, grouped reports, location and evidence. Mobile tables use labelled records. Analytics separates suspected factors, field confirmation and comparison periods. Livestock identity cards group tag, animal ID, QR, distinguishing features and sightings while keeping the existing privacy and dispute controls.

### Review on an isolated demonstration system

1. Follow [the isolation and startup guide](docs/DEMO_WALKTHROUGH.md). Use a fresh loopback replica set, temporary officer and fictional records only. Confirm API and model health separately.
2. Open /driver-mode at 375 px. Try a denied camera request, then allow preview while stationary. Try a local video, set simulated coordinates, start, pause, resume and restart. Expand diagnostics. Verify the stop control and that the device does not scroll sideways.
3. Open /simulation in three tabs. Create a Control Room and join A and B. Run qualifying video in A and submit. Verify in Control, enable B's presentation mode, start driving and watch each warning level. Resolve, reset and confirm that the room added no cases to /incidents.
4. On /map use Explore Demo Scenario. Block only the tile host in browser developer tools and reload. Look for the schematic label and overlays. Restore the host and retry. Keep map attribution visible.
5. Sign in off camera at /authority and review a fictional stored case. On /analytics use Explore simulation, select a crossing and inspect suspected factors, field confirmation and monitoring. On /livestock use Explore livestock simulation and open PS-DEMO-101. Check QR, ownership and sightings. Never record real owner details.

### Verification and limitations

On 17 December 2026 the production Vite build passed. The client passed 28 tests including five new camera regressions. The server passed 54 and AI passed 17 with real-model checks enabled. All five isolated MongoDB verification scripts passed. Browser runs used ephemeral loopback MongoDB replica sets and fictional accounts. No production deployment was performed.

Chromium checked document width at 320, 375, 390, 768, 1024 and 1440 px across the core workspace routes and profile. No page-level horizontal overflow was measured in those checks. Recorded playback passed pause, resume, restart and natural completion. A synthetic camera and synthetic position reproduced a playback rejection, then a retry and disconnection. A 98 m verified warning stayed visible in fullscreen and alongside an AI 503. A subsequent failed nearby refresh displayed a last-known-report notice.

The three-tab rehearsal used actual YOLO on a WebM made from the bundled cattle photo. Control verified A’s report. B corroborated, drove through all four levels and paused. Control resolved and reset. The isolated incident count remained zero before the separate persistence test. That test produced HTTP 201 for an AI submission and HTTP 200 on officer verification. Analytics ran through inspection, confirmation, assignment, intervention and comparison. Registry checks included PDF privacy, QR download and upload, synthetic scan cleanup, tag lookup and a disputed follow-up.

Limitations include synthetic input, simulated travel and historical examples, browser-specific playback, voice support and tile connectivity. Physical camera, real GPS, audible speech, cross-browser rendering and outdoor safety performance require separate checks. A viewport test does not establish device usability. The last known report can change on the server during a network failure. Check timestamps and do not rely on this prototype while driving.

Screenshots use the fictional fixtures and test services at different stages. Room codes and selected identity fields are masked. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The sample frames and overlays adapt the [Fleckvieh photo by Kim Hansen (Slaunger)](https://commons.wikimedia.org/wiki/File:Cow_(Fleckvieh_breed)_Oeschinensee_Slaunger_2009-07-07.jpg) under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). Preserve credits and share-alike terms for the adapted imagery.

The tile recovery captures use the standalone fictional map without API or Socket.IO connectivity. At 375 px, close the incident drawer to reach Retry. With the tile host restored, nine street tiles loaded and scenario markers remained visible.

## Module 14 · CCTV monitoring

Open /cctv-demo for isolated recorded YOLO inference and synchronized driver and authority views. /journey is the GPS-only receiver. Officers manage cameras at /authority/cctv. Live sources use existing incident review. Recordings use bounded in-memory rooms. No additional hosted service is required. Keep CCTV_PUBLIC_PROVISIONAL disabled for public deployments. Browser monitoring requires an active tab. See the [configuration, testing and demonstration guide](docs/CCTV_GUIDE.md).

Local Module 14 verification passed 119 tests, the production build, three-screen and combined browser rehearsals, isolated officer verification, injected HTTP 503 recovery and GPS denial/staleness checks. See docs/CCTV_GUIDE.md for measurements, screenshots and hardware limitations.

## Module 15 · Consolidated navigation

Use Experience Live Demo (/cctv-demo) for the six-stage presentation. CCTV Monitoring (/monitoring) groups image reports, recorded simulation and protected camera access. Driver Mode (/driver-mode) starts with GPS alerts. Dashcam Detection is opt-in. Authority Portal includes searchable history and seven queue views. Existing deep links remain available. See the [walkthrough, screenshots and local verification](docs/MODULE_15.md).

The officer list accepts an additional history filter under existing authorization. The room-only cctv:banner acknowledgement records a displayed warning by hazard and journey. It cannot create or verify an incident. The web service ships both changes. No schema, threshold, billing or private configuration changes. All 124 tests and the production build passed locally. Hardware and hosted validation remain outstanding.
