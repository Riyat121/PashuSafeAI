# Render Free and Atlas Free demonstration

This runbook is for a supervised, fictional demonstration. No hosted resources were created during preparation. Use only licensed test images, fictional officers, synthetic locations and sample owner records. Keep a local rehearsal and recording available.

## Architecture and cost

[render.yaml](../render.yaml) declares two free web services with automatic deployments switched off. The browser uses a single HTTPS origin for React, /api/v1 and /socket.io. Express sends multipart images over HTTPS to a separate FastAPI service. Only Express needs database access. Each process runs as one instance. Room state, transient detection references, rate counters and simulation workspaces disappear on restart. Stored incident and officer decisions remain in Atlas.

Use one Atlas **Free M0** cluster in a separate project. The dedicated demo database is named `pashusafe_demo`. Do not choose an Atlas Dedicated or Flex plan. No paid database, disk, worker, private service, cache or scheduled job is configured.

[Render Free limits](https://render.com/docs/free) include 750 shared instance hours per workspace per calendar month. Two continuously running services consume that in 375 hours. Free services may sleep after 15 minutes without inbound activity. Open both health URLs before presenting. A cold start can exceed the inference timeout. Do not run keep-alive bots. Check outbound bandwidth and build-minute usage separately. For a strict zero-cost demonstration use free workspaces without paid upgrades or billing details and suspend both services afterwards. A billing-enabled workspace can incur overage charges. Quota exhaustion can suspend services.

## Commands and configuration

| Setting | Web | AI |
| --- | --- | --- |
| Service name | pashusafe-web | pashusafe-ai |
| Runtime | Node 24 | Python 3.12.12 |
| Root directory | Repository root, leave blank | ai-service |
| Build | `npm ci --prefix client --include=dev && npm run build --prefix client && npm ci --prefix server --omit=dev` | `bash render-build.sh` |
| Start | `npm start --prefix server` | `python -m uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 1 --no-access-log` |
| Health check | /api/v1/health | /ready |
| Plan | Free | Free |

Render supplies [PORT and service metadata](https://render.com/docs/environment-variables). Leave PORT unset. Express binds 0.0.0.0 in production. It serves client/dist and the React entry page on direct navigation. Unknown API, Socket.IO and missing asset routes stay outside the SPA fallback.

The [AI build](../ai-service/render-build.sh) installs torch 2.14.0+cpu and torchvision 0.29.0+cpu from the PyTorch CPU index before resolving the [headless runtime requirements](../ai-service/requirements-render.txt). It checks dependency consistency and rejects CUDA builds. [download_weights.py](../ai-service/download_weights.py) downloads the official YOLO26n checkpoint, verifies its pinned SHA-256 and installs it only after verification. The runtime uses one local model. See [AI setup](../ai-service/README.md) for asset provenance and [Ultralytics licensing](https://www.ultralytics.com/license) before public distribution.

| Scope | Environment |
| --- | --- |
| Both, manual | Set AI_SERVICE_SECRET to the identical value on both services. Generate 32 random bytes with a password manager and encode as 64 hex characters. Never put this in VITE_ variables, source, URLs, logs or screenshots. |
| Web, manual | MONGO_URI must use mongodb+srv and explicitly select /pashusafe_demo before the query string. AI_SERVICE_URL must be the actual AI HTTPS origin, without a trailing slash or path. Verify domain ownership before using it. |
| Web, automatic | Render generates a separate JWT_SECRET. Rotation signs officers out. CLIENT_URL defaults to RENDER_EXTERNAL_URL. Override only for an exact canonical custom HTTPS origin. RENDER=true enables one trusted proxy hop. |
| Web, blueprint | NODE_VERSION=24, NODE_ENV=production, EVIDENCE_ENABLED=false, AI_REQUEST_TIMEOUT=30000 and DEMO_TEAMS=Demo Patrol,Demo Rescue. |
| AI, blueprint | PYTHON_VERSION=3.12.12, APP_ENV=production, DEVICE=cpu, YOLO_OFFLINE=true, YOLO_AUTOINSTALL=false, MAX_FILE_SIZE_MB=4, MAX_IMAGE_DIMENSION=2560, MAX_IMAGE_PIXELS=2100000. OMP_NUM_THREADS, MKL_NUM_THREADS and OPENBLAS_NUM_THREADS are 1. MALLOC_ARENA_MAX=2. Model, image size and confidence thresholds retain their existing defaults. |
| Local only | TEST_MONGO_URI is reserved for disposable tests. DEMO_MONGO_URI and AUTHORITY_* are for the fictional officer seeder only. Never install test or seeding secrets on Render. |

## Deployment sequence after authorization

1. Review the changes and publish the chosen revision only after approval. Keep .env files, secrets, weights, sample downloads and generated build outputs out of Git.
2. Create an [Atlas Free cluster](https://www.mongodb.com/docs/atlas/tutorial/deploy-free-tier-cluster/) in a nearby region. Create a database user with readWrite on **only** pashusafe_demo. Use a unique password. Select the Atlas driver URI, URL-encode special characters in credentials, keep TLS enabled and include the named database. The app needs transactions and index creation including 2dsphere.
3. In Render select New → Blueprint, connect the repository and select render.yaml. Check both plans before applying. [Blueprint variables](https://render.com/docs/blueprint-spec) marked sync false are supplied manually. Set the same AI secret twice. If the AI hostname is unknown, temporarily set AI_SERVICE_URL to `https://pending.invalid`. It cannot serve detections. Never guess the URL. First creation triggers a build even when subsequent auto-deploys are off.
4. In the web service Connect → Outbound panel copy **all** [regional outbound CIDRs](https://render.com/docs/outbound-ip-addresses) into the [Atlas IP access list](https://www.mongodb.com/docs/atlas/security/ip-access-list/). The ranges are shared, so strong database credentials remain essential. Never use 0.0.0.0/0. The first Express start may fail until access is configured. AI needs no database access.
5. Verify the AI domain in its own dashboard. Require GET /ready to return HTTP 200 and GET /health to report modelLoaded true. Install the exact AI_SERVICE_URL on the web service and manually redeploy it. Confirm GET /api/v1/health reports databaseStatus connected. Use the web origin directly, outside any iframe.
6. Use an existing authorized fictional officer for this Atlas database. The local seed:authority script is restricted to pashusafe_test_demo and cannot provision pashusafe_demo. If a hosted officer is missing, arrange separate provisioning before rehearsing protected workflows. Never run local test scripts against Atlas.
7. Development still uses localhost:5173 and the localhost API by default. If a local AI secret is configured, set it on both servers. Production React uses its own origin. A standalone static preview requires a proxy. Rehearse the built client through Express.

## Verification and recovery

- Hard-refresh /driver-mode, /simulation and /authority/login. Check that a missing /api/v1 path returns JSON 404. Confirm the Secure, HttpOnly, SameSite Strict cookie and successful session restoration. Check room events across two tabs. Rehearse [all three workflows](DEMO_WALKTHROUGH.md) using fictional records.
- Expect 401 from an anonymous POST to the AI /api/v1/detect route. Use the web app with an authorized JPEG resized to 1280 × 720. The original cattle sample exceeds the hosted limits. Review the pending report, verify it and resolve it. Confirm simulated hazards never appear in the stored list.
- For a service authentication error check both secrets and service origins. For 413 reduce file bytes and dimensions. For 429 slow down. For 503 or 504 check model readiness before retrying. Never disable authentication as a fallback. Manual simulation, analytics and registry workflows remain available without inference.
- Measure container memory during cold start, ten images, annotation and a video journey. Check CPU, restarts and response time. If memory or latency is unacceptable, suspend the hosted demo and use the local rehearsal. Do not silently upgrade. Roll back both services together to compatible revisions and recreate simulation rooms. Rotate credentials and revoke temporary network access after the event.

## Boundaries

Production API requests with a foreign Origin are rejected. Socket.IO checks supplied origins. Non-browser clients can omit Origin. Cookie authentication, role checks and CSRF verification still apply to protected operations. The [one-hop proxy setting](https://expressjs.com/en/guide/behind-proxies.html) assumes Render ingress cannot be bypassed. Confirm the observed client IP before relying on rate limits. Never set trust proxy to true.

Per IP, the web process allows 240 incident requests per minute, with sublimits of 15 submissions and 60 inference uploads. Up to two Express uploads can be in flight. The AI worker admits one request through parsing, decoding, inference and annotation. Busy requests get 503. The AI boundary checks a private header before parsing and requires a declared length. These controls do not prevent distributed misuse. Venue attendees may share a single IP.

Public production incident responses omit address, road names, free text, precise distance and administrative details. Coordinates are rounded to three decimal places and omitted for rejected cases. Approximate warning distances can differ from officer data. Exact submitted positions may persist in Atlas and proximity queries can still reveal geographic information. This is not anonymization. Uploaded images leave the browser. Temporary multipart files can exist during processing even when evidence retention is disabled. Keep sensitive inputs, request bodies, location queries and credentials out of logs. The app cannot prove that arbitrary public inputs are fictional. Supervise the demo and avoid physical GPS or camera input on a public instance.

## Local verification

The clean temporary Node installation and production Vite build succeeded. The final suites passed 28 frontend, 56 backend and 20 AI tests. All five server verification scripts passed on a fresh local MongoDB 8 replica set. The blueprint was parsed locally and both plans were free. The checkpoint downloader succeeded in a separate temporary directory. No Render or Atlas resources were created.

A Windows production-mode rehearsal using the existing CPU environment passed SPA deep links, reserved routes, origin rejection, secure session cookie, login and reload, CSRF rejection, officer verification, two-tab Socket.IO communication and simulation isolation. Anonymous direct inference was rejected. Express performed real YOLO detection, annotated JPEG and sampled frame requests. A 4 MiB plus one byte file was rejected. Both rate limits returned 429 when exceeded.

With the development CPU packages the AI process measured 247.2 MiB resident at readiness, 311.9 MiB after inference, 321.8 MiB peak working set and 361.6 MiB private memory. The corresponding Express process peaked at 129.9 MiB working set. The two services have separate budgets. Windows working set is different from Linux container memory accounting. Local Docker Desktop's Linux engine was unavailable. A 512 MB Render instance remains unverified.

### Dependency review

npm audit returned zero client findings and zero server runtime findings with --omit=dev. Two moderate development entries remained for nodemon and minimatch. The earlier local filelock 4.2.4 and setuptools 78.1.0 installations had advisories. Render requirements set minimums of 4.3.0 and 84.1.0 respectively. The initial torch 2.10.0 candidate had advisories and was replaced. Public package metadata showed no active entries for the selected torch 2.14.0, torchvision 0.29.0 and headless Ultralytics 8.4.244 versions at review time. Linux CPython 3.12 CPU wheels were listed for both torch packages. This is a package metadata review, not an exhaustive audit of CPU wheel contents or of all resolved Linux dependencies. Recheck the installed set before public access.


### Headless CPU memory check

A separate temporary Windows Python environment installed the CPU wheels and requirements-render.txt. pip check passed. Torch reported no CUDA support. The worker used torch 2.14.0+cpu, torchvision 0.29.0+cpu, headless Ultralytics 8.4.244 and OpenCV 5.1.0. With one Uvicorn worker and the blueprint thread and image limits, local readiness took 6.7 seconds from server start. Ten sequential 1920 × 1080 JPEG requests each returned 200 and detected the cow. Annotation returned a JPEG. Three simultaneous requests returned one 200 and two 503 busy responses.

| In-process Windows benchmark | MiB |
| --- | ---: |
| Resident at readiness | 288.7 |
| Resident after requests | 354.7 |
| Peak working set | 366.5 |
| Final private memory | 401.2 |

These measurements include the test client in the same Python process. They exclude Render startup, network and Linux container overhead. The test used one repeated resized image. Long-running memory growth and worst-case input remain unmeasured. Treat the 512 MB tier as a candidate requiring a hosted trial. Preserve the local fallback.

## Startup troubleshooting

Find the last line beginning with `[startup] failed`. Share only its stage and category. Logs intentionally omit settings, ports, hosts, driver messages and stacks. The web service does not probe the AI endpoint during startup. A wrong but valid AI hostname or a mismatched shared key can break inference after the server is ready.

| Category or stage | Action |
| --- | --- |
| missing_* | Supply the named key on the web service. CLIENT_URL can instead come from Render's automatic RENDER_EXTERNAL_URL. Blueprint prompts for sync-false inputs at creation. Check existing services separately. |
| invalid_CLIENT_URL or invalid_AI_SERVICE_URL | Use the respective exact HTTPS origin, optionally with one trailing slash. No paths, query, fragment, user information or surrounding whitespace. Omit CLIENT_URL on the default Render domain. |
| invalid_JWT_SECRET, invalid_AI_SERVICE_SECRET or shared_service_secrets | Use two independent random secrets. JWT needs at least 32 bytes. AI needs at least 32 visible non-space ASCII characters. Copy only the AI key to FastAPI. Rotating the JWT key ends sessions. |
| missing_demo_database or unexpected_demo_database | Explicitly select /pashusafe_demo between the Atlas host and any query string. A root slash or database in an option alone is insufficient. Preserve the driver options. Do not point this service at operational data. |
| atlas_srv_required or invalid_MONGO_URI | Use the Atlas SRV driver URI with correctly encoded credentials. Check scheme, separators, database path, options and percent escapes. |
| mongodb_authentication_failed or mongodb_permission_denied | Check the Atlas database user, current password, authentication database and readWrite scope on the isolated demo database. Atlas console credentials are separate. |
| mongodb_connection_timeout, mongodb_connection_refused, mongodb_server_selection_failed or mongodb_connection_failed | Check cluster state, network access list, Render outbound CIDRs, routing and availability. Selection failures alone cannot prove an IP restriction. |
| mongodb_dns_failed or mongodb_tls_failed | Verify the Atlas hostname, DNS resolution and certificate chain. Keep TLS verification enabled. |
| invalid_NODE_ENV, invalid_PORT or evidence_enabled | Restore the Blueprint production configuration. Leave PORT to Render and evidence disabled. |
| dependency_load_failed or initialization_failed | Use the stage to check server runtime dependencies, app imports, evidence scheduling in development, HTTP creation or Socket.IO setup. Check build results and Node version. |
| port_in_use, port_permission_denied or http_bind_failed | Check listener collisions, privileges and platform port injection. |
| No startup line or exit after ready | Check build and start commands, Node bootstrap, platform termination, memory, health checks and runtime errors. Failures before Node loads the entry point and hard process kills cannot be classified by the application. |

## Module 14 · CCTV monitoring

Open /cctv-demo for isolated recorded YOLO inference and synchronized driver and authority views. /journey is the GPS-only receiver. Officers manage cameras at /authority/cctv. Live sources use existing incident review. Recordings use bounded in-memory rooms. No additional hosted service is required. Keep CCTV_PUBLIC_PROVISIONAL disabled for public deployments. Browser monitoring requires an active tab. See the [configuration, testing and demonstration guide](CCTV_GUIDE.md).
