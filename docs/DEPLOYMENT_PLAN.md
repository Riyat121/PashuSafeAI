# Deployment plan · recommendation only

17 December 2026 · No deployment, dependency change, public tunnel or production connection was made. [Full audit](FINAL_AUDIT.md) · [Local rehearsal](DEMO_WALKTHROUGH.md)

## Decision

**Submit a tested local demonstration and a recording.** If a public URL is required, rehearse an isolated invite-only installation first. The current system has no cross-user isolation for public submissions and exposes precise incident data. Do not point a judge-facing deployment at real records. The existing laptop plus a local replica set has the lowest incremental hosting cost and removes cold-start and network variability from inference.

## Measured baseline

Windows audit machine, 12 logical CPUs, about 7.4 GiB visible RAM, Node 24.21.0, Python 3.12.6, CPU Torch and local MongoDB 8.0. Measurements are observations from short local runs. These are neither production minima nor a concurrency benchmark.

| Measurement | Result and method |
| --- | --- |
| Weights | ai-service/models/yolo26n.pt, 5,544,453 bytes, about 5.29 MiB. The installed Python runtime is much larger. |
| AI readiness | 8.0 and 8.52 seconds in two separate process starts to a positive modelLoaded health response. With filesystem caches possible. First inference still warms the model. |
| AI sample | Seven sequential direct loopback POSTs to /api/v1/detect on one bundled cattle JPEG, default CPU and 640 input. First returned in 633 ms with 375.67 ms processing. Six warm HTTP times were 275, 286, 297, 277, 287 and 293 ms. Median 286.5 ms. Warm detector processing ranged from 81.27 to 90.81 ms. |
| AI memory | Python worker about 249 MiB resident at readiness, 338 MiB after the sample run, peak working set about 400 MiB. Measured child worker, excluding the Windows launcher. |
| Node and database | Dedicated Express, Mongoose and Socket.IO process about 109 MiB RSS after four empty summary calls. Disposable mongod about 409 MiB resident in that run. A test host including Vite and browser tooling is not the API baseline. |
| Web build | 1,590,883 bytes on disk across the temporary Vite output, 503,357 bytes summed per-file gzip. Entry JS about 431 kB raw and 142 kB gzip. Chart chunk about 392 kB raw, Leaflet about 152 kB. Lazy routes avoid loading every asset immediately. Build succeeded in 2.10 s in the final run. |
| Limitations | HTTP times exclude camera sampling, upload from a device, Express validation and persistence, network delivery, speech and the human queue. No measured multi-user throughput, GPU, p95 SLA, sustained RAM or mobile battery figures. |

At one frame per 1.5 s each active stream contributes roughly 0.67 inference requests/s. Ten simultaneous streams would offer around 6.7/s before retries. The shared model lock serializes predictions. Decoding can overlap, increasing memory demand. A 40 million pixel RGB frame alone can occupy about 120 MB before copies. The 10 MiB compressed upload limit is insufficient as a memory budget. Do not infer supported fleet size from the warm median.

## Low-cost pilot candidate after approval

