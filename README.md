# PashuSafe AI

PashuSafe AI is a road-safety project built as a MERN application with a
separate FastAPI service for animal detection. The current project includes
the incident APIs, real YOLO detection, dashboard, Driver Mode, interactive
hazard map, Socket.IO vehicle simulation and the [Authority Portal](#module-9--authority-portal). For the hackathon walkthrough
see [Module 8](#module-8--live-simulation-and-nearby-warnings). Use only for stationary testing.

See [Module 10](#module-10---grouping-sightings-recurrence-and-temporary-evidence) for the current reporting rules, optional evidence and judge walkthrough.

Open [Module 11](#module-11-practical-guide) for hotspot analysis and the preventive intervention rehearsal.

See [Module 12](#module-12-livestock-registry-and-traceability) for QR scanning, livestock profiles and the officer walkthrough.

## Project layout

```text
PashuSafeAI/
  client/
  server/
    src/
      config/db.js
      controllers/detection.controller.js
      controllers/driverMode.controller.js
      controllers/incident.controller.js
      controllers/health.controller.js
      middleware/error.middleware.js
      middleware/upload.middleware.js
      models/incident.model.js
      routes/health.routes.js
      routes/incident.routes.js
      services/ai.service.js
      services/detectionReference.service.js
      services/driverMode.service.js
      services/incident.service.js
      utils/ApiError.js
      utils/ApiResponse.js
      utils/asyncHandler.js
      app.js
      server.js
    .env.example
    package.json
  ai-service/
    app/
    models/
    tests/
    requirements.txt
    README.md
  docs/
  .gitignore
  README.md
```

## Requirements

- Node.js and npm
- A MongoDB Atlas cluster and its connection URI

## Configure and run

1. In `server/`, create a local environment file by copying `.env.example` to
   `.env` only if `.env` does not already exist.
2. Set `MONGO_URI` in `server/.env` to your MongoDB Atlas connection URI. Keep
   credentials private; do not commit `.env`.
3. From the `server/` directory, install dependencies if needed with
   `npm install`.
4. Start the development server with `npm run dev`, or start it with
   `npm start`.

The server listens on port `5000` by default. Change `PORT` in `server/.env` to
use a different port. `CLIENT_URL` controls the permitted browser origin for
CORS and defaults to `http://localhost:5173`.

## Test the health endpoint

With the server running and MongoDB connected, request:

```text
GET http://localhost:5000/api/v1/health
```

For example, in PowerShell:

```powershell
Invoke-RestMethod http://localhost:5000/api/v1/health
```

The JSON response includes `success`, `message`, and `data` containing the
MongoDB connection status and an ISO timestamp. An unknown URL returns a JSON
404 response.

## Request-response flow

Express receives a request and applies CORS and JSON/URL-encoded body parsing.
The health router handles `/api/v1/health`. Incident controllers accept HTTP
input, call the incident service for validation and database operations, then
return a shared `ApiResponse`. If no route matches, the 404 middleware forwards
an `ApiError`. Errors from asynchronous route handlers are forwarded to the
final error middleware, which returns a consistent JSON error without exposing
internal stack traces.

## Module 2: incident database and REST APIs

The `Incident` model stores animal type/count, GeoJSON location, report source
and optional AI confidence, moderation status, report counts, and incident
timestamps. Mongoose timestamps also record document creation and modification.
The model has a 2dsphere index for location searches and indexes for status and
reported time. Expiry is represented by `expiresAt`; there is deliberately no
TTL index, so expired reports remain available for analytics.

### Postman examples

Set a Postman environment variable `baseUrl` to `http://localhost:5000`.
Successful responses have `success`, `message`, and `data` properties. Errors
have `success: false` and a descriptive `message`.

**Create an incident**

- Method: `POST`
- URL: `{{baseUrl}}/api/v1/incidents`
- Header: `Content-Type: application/json`
- Body → raw → JSON:

```json
{
  "animalType": "cow",
  "animalCount": 2,
  "latitude": 12.9716,
  "longitude": 77.5946,
  "source": "manual",
  "address": "Near the north entrance",
  "roadName": "MG Road",
  "description": "Two cows near the road"
}
```

Coordinates are numeric; latitude and longitude are converted by the backend
to `[longitude, latitude]`. `animalType`, `latitude`, and `longitude` are
required. AI source and confidence are reserved for internal detections. Clients cannot set status, report counters, recurrence,
or administrative timestamps.

**List incidents, with pagination and filters**

- Method: `GET`
- URL: `{{baseUrl}}/api/v1/incidents?page=1&limit=10&animalType=cow&status=pending&source=manual`

All query parameters are optional. `page` defaults to 1, `limit` defaults to
10 and is capped at 100. Supported filters are `animalType`, `status`, and
`source`. The response data includes `incidents`, `totalRecords`, `currentPage`,
`totalPages`, and `limit`. Results are sorted newest first.

**Get one incident**

- Method: `GET`
- URL: `{{baseUrl}}/api/v1/incidents/507f1f77bcf86cd799439011`

Replace the example ID with an incident ID returned by the create/list request.
Malformed IDs return 400; valid IDs with no matching incident return 404.

**Find nearby active incidents**

- Method: `GET`
- URL: `{{baseUrl}}/api/v1/incidents/nearby?latitude=12.9716&longitude=77.5946&radius=2000`

`latitude` and `longitude` are required. `radius` is in metres, defaults to
2000, and cannot exceed 50000. The response includes only verified incidents
whose `expiresAt` is in the future, ordered nearest first, with
`distanceInMeters` on each result.

**Change incident status**

Use the authenticated Authority Portal. See Module 9 for the required CSRF header, officer notes and allowed transitions.

### Module 2 tests

From `server/`, run `npm test`. The built-in Node test runner exercises the
HTTP endpoints with stubbed model operations, so it does not connect to Atlas
or create/delete database records. It covers creation and input validation,
ObjectId errors, pagination and filters, status transitions, and nearby
incident filtering. It does not replace a live MongoDB integration test of
Mongoose persistence or the `$geoNear` aggregation.

## Module 4: Node.js, AI service, and MongoDB integration

The Express service accepts one in-memory JPEG/PNG upload, checks required
coordinates, then forwards the original buffer as multipart field `file` to
FastAPI. FastAPI validates the actual image bytes and runs YOLO. Express checks
the returned JSON before grouping detections by animal type. When detections
exist, the incident service saves one `source: "ai"` report per species in
one MongoDB transaction. Each record uses the average confidence for its
species, the report coordinates, the server timestamp, and a link to a case.
New cases start pending. Matches preserve their current status. No detections means HTTP 200 and no database writes.
An animal detection is not proof that the animal obstructs traffic.

The annotated-image route forwards the same image to FastAPI's annotation
endpoint and passes the returned JPEG to the client without saving it.

### Integration environment settings

Add these values to the existing `server/.env` if they are not already set.
Preserve the existing `MONGO_URI` and all other local settings:

```dotenv
AI_SERVICE_URL=http://127.0.0.1:8000
AI_REQUEST_TIMEOUT=30000
```

They are also present in `server/.env.example`. The request timeout is in
milliseconds.

### Start both services on Windows

Download model weights and install the Python environment as described in
[ai-service/README.md](./ai-service/README.md). Then start each service in its
own PowerShell terminal.

**Terminal 1 — FastAPI** (from the repository root):

```powershell
Set-Location .\ai-service
.\.venv\Scripts\python.exe -m app.main
```

**Terminal 2 — Express** (from the repository root):

```powershell
Set-Location .\server
npm run dev
```

MongoDB must be reachable using the existing `server/.env` configuration.
FastAPI should report `modelLoaded: true` at
`http://127.0.0.1:8000/health`; Express health is at
`http://localhost:5000/api/v1/health`.

### Postman: detect and create incidents

- Method: `POST`
- URL: `http://localhost:5000/api/v1/incidents/detect`
- Body: **form-data**
- Add `file` as type **File** and select a JPEG/PNG.
- Add `latitude` and `longitude` as text fields. `roadName`, `address`, and
  `description` are optional text fields.

Example form fields:

```text
file        [File: road-photo.jpg]
latitude    12.9716
longitude   77.5946
roadName    MG Road
address     Near the north entrance
description Animal seen beside the road
```

Do not set `source`, `confidence`, `status`, `animalType`, or `animalCount`;
the server rejects unapproved fields and derives those values from the AI
response. A successful response uses the existing `ApiResponse` wrapper:

```json
{
  "success": true,
  "message": "AI detections processed and incidents created",
  "data": {
    "animalDetected": true,
    "animalCount": 2,
    "animalCountsByType": {
      "cow": 2
    },
    "detections": [
      {
        "animalType": "cow",
        "confidence": 0.94,
        "boundingBox": [120, 80, 340, 400]
      },
      {
        "animalType": "cow",
        "confidence": 0.89,
        "boundingBox": [400, 120, 650, 450]
      }
    ],
    "incidents": [
      {
        "_id": "generated-mongodb-id",
        "animalType": "cow",
        "animalCount": 2,
        "location": {
          "type": "Point",
          "coordinates": [77.5946, 12.9716]
        },
        "source": "ai",
        "confidence": 0.915,
        "status": "pending",
        "reportedAt": "server-generated-date"
      }
    ],
    "processingTimeMs": 145,
    "imageWidth": 1280,
    "imageHeight": 720,
    "modelName": "yolo26n"
  }
}
```

The values above illustrate response shape only. Real detections and MongoDB
fields are generated at request time. If no supported animals are found, the
route returns HTTP 200, empty `detections`/`incidents`, and
`animalDetected: false`. If incidents are saved, it returns HTTP 201. For
multiple species, one record per species is inserted atomically: a transaction
failure aborts all writes rather than leaving only some species recorded.

### Postman: retrieve annotated image

- Method: `POST`
- URL: `http://localhost:5000/api/v1/incidents/detect/annotated`
- Body: **form-data**
- Add `file` as type **File** and select a JPEG/PNG.

The response is `image/jpeg`. In Postman use **Send and Download** to save the
annotated preview. This route does not create incidents.

### Integration errors and limitations

- 400: missing file, invalid coordinates, or unsupported form fields.
- 413: upload exceeds 10 MB (or the AI service's dimension limit).
- 415: unsupported file type.
- 422: FastAPI found invalid/corrupted image content.
- 502: malformed upstream response or AI service error.
- 503: AI service is unavailable or its model is not loaded.
- 504: AI service request timed out.
- 500: unexpected persistence/server error.

The multer MIME check is only an early filter; FastAPI checks the image
contents. Both services must be running, and the AI-service URL must be
reachable from Express. All incident submissions use MongoDB transactions, which
require an Atlas replica set or compatible transaction-capable MongoDB
deployment. AI-generated incidents remain pending for human verification.
Image detection remains public. Protect the deployment against excessive uploads.

### Module 4 tests

From `server/`, run:

```powershell
npm test
```

The Node tests stub Axios and Mongoose writes, so they do not call the live
FastAPI service or modify MongoDB data. A real MongoDB integration run must use
a dedicated test database URI (not the normal application database). No
dedicated test database is configured by this project, so database transaction
behavior and the 2dsphere index are not verified by these mocked tests.

A separate manual smoke test used the real FastAPI/YOLO process for an Express
detection request and annotated-image request; incident persistence was
stubbed for safety. No MongoDB writes or real-database index checks were run.

## MongoDB startup

`server.js` loads environment variables and calls the reusable `connectDB`
function. That function validates `MONGO_URI` and awaits `mongoose.connect`.
Only after that succeeds does Express begin listening. A startup connection
failure is logged and exits the process rather than starting an API without
its required database.

## Dependencies

- `express`: HTTP server, routing, middleware, and request/response handling.
- `mongoose`: MongoDB connection and ODM foundation.
- `dotenv`: loads local environment settings from `server/.env`.
- `cors`: restricts cross-origin browser requests to `CLIENT_URL`.
- `multer`: parses and bounds multipart uploads in memory.
- `axios`: sends image requests from Express to FastAPI.
- `form-data`: creates the multipart request body forwarded to FastAPI.
- `nodemon` (development): restarts the server when source files change.

## Commands to run manually

Run these from `server/`:

```powershell
npm install
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
# Edit .env and provide MONGO_URI before starting.
npm run dev
```

Use `npm start` instead of `npm run dev` for a normal Node.js start. In a
separate terminal, test the endpoint with:

```powershell
Invoke-RestMethod http://localhost:5000/api/v1/health
```

## Module 5: React operations dashboard and AI detection

The React/Vite client lives in the existing `client/` directory. It uses
Tailwind CSS 4 through the Vite plugin, Redux Toolkit for API-backed state,
React Router for the application shell, Axios for Express requests, Recharts
for real incident status counts, and Lucide icons. It does not connect to
MongoDB or the Python service directly.

### Configure and run all services

Configure `server/.env` and `ai-service/.env` according to their example files
and existing sections above. The client example is `client/.env.example`;
copy it to `client/.env` if one does not already exist. Keep local `.env`
files private.

Open three PowerShell terminals:

```powershell
# Terminal 1: Express + MongoDB
Set-Location C:\Projects\PashuSafeAI\server
npm run dev
```

```powershell
# Terminal 2: FastAPI + YOLO
Set-Location C:\Projects\PashuSafeAI\ai-service
.\.venv\Scripts\Activate.ps1
python -m app.main
```

```powershell
# Terminal 3: React/Vite
Set-Location C:\Projects\PashuSafeAI\client
npm install
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm run dev
```

Vite prints its local URL (normally `http://localhost:5173`). The client sends
requests to `VITE_API_BASE_URL`, which defaults in the example file to
`http://localhost:5000/api/v1`. The navigation bar checks the Express health
endpoint and reports whether the API and MongoDB are connected.

### Dashboard data

The overview loads recent reports and aggregated status counts in a single summary request. It separates active from expired verified incidents.

### AI detection in the client

1. Browse or drop a JPEG/PNG image up to 10 MB.
2. Enter the image's latitude/longitude, or explicitly choose **Use current
   location** and grant the browser permission. Device location may differ from
   the photo's capture location.
3. Optionally enter road name, address, and description.
4. Choose **Detect Animals & Report**.

The browser sends multipart form data to Express:

```text
POST http://localhost:5000/api/v1/incidents/detect
Content-Type: multipart/form-data

file        (JPEG or PNG)
latitude    (required number text)
longitude   (required number text)
roadName    (optional text)
address     (optional text)
description (optional text)
```

In Postman, choose **Body → form-data**, add `file` as a **File** field, and
add the other fields as **Text**. A successful response has the existing
`ApiResponse` envelope; its `data` contains the live detections and created
MongoDB records. For example, the shape is:

```json
{
  "success": true,
  "message": "AI detections processed and incidents created",
  "data": {
    "animalDetected": true,
    "animalCount": 2,
    "animalCountsByType": { "cow": 2 },
    "detections": [
      {
        "animalType": "cow",
        "confidence": 0.94,
        "boundingBox": [120, 80, 340, 400]
      },
      {
        "animalType": "cow",
        "confidence": 0.89,
        "boundingBox": [400, 120, 650, 450]
      }
    ],
    "incidents": [
      {
        "_id": "actual-id-from-server",
        "animalType": "cow",
        "animalCount": 2,
        "source": "ai",
        "confidence": 0.915,
        "status": "pending"
      }
    ],
    "processingTimeMs": 145,
    "imageWidth": 1280,
    "imageHeight": 720,
    "modelName": "yolo26n"
  }
}
```

The numeric values above only illustrate the response format; the application
renders the values actually returned by the running services. When
`animalDetected` is false, the endpoint responds with HTTP 200 and creates no
incident. For detections, Express forwards the image to FastAPI, validates its
response, groups detections by species, calculates each species' average
confidence, and creates or updates incident records. The browser uses the
returned original image dimensions and pixel-coordinate bounding boxes to draw
an overlay; it does not run inference a second time or permanently save the
image.

The annotated-image API remains available for external clients, but this UI
uses the original detection result for its canvas overlay. AI supports only
cow, dog, horse, and sheep in the current pretrained model. AI results do not
prove that an animal obstructs traffic and remain pending for human review.

### Frontend limitations and verification

- Analytics and livestock require an authenticated authority session.
- Officer review requires the Module 9 authenticated session.
- Browser geolocation requires explicit user interaction and may require a
  secure context outside localhost.
- The client build can be checked with `npm run build` from `client/`.
- No live MongoDB writes are needed to build or run the frontend. Module 4
  image-detection requests may create incidents; the Module 6 analyze endpoint
  is detection-only, while explicit live reporting creates pending incidents.

## Module 6: Driver Mode prototype

Driver Mode is a stationary-testing prototype for live camera frames and
prerecorded road video. **Do not use it while driving or rely on it for safety
decisions.** A missed detection is not evidence that a road is safe. Drivers do not need an account. Live reporting saves observations to MongoDB.
Use a dedicated test database for any live reporting test.

### Detection-only and trusted reporting APIs

The new frame endpoint reuses in-memory Multer upload handling and forwards
each JPEG frame to FastAPI. It never writes an incident:

```text
POST http://localhost:5000/api/v1/incidents/analyze
Content-Type: multipart/form-data

file  (JPEG or PNG frame)
mode  ("live" or "simulation"; omitted mode defaults to simulation)
```

In Postman, choose **Body → form-data**, add `file` as **File**, and `mode` as
**Text**. The success response is wrapped in `ApiResponse` and includes the
actual detection counts, detections with confidence and pixel bounding boxes,
frame dimensions, processing time, model name, and a short-lived
`detectionId` when an animal is found. The ID points to server-side inference
results; no raw image is cached. Unmarked analysis defaults to simulation so
reporting requires an explicit `mode=live`.

Live reports use the server-held results rather than client-supplied animal
predictions:

```text
POST http://localhost:5000/api/v1/incidents/report-detection
Content-Type: application/json
```

```json
{
  "detectionId": "UUID-returned-by-the-analyze-endpoint",
  "latitude": 12.34,
  "longitude": 56.78,
  "roadName": "optional road name",
  "address": "optional landmark"
}
```

The coordinates above are illustrative only. For live reporting, use a
current user-consented GPS fix and test against a dedicated database. The
backend validates coordinates, reads model results from the in-memory
reference, filters by the server confidence threshold, and reuses the existing
transaction-based incident service. New records remain pending. A repeated
`detectionId` returns its prior result instead of creating duplicates.

The reference cache is bounded and expires. `server/.env.example` documents:

- `DETECTION_REFERENCE_TTL_MS` (default 120000)
- `DETECTION_REFERENCE_MAX_ENTRIES` (default 500)
- `DRIVER_REPORT_COOLDOWN_MS` (default 60000)
- `DRIVER_REPORT_CONFIDENCE_THRESHOLD` (default 0.65)

The server also suppresses recently repeated reports with the same detected
species in the same journey and rounded GPS cell during the cooldown. This in-memory protection
is prototype-only: a server restart clears references and cooldowns, and it is
not a replacement for durable idempotency or authentication.

For `mode=simulation`, `report-detection` returns a `dryRun` result and does not
call MongoDB. The client never enables real GPS in video simulation; its
selected coordinates support dry-run reporting and read-only nearby queries.

### Driver Mode behavior

- **Live camera:** select **Live Camera** to explicitly request a video-only
  `getUserMedia` stream. Camera access requires HTTPS or localhost. No
  microphone is requested, and camera tracks stop when the journey stops or
  the page is left.
- **Video simulation:** select a local browser-playable MP4/WebM. The video
  remains local; the browser samples still frames rather than uploading the
  whole video. Enter simulated coordinates before starting.
- **GPS:** live location starts only after **Enable live GPS** is selected.
  The client retains only the latest coordinates, accuracy, timestamp,
  heading, and speed. Without GPS, detection continues but automatic live
  incident reporting is skipped.
- **Sampling:** a canvas resizes a playing frame to at most 640 pixels on its
  longest edge, encodes it as JPEG, then submits it to `/analyze` at the
  configured interval. If inference is still running, that interval is
  skipped—frames are not queued. Requests are cancelled on pause/stop, and
  session IDs prevent late results from a prior journey changing the screen.
- **Overlay:** detections are drawn on a frozen copy of the exact analyzed
  frame, not over later video frames. Boxes clear after a short freshness
  window.
- **Alerts:** enable voice from a user action to use Web Speech. Detection
  requires the configured confidence and consecutive-frame stability; a
  disappearance reset and cooldown prevent continuous repeat announcements.
  A visual warning remains when speech is unavailable or disabled.

The client supports the sampling, confidence, stability, clear-frame, voice,
and report-cooldown settings in `client/.env.example`. If `client/.env` already
exists, add desired settings manually; do not overwrite local environment
values. Restart Vite after changing them.

### Module 6 testing and safe local use

Backend tests use mocked AI responses and stubbed Mongoose writes; they do not
modify user records. From `server/`:

```powershell
npm test
```

Build the client from `client/`:

```powershell
npm run build
```

No sample MP4 or WebM is included in the repository. For a simulation test,
select a local video you are permitted to use, enter clearly fictional test
coordinates, enable voice if supported, and start the journey. The dry-run
report should explicitly state that no MongoDB records were saved. Test live
camera and GPS permissions only while stationary. To test real incident
creation, point the backend at a dedicated test database first; do not use
production data.

The model may be unavailable, slow, or wrong. Driver Mode shows network,
backend/database, AI, camera, and GPS status, but camera detections do not establish
distance, obstruction or collision probability.

## Module 8 · Live Simulation and nearby warnings

**Open http://localhost:5173/simulation in three separate tabs.** Use this as a stationary prototype. The distance thresholds are demonstration settings, not stopping distances or validated road guidance.

### Start locally on Windows

Run the commands from the project root. Use the existing Node dependencies or, on a fresh checkout, run the following once.

```powershell
npm.cmd --prefix server install
npm.cmd --prefix client install
Set-Location ai-service
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

For an isolated database follow [Dedicated test replica set](PROJECT_CONTEXT.md#dedicated-test-replica-set) in PROJECT_CONTEXT.md first. Keep that local MongoDB process running on port 27165. Use an already configured test replica set instead only if you know it is dedicated to the demo. Express waits for MongoDB even though simulation events never write to it.

Terminal 1 for Express and Socket.IO, using only local test settings

```powershell
Set-Location server
$env:DOTENV_CONFIG_PATH = "$env:TEMP\unused-$([guid]::NewGuid())"
$env:MONGO_URI = 'mongodb://127.0.0.1:27165/pashusafe_test_demo?replicaSet=pashuTest'
$env:CLIENT_URL = 'http://localhost:5173'
$env:PORT = '5000'
$env:AI_SERVICE_URL = 'http://127.0.0.1:8000'
npm.cmd start
```

Terminal 2 for the AI service. Stage the local models/yolo26n.pt file first using the AI service README. The manual demo button works without the AI service.

```powershell
Set-Location ai-service
$env:YOLO_OFFLINE = 'true'
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Terminal 3 for the client

```powershell
Set-Location client
$env:VITE_API_BASE_URL = 'http://localhost:5000/api/v1'
npm.cmd run dev -- --host localhost --port 5173 --strictPort
```

Use localhost consistently for the browser. The configured CLIENT_URL must match its exact origin. Check http://localhost:5000/api/v1/health for connected, http://127.0.0.1:8000/health for modelLoaded and the navigation header for Live Connected. No separate socket port is needed.

### Three-tab presentation

1. **Control Room** — Select Live Simulation and Create Control Room. Keep this tab open. Copy the eight-character code. Keep the code private and open fresh tabs instead of duplicating an existing tab.
2. **Vehicle A** — Enter the code and select Reporting Vehicle. Pick a permitted MP4 or WebM showing a cow, dog, horse or sheep clearly for several seconds. Click Start detection. Wait for bounding boxes and two consecutive qualifying samples. Click Report AI detection, then Stop detection. The fixed simulated reporting point is 28.5285, 77.365. If inference is unavailable, use Manual demo hazard · cow and identify it to judges as manual.
3. **Vehicle B** — Enter the same code and select Approaching Vehicle. Check the pending report. There should be no confirmed warning yet. Click Enable voice alerts if desired. No microphone is required.
4. In Control Room select Verify. Check the red marker and Vehicle B's route distance. In Vehicle B select 120 km/h for a shorter demonstration and Start Drive. Keep B visible for speech. Use fullscreen presentation and Escape to exit. Try Pause and Resume. Restart starts a fresh run and Stop returns to the start.
5. Watch the colour and timeline change at roughly 1,000 m, 500 m and 200 m. Continue past A and confirm Hazard passed. Resolve in Control Room. For a second run, reset, create a manual report, verify it, then resolve during the approach. Warnings should stop immediately. A pending report can also be rejected without becoming a warning.
6. Reload B to check session restoration. A disconnected role is reserved for its returning tab. Leave explicitly to release a vehicle role. Reset simulation clears the drive, report and timeline and releases disconnected vehicle roles. If the operator loses its session or Express restarts, create a fresh room and share the new code.
7. **Two tabs** — Keep Control Room in the first tab. Report as A in the second, click Leave, then rejoin the same code as B. The report belongs to the room and remains available.

### How the communication works

- A WebSocket keeps a two-way connection open. Socket.IO manages events, reconnection and an HTTP polling transport when needed. The React app shares one connection per tab. Calling socket.emit sends a named message. Using socket.on registers a function that receives it. Component cleanup unregisters listeners.
- A room groups sockets on the server. A sends a simulation detection reference, the server checks the cached YOLO result, and only that room receives the updated simulation state. Control Room confirms it. B receives the confirmed state and measures distance locally. B sends a zone receipt for the shared timeline. No browser directly controls another browser.
- The scenario uses an illustrative polyline along the Module 7 Noida corridor. Segment lengths use the Haversine formula, which estimates surface distance from latitude and longitude. B advances by elapsed seconds times speed in metres per second. The UI interpolates between adjacent waypoints. Remaining route distance is the path length to A minus B's progress. Negative remaining distance means the hazard has been passed.
- In Driver Mode, start a journey and explicitly enable GPS, or select recorded video and enter a simulated position. Driver Mode checks **real verified database reports** near those coordinates. Its video reports are still dry runs. The dedicated /simulation page uses only its own room. These are separate demonstrations.
- The nearby REST query sends a selected position to Express, never a GPS trail to connected drivers. The browser recalculates distances as the position changes and checks expiry. It uses heading and distance changes to estimate approach. Parallel roads and opposite carriageways can be misleading, so warnings say “away”. There is no claim that a hazard is on the driver's route.
- The default monitoring radius is 2,000 m. Advisory, Near and Close begin at 1,000, 500 and 200 m. Set VITE_MONITOR_M, VITE_ADVISORY_M, VITE_NEAR_M and VITE_CLOSE_M in the client shell before startup to override them. Supply decreasing positive integer metres, at most 50,000. Invalid settings fall back to defaults.
- Only the nearest relevant active hazard is considered for speech. Entry into a closer zone consumes less urgent levels for the same incident. Camera and nearby speech share a minimum gap and matching camera detections suppress nearby duplication. Visual warnings remain available without speech.
- On reconnect the map and Driver Mode fetch fresh REST results. Simulation participants rejoin using a tab-specific token and receive a versioned room snapshot. Room data lives in one server process, with at most 64 rooms, three roles per room, one current report per room and 60 timeline entries. Empty rooms expire after 15 minutes. No simulation data is persisted.

### Verification commands

```powershell
npm.cmd --prefix server test
npm.cmd --prefix client test
npm.cmd --prefix client run build
Push-Location ai-service
$env:RUN_REAL_MODEL_TESTS = '1'
$env:YOLO_OFFLINE = 'true'
.\.venv\Scripts\python.exe -B -m pytest -p no:cacheprovider -q
Pop-Location
```

For database verification use only the dedicated TEST_MONGO_URI instructions in PROJECT_CONTEXT.md. To check room isolation, compare incident counts in the isolated demo database before and after running /simulation with no other writers. Open another control room and confirm its timeline is independent.

## Module 9 · Authority Portal

Open http://localhost:5173/authority. Only officers sign in. Drivers, public maps, image detection and /simulation still work without an account. No public registration exists. The simulation operator cannot moderate real incidents.

### Windows setup for an isolated demonstration

Run from the repository root in PowerShell. These commands do not load or edit server/.env. Use a new local MongoDB replica set on an unused port. If the port is occupied, stop and choose another unused port in every command. The example requires MongoDB Server 8.0 and Node 24. Keep this database private.

```powershell
npm.cmd --prefix server install
npm.cmd --prefix client install
$dir = New-Item -ItemType Directory -Path "$env:TEMP\pashu-officer-$([guid]::NewGuid())"
& 'C:\Program Files\MongoDB\Server\8.0\bin\mongod.exe' --dbpath $dir.FullName --port 27165 --bind_ip 127.0.0.1 --replSet pashuTest --oplogSize 50
```

Leave MongoDB running. In a second terminal, initialize this fresh replica set once. Wait for election. Run the checks against a separate test database, then seed the demo database. Use your own demo email and a unique password of at least 12 characters and at most 72 UTF-8 bytes. The prompt masks the password. The script refuses any database name other than pashusafe_test_demo and will not overwrite a duplicate email.

```powershell
Set-Location server
node --input-type=module -e "import mongoose from 'mongoose'; await mongoose.connect('mongodb://127.0.0.1:27165/admin?directConnection=true'); await mongoose.connection.db.admin().command({replSetInitiate:{_id:'pashuTest',members:[{_id:0,host:'127.0.0.1:27165'}]}}); await mongoose.disconnect()"
Start-Sleep -Seconds 5
$env:TEST_MONGO_URI = 'mongodb://127.0.0.1:27165/pashusafe_test?replicaSet=pashuTest'
npm.cmd run verify:db
npm.cmd run verify:authority
$env:DEMO_MONGO_URI = 'mongodb://127.0.0.1:27165/pashusafe_test_demo?replicaSet=pashuTest'
$env:AUTHORITY_NAME = 'Demo Officer'
$env:AUTHORITY_DEPARTMENT = 'Fictional Road Safety Unit'
$env:AUTHORITY_DESIGNATION = 'Duty Officer'
$env:AUTHORITY_JURISDICTION = 'Noida demo corridor'
$env:AUTHORITY_EMAIL = Read-Host 'Demo email'
$masked = Read-Host 'New demo password' -AsSecureString
try {
  $env:AUTHORITY_PASSWORD = [System.Net.NetworkCredential]::new('', $masked).Password
  npm.cmd run seed:authority
} finally {
  Remove-Item Env:AUTHORITY_PASSWORD -ErrorAction SilentlyContinue
  $masked.Dispose()
}
```

In that same second terminal start Express. The signing key is generated in memory. Regenerating it invalidates old sessions. Keep a stable, private random key for deployments. Only the server should receive it. Never use a VITE_ name for secrets.

```powershell
$env:DOTENV_CONFIG_PATH = "$env:TEMP\unused-$([guid]::NewGuid())"
$env:NODE_ENV = 'development'
$env:MONGO_URI = $env:DEMO_MONGO_URI
$env:JWT_SECRET = node -e "process.stdout.write(require('node:crypto').randomBytes(48).toString('hex'))"
$env:JWT_TTL_MINUTES = '60'
$env:HAZARD_TTL_MINUTES = '10'
$env:DEMO_TEAMS = 'Highway Patrol Team A,Highway Patrol Team B,Animal Rescue Team,Municipal Response Team'
$env:CLIENT_URL = 'http://localhost:5173'
$env:AI_SERVICE_URL = 'http://127.0.0.1:8000'
$env:PORT = '5000'
npm.cmd start
```

In a third terminal start the client. Use localhost for both Express and Vite. Production requires HTTPS with NODE_ENV=production, a same-site frontend and the exact configured frontend origin. For real YOLO uploads also run the Module 8 AI command in a fourth terminal. Manual reports do not need FastAPI.

```powershell
Set-Location client
$env:VITE_API_BASE_URL = 'http://localhost:5000/api/v1'
npm.cmd run dev -- --host localhost --port 5173 --strictPort
```

### Rehearsal and unauthorized requests

1. Open /authority and sign in with the seeded email and password. Open /authority in a second tab and /map in a third. A private browser window should redirect from /authority to /authority/login.
2. In a new PowerShell terminal use these commands **only against the isolated demo server**. The POST creates a public pending report. The two requests without a session must show 401. The PATCH below has no valid approval notes and cannot verify the record.

```powershell
$api = 'http://localhost:5000/api/v1'
$report = Invoke-RestMethod "$api/incidents" -Method Post -ContentType application/json -Body '{"animalType":"cow","animalCount":2,"latitude":28.5285,"longitude":77.365,"roadName":"Noida demo corridor"}'
$id = $report.data._id
try { Invoke-RestMethod "$api/incidents/$id/status" -Method Patch -ContentType application/json -Body '{"status":"verified"}' } catch { [int]$_.Exception.Response.StatusCode }
try { Invoke-RestMethod "$api/incidents/$id/history" } catch { [int]$_.Exception.Response.StatusCode }
```

3. In Pending click Review. Inspect the location, report details and evidence notice. Confirm the simulated field observation independently, choose Verify, add notes, check the confirmation box and submit. Check Active in the other tab and the red marker on the public map.
4. Assign team with notes. The assignment is stored and appears in Assigned. These teams are fictional. No one receives a dispatch. Assigned counts active incidents with teams and overlaps Active.
5. Confirm the incident appears in the following query. Resolve it with a resolution type and notes. Run the query again and confirm its ID disappeared. Inspect the private timeline under Resolved. Public detail must omit review notes, officer IDs, team and timeline.

```powershell
(Invoke-RestMethod "$api/incidents/nearby?latitude=28.5285&longitude=77.365&radius=2000").data
(Invoke-RestMethod "$api/incidents/$id").data
```

6. Create another pending record and reject it with a reason. Verify a third, let it expire, then choose Expired and Reconfirm after a fresh check. For a faster rehearsal set HAZARD_TTL_MINUTES to 1 before starting Express. Expiry leaves the stored status verified. Reconfirmation renews the timestamp and warning window without deleting prior decisions.
7. Sign out. Both officer tabs should lose access. Check Driver Mode and the three-role /simulation workflow without logging in. Stop all terminal processes with Ctrl+C, MongoDB last. Close temporary shells. Manual demo records and the account remain in that isolated local database.

### What the server enforces

- **Authentication** checks identity. bcrypt converts each password to a salted hash. Login compares the supplied password against that hash. Invalid credentials give a generic error. Ten failed attempts per IP within fifteen minutes trigger rate limiting.
- **JWT and cookies**. Express signs a time-limited JSON Web Token containing the account ID, session version and a random request confirmation value. The browser sends it in an HTTP-only cookie. React cannot read that cookie and never stores the JWT in localStorage. Login and GET /api/v1/auth/me return the officer profile and a CSRF token to memory. Logout and review changes require that token in X-CSRF-Token. Logout revokes all sessions for this officer by incrementing the stored version.
- **Authorization** decides which actions an identified person may take. A protected React route redirects visitors. Express independently verifies the signature, expiry, active account, current session version and authority role. Missing or invalid sessions return 401. Incorrect roles or CSRF checks return 403. There is no localhost bypass.
- **History** records the previous and new status, action, officer ID, time and notes in the same database operation. A stale transition returns 409. The server derives the officer ID from the authenticated account. The API accepts no browser-supplied reviewer identity.
- **Socket.IO** publishes only incident ID and status after the write succeeds. Authorized tabs refresh their protected data. The public map and Driver Mode independently request public details. Verification and reconfirmation allow eligible nearby warnings. Resolution, rejection and expiry suppress them. Assignment alone does not change expiry. Driver location and road relevance still limit warnings.

### API reference

All paths below start with /api/v1. Use JSON and credentialed requests.

| Method and path | Body or purpose |
| --- | --- |
| POST /auth/login | email and password |
| GET /auth/me | Restore officer and CSRF token |
| POST /auth/logout | Revoke sessions and clear cookie |
| GET /incidents/review | tab, page, search, animalType and source. Ten records per page plus global counts and team options |
| GET /incidents/:id/history | Protected detail with statusHistory |
| PATCH /incidents/:id/status | status verified or reconfirmed with verificationNotes, rejected with rejectionReason, or resolved with resolutionType and resolutionNotes |
| PATCH /incidents/:id/assignment | assignedTeam, notes, and previousTeam for reassignment. Use null on first assignment |

Resolution types are animal_removed, animal_left_road, owner_collected, transferred_to_shelter and other. The seed script reads process variables only. The configurable jurisdiction describes the officer and does not enforce geographic access boundaries. Login rate limiting uses process memory. This prototype has no public signup, account recovery or government dispatch integration.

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

### Optional evidence

Review the entire authorized still locally first. Exclude people, licence plates and other identifiers. If unsure, leave retention disabled. There is no automatic face or plate redaction. Only exact files on the operator's allowlist can qualify. From the server directory, after reviewing the demo sample, set these in the isolated demo PowerShell session before starting Express.

```powershell
$env:EVIDENCE_ENABLED = 'true'
$env:EVIDENCE_HOURS = '24'
$env:EVIDENCE_ALLOWED_SHA256 = (Get-FileHash ..\ai-service\tests\samples\cattle.jpg -Algorithm SHA256).Hash
```

The uploader must also consent. Sharp extracts the highest-confidence animal box per reported species, skips ambiguous orientation or near-full-frame boxes, removes metadata and encodes a small JPEG. Driver Mode, simulation and video are excluded. Crop failure leaves the report available. Files use random names under the server account's private home directory in .pashusafe-evidence, separated by database. Restrict this directory to the service account and keep it outside web roots and backups. Local disks may disappear on redeploy. This prototype assumes one server and private local storage.

Only authenticated officers can fetch GET /api/v1/incidents/:id/evidence/:image. The server disallows caching and checks expiry on every read. The browser releases the preview at expiry or when closed. Startup and five-minute sweeps remove expired files and metadata and recover old orphan files. If Express is stopped, cleanup resumes on restart. A crop helps review a sighting. Verify road obstruction and ownership independently.

### Judge walkthrough

1. Follow the Module 9 isolated replica set and officer setup. Install server dependencies with npm.cmd ci on a fresh checkout. Start FastAPI, Express and Vite as in Modules 8 and 9. Use the optional evidence settings above before starting Express. Never point the rehearsal at a live reporting database.
2. Open /simulation in three tabs. Create a Control Room and join as A and B. Use A's YOLO report or Manual demo hazard. Verify, start B's drive and click **Report same point (demo)** during an approach. B reports the fixed hazard point independently of its animated position. Check for two reports on one marker and one speech request per zone. Resolve, then submit the same species from A without resetting. Look for **Recurring location** and a fresh pending case. Verify and restart the drive. Reset clears the room's memory. No simulation operation writes incidents or evidence.
3. For persistent reporting open /detection, /map and /authority. Upload the approved cattle JPEG at 28.5285, 77.365 with direction northbound and consent. Submit, inspect the officer preview and verify. Repeat the unchanged submission and check that the count stays at one. Reload the upload page, reselect the image and use 28.5286, 77.365 with the same direction. Look for two reports on one case and an unchanged warning expiry.
4. Try southbound to see a separate case. Resolve the northbound case and submit a fresh northbound sighting. Verify the recurring case once. For a quick expiry test set HAZARD_TTL_MINUTES to 1 before startup. Wait one minute, check Expired and the nearby view, then reconfirm after review.

### Verification

Run npm.cmd --prefix server test, npm.cmd --prefix client test and npm.cmd --prefix client run build from the root. In ai-service set RUN_REAL_MODEL_TESTS to 1 and YOLO_OFFLINE to true, then run .\.venv\Scripts\python.exe -B -m pytest -p no:cacheprovider -q. With the isolated Module 9 TEST_MONGO_URI, run npm.cmd --prefix server run verify:module10. This requires permission to create a random pashusafe_test_ database on that dedicated replica set. It uses temporary storage, clears its own fixtures and never falls back to MONGO_URI.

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

## First checkout · YOLO weights

Git excludes the model and optional real-inference test images. From the
repository root in PowerShell, download the pinned Ultralytics release and
verify the checkpoint before starting FastAPI. Skip the download if the
file is already present.

```powershell
$model = 'ai-service/models/yolo26n.pt'
if (-not (Test-Path -LiteralPath $model)) {
  Invoke-WebRequest -Uri 'https://github.com/ultralytics/assets/releases/download/v8.4.0/yolo26n.pt' -OutFile $model
}
if ((Get-FileHash -LiteralPath $model -Algorithm SHA256).Hash -ne '9b09cc8bf347f0fc8a5f7657480587f25db09b34bf33b0652110fb03a8ad4fef') {
  throw 'Unexpected YOLO checksum. Do not load this file.'
}
```

See the [AI setup and licensed test sample instructions](ai-service/README.md).
Use the separate client, server and ai-service `.env.example` templates.
Keep local values private. All VITE_ variables are visible in the browser.

## Module 14 · CCTV monitoring

Open /cctv-demo for isolated recorded YOLO inference and synchronized driver and authority views. /journey is the GPS-only receiver. Officers manage cameras at /authority/cctv. Live sources use existing incident review. Recordings use bounded in-memory rooms. No additional hosted service is required. Keep CCTV_PUBLIC_PROVISIONAL disabled for public deployments. Browser monitoring requires an active tab. See the [configuration, testing and demonstration guide](docs/CCTV_GUIDE.md).

## Module 15 · Consolidated navigation

Use Experience Live Demo (/cctv-demo) for the six-stage presentation. CCTV Monitoring (/monitoring) groups image reports, recorded simulation and protected camera access. Driver Mode (/driver-mode) starts with GPS alerts. Dashcam Detection is opt-in. Authority Portal includes searchable history and seven queue views. Existing deep links remain available. See the [walkthrough, screenshots and local verification](docs/MODULE_15.md).