- Start with one always-on Linux CPU VM, initially 2–4 vCPUs and 4–8 GiB RAM, plus a small transaction-capable managed MongoDB replica set nearby. This is an unvalidated sizing experiment. Prefer the higher end if co-locating MongoDB for an isolated demonstration. A single-node replica set enables transactions but gives no redundancy. Start without GPU or Redis.
- Use one HTTPS origin. A reverse proxy serves client/dist with SPA history fallback. Route /api/ to one Express process on loopback port 5000 and /socket.io/ to that same process including polling, WebSocket upgrades and adequate idle timeouts. Forward neither path to the SPA fallback. Keep FastAPI on loopback port 8000, one worker, and database access private. Never send camera frames directly to a public AI endpoint.
- Keep Vite's API base on the HTTPS site, including /api/v1. Socket.IO derives the origin and uses its default path. Production cookies are Secure and SameSite Strict. Unrelated frontend and backend sites can lose sessions even when CORS is allowed. HTTPS also matters for camera and GPS permissions.
- Avoid sleeping hosts, ephemeral serverless handlers and automatic replica scaling for this build. Rooms, cooldowns, cached detection IDs, expiry timers, login limits and historical scenarios live in one Node process. A restart loses transient state. Horizontal deployment needs shared coordination, a socket adapter and session routing for polling. See [Socket.IO multi-node guidance](https://socket.io/docs/v4/using-multiple-nodes/).
- Budget one VM, database storage and backup, TLS/domain operations, traffic and support. Measure CPU hours, peak queue delay, frame bytes per journey and retained evidence before choosing a paid tier. There is no verified provider quotation or cost per vehicle. Stop cloud demo resources after the event if later authorized.

## Configuration inventory

Names and defaults below come from source. No private configuration was inspected. Frontend variables enter a public build. Keep secrets on the server.

| Scope | Settings and checks |
| --- | --- |
| Build | VITE_API_BASE_URL defaults to http://localhost:5000/api/v1. Set before building. VITE_MAP_POLL_MS defaults to 15000. VITE_DRIVER_SAMPLE_INTERVAL_MS defaults to 1500. VITE_DRIVER_CONFIDENCE_THRESHOLD defaults to 0.65. VITE_DRIVER_STABILITY_FRAMES and VITE_DRIVER_CLEAR_FRAMES default to 2. VITE_DRIVER_ALERT_COOLDOWN_MS and VITE_DRIVER_REPORT_COOLDOWN_MS govern separate cooldowns. |
| Zones | VITE_MONITOR_M, VITE_ADVISORY_M, VITE_NEAR_M, VITE_CLOSE_M default to 2000, 1000, 500 and 200. Prototype UI settings only. |
| Express | PORT, MONGO_URI, CLIENT_URL, NODE_ENV, JWT_SECRET, JWT_TTL_MINUTES, AI_SERVICE_URL, AI_REQUEST_TIMEOUT. Exact frontend origin including scheme and port. Use production mode and an independently generated strong signing key meeting the 32-byte check. Default session 60 minutes, upstream timeout 30 s. DEMO_TEAMS represents labels. |
| Reporting | DRIVER_REPORT_CONFIDENCE_THRESHOLD, DRIVER_REPORT_COOLDOWN_MS, DETECTION_REFERENCE_TTL_MS, DETECTION_REFERENCE_MAX_ENTRIES default to 0.65, 60000, 120000, 500. HAZARD_TTL_MINUTES defaults to 10. DUPLICATE_RADIUS_METERS and DUPLICATE_WINDOW_MINUTES default to 100 and 5. RECURRENCE_RADIUS_METERS and RECURRENCE_WINDOW_DAYS default to 150 and 7. |
| FastAPI | MODEL_PATH, DEVICE, IMAGE_SIZE, CONFIDENCE_THRESHOLD, PORT, MAX_FILE_SIZE_MB, MAX_IMAGE_DIMENSION and MAX_IMAGE_PIXELS. Defaults are local model, cpu, 640, 0.50, 8000, 10, 10000 and 40000000. Set Uvicorn's launch port explicitly. |
| Evidence | EVIDENCE_ENABLED defaults false. EVIDENCE_ALLOWED_SHA256 is a reviewed image hash allowlist. EVIDENCE_HOURS defaults to 24. Private .pashusafe-evidence under service home, grouped by DB name. Use a dedicated home per environment and do not share between databases with identical names. Exclude crops from backups, verify file permissions and five-minute cleanup. |
| Analytics and registry | HOTSPOT_RADIUS_METERS, HOTSPOT_MIN_INCIDENTS, HOTSPOT_WINDOW_DAYS and HOTSPOT_{FREQUENCY,RECENT,RECURRENCE,UNRESOLVED}_POINTS. OVERPASS_ENABLED defaults false. OVERPASS_RADIUS_METERS defaults 500. LIVESTOCK_REVIEW_DAYS and LIVESTOCK_REVIEW_COUNT default 30 and 3. |
| Test only | TEST_MONGO_URI for verification and DEMO_MONGO_URI for the demo seeder. The seed script only accepts pashusafe_test_demo. Never provide production credentials to tests. A separate controlled officer provisioning process is needed before real deployment. |

## Gates for any hosted trial

1. **P0 for public exposure.** Keep fictional data only, remove public private free text and unnecessarily precise data, constrain uploads and public writes, control access at the proxy, strip query strings and private details from logs, set request time and queue budgets, and test rate limiting. The current login limiter is process-local. Check client IP handling against [Express proxy guidance](https://expressjs.com/en/guide/behind-proxies/). Never trust arbitrary forwarded headers.
2. **P0 for reproducibility.** Bundle an authorized exact model and samples separately or give reproducible download and checksum steps. Both are ignored by Git. Verify license/attribution before redistribution using [Ultralytics licensing](https://www.ultralytics.com/license) and ai-service/README.md. Lock the tested Python CPU build. Resolve or explicitly assess the dependency findings in FINAL_AUDIT.md.
3. **P1.** Check DB permissions to create collections and indexes. Confirm replica-set transactions, 2dsphere and unique tag indexes. Back up and restore an isolated copy. Ensure no TTL index removes historical incidents.
4. **P1.** Configure service supervision and readiness tests. Require databaseStatus connected from Express and modelLoaded true from FastAPI. Send one known positive warm-up image. Verify secure login, deep links, CSRF rejection, reconnection, report replay, expiry and zero demo writes. Test a restart, an AI outage and network loss.
5. **P1.** Track response percentiles, inference backlog, process memory, socket reconnects, dropped frames, failed evidence deletion, pending age and verifier delay. Start with one operator and one device, then test increasing simultaneous journeys in a controlled setting. Set rollback thresholds before adding vehicles.
6. **P2.** Street tiles and Google Fonts are external dependencies. Retain attribution, provide a deliberately labelled fallback and respect the [OSM tile policy](https://operations.osmfoundation.org/policies/tiles/). Avoid bulk tile downloads. Separate Overpass lookup is optional. No live infrastructure lookup is needed for the demo.

**Rollback for a future trial.** Preserve versioned client/server artifacts, Python lock, model checksum and tested database backup. If health, login or sockets fail, stop accepting reports, revert the three services together and verify existing incidents before reopening. Restarting is not a recovery strategy for an in-progress room. Use the offline recording during an event.
