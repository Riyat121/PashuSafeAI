# PashuSafe AI | Final product audit

17 December 2026 · IIT Madras Road Safety Hackathon 2027 · Feature freeze

**Proceed with a supervised local demonstration using fictional data. Hold public rollout and road use.** All three stories worked in Chromium. The most convincing result was a second, independent path through stored incidents. A real YOLO upload merged with a manual case, an officer reviewed the crop and verified the case, a nearby browser with synthetic coordinates received a warning, and resolution cleared it. That establishes software integration. The elapsed time to prevent a collision, accuracy on highways and ability to run a response service remain unknown.

[Module ledger and 29 screenshots](FEATURE_INVENTORY.md) · [Rehearsal script](DEMO_WALKTHROUGH.md) · [Resource measurements and deployment gates](DEPLOYMENT_PLAN.md)

## Scope and confidence

Reviewed README.md, PROJECT_CONTEXT.md, AI documentation, the client, server and AI application trees (103, 39 and 11 source files respectively), scripts, tests, manifests and configuration logic. Followed data from the routes to persistence, transient caches, rooms and rendering. Used isolated startup values and temporary storage. No private environment files, real owner records or production databases were needed. Changes are confined to the requested audit documents and captures. No deployment.

The checks combine source review, focused interaction, synthetic device input and fresh automated runs. They do not constitute penetration testing, an accessibility certification, a model benchmark or a road trial. No major named route was a placeholder. No dead primary button was confirmed in the journeys tested. See the inventory for gated controls, hardcoded defaults, fixture boundaries and dependency rationale.

## Engineering verification

| Fresh check | Result | What it establishes |
| --- | --- | --- |
| npm.cmd --prefix server test | 54 passed | API rules, reporting, lifecycle, access, simulation and domain logic. Some HTTP and persistence behaviour uses doubles. |
| npm.cmd --prefix client test | 23 passed | State and detection helpers, alert and display logic. Browser checks below supplement this. |
| AI pytest with RUN_REAL_MODEL_TESTS=1, YOLO_OFFLINE=true, -B and -p no:cacheprovider | 17 passed | Includes actual local weights, cattle, horses, blank image and annotation. |
| npm.cmd --prefix client run build -- --outDir pointing to a fresh temporary directory | Passed in 2.10 s | 1,590,883 bytes emitted, 503,357 bytes summed gzip. Entire output, not initial network transfer. No separate Express or FastAPI compile target. |
| verify:db | Passed | MongoDB connection, transactions, persistence, GeoJSON order, 2dsphere, nearby visibility through pending, verification, resolution and expiry, counts and history. |
| verify:authority | Passed | Authenticated decisions, CSRF, actor history, public projection, socket events and logout. |
| verify:module10 | Passed | Concurrent reports, replay, road/time matching, recurrence and expired evidence cleanup. |
| verify:analytics | Passed | Officer access, cluster continuity, investigation history and equal comparison windows. |
| verify:livestock | Passed | Roles, CSRF, owner and tag storage, QR lookup, transfer, historical association and correction. |

**94 automated tests passed, zero skipped.** The five server verification commands are additional checks, run as npm.cmd --prefix server run followed by the command name. Used a fresh temporary MongoDB 8 single-node loopback replica set on a separate port, dedicated TEST_MONGO_URI and temporary accounts. No fallback to an app database. This topology exercises transactions without testing failover.

### Rehearsal results

- **Immediate warning** passed with three tabs, actual inference on a generated clip from a cattle photograph, real room messages, simulated movement, corroboration, verification, three speech requests around 999, 499 and 199 metres, passing, resolution, recurrence, reset and rejection. Rejoin worked. Room actions added zero stored incidents. Speech calls were intercepted. Sound on the venue laptop remains unchecked.
- **Hotspot** passed with four fictional sites and three rendered charts. Investigation, human confirmation, assignment, repair and transition to monitoring worked. An older fixture showed completed comparison windows. No analytics simulation writes reached MongoDB.
- **Traceability** passed with fictional profile, QR download and re-upload, synthetic camera scan and stream shutdown, transfer history, mapped sightings, owner-hidden PDF and disputed follow-up. No simulation writes to the registry. Printed tags and physical camera focus remain untested.
- **Independent checks** included stored assignment, forced expiry, reconfirmation, resolution and rejection. In Driver Mode an 8.5 s generated WebM produced seven analysis requests across pause, resume, restart and natural completion, with zero incident writes. An injected 90-second-old fix was rejected. A nearby warning cleared after 18.5 seconds without fresh fixes. Synthetic camera plus forced AI 503 displayed an unavailable state. These runs cannot establish hardware or cellular reliability.

## Product review

| Priority and area | Observation and practical consequence |
| --- | --- |
| P1 · Driver layout | [375 px capture](screenshots/driver-mobile.png) had a 443 px document. CameraFeed.jsx and VideoSimulation.jsx combine a 16:9 box and 240 px minimum height, implying about 427 px width before padding. At 1280 px the [failure screen](screenshots/driver-offline.png) was 1665 px tall. Keep the preview, nearest warning and stop action visible together. Use desktop for judging. |
| P1 · Camera and errors | useCamera.js sets readiness on stream acquisition and lacks track-ended handling. CameraFeed.jsx renders playback errors in the no-stream branch, so failed play with a stream can look ready. DriverAlert.jsx can give an error precedence over an alert. Test revoked permission, failed playback and simultaneous AI loss and verified hazard before field use. |
| P1 · Health and freshness | Dashboard backend state covers API/DB. Live connection covers sockets. Neither establishes model readiness. Dashboard refresh is roughly 60 s. Incidents.jsx lacks socket refresh and a dedicated expired filter. Verified can include historical expired cases while the active card excludes them. Refresh the list and show the map during transitions. |
| P1 · Workflow | An officer login lands on /authority even from protected analytics or registry links. Logout is there too. The static Operations team label conveys no role. A session expiring mid-task can leave a failed request requiring re-entry. Sign in immediately before presenting. Explicitly announce mode changes between the independent simulations. |
| P1 · Map and empty states | Restricted networking left grey backgrounds behind overlays. Online reruns loaded nine street tiles on the map and six on analytics. A missing basemap can resemble missing data. Use list results as fallback. A blank live dataset is expected in a clean database. The separate scenario switch supplies examples. |
| P2 · Navigation and density | Desktop overview was 1290 px high at 1440 px width. On mobile, authority was 3705 px tall, animal profile 3654 px and analytics 2399 px. Narrow incident tables require horizontal scrolling and mobile headings truncate. Move primary decisions before historical detail in a later pass. No registry document overflow at 375 px. |
| P2 · Accessibility and consistency | Small muted 10–11 px labels, grey rejected/expired states and different colours for verified cases across cards and map complicate scanning. Keep text equivalents and test contrast, focus order, keyboard navigation, speech-disabled operation and zoom separately. No measured WCAG verdict. |
| P2 · Meaning of numbers | Rejected records count toward total but lack a headline subtotal. DriverMode.jsx counts camera voice warnings while nearby speech bypasses that counter. formatDate.js follows device time while analysis and registry use IST. Explain the denominator, time zone and alert type. |

## Practical limits and claims

- **P1 · Detection.** A cow in a meadow can trigger a report. Four supported categories, confidence and two stable frames do not establish lane occupancy, distance or collision risk. Still images default to 0.50, Driver Mode to 0.65 with two frames and Vehicle A uses a fixed 0.65. The server validates species against cached predictions but cannot attest camera provenance or the whole client frame sequence. Collect permissioned, labelled clips with negatives, night, glare, rain, occlusion, small targets and roadside animals. Measure misses and false alerts per journey before making accuracy claims.
- **P1 · Delay.** At default 1.5 s sampling, a newly visible animal can wait roughly 1.5–3 s for two sample opportunities even before extra processing or missed frames. At a hypothetical 90 km/h that represents 37.5–75 m of travel. This is arithmetic, not a stopping-distance calculation. Warm median HTTP was 286.5 ms on one local input. Network, queueing and human verification add variable time. Local warnings and verified shared warnings are different paths. There is no measured verifier response target. Verification can make an old sighting active for a fresh ten minutes.
- **P1 · Position and attention.** A fix can be recent and inaccurate. Accuracy is displayed without a hard quality gate. driverMode.service.js checks age when a timestamp is supplied, but the timestamp can be omitted. Straight-line proximity and bearing changes can include parallel roads or the opposite carriageway. Nearest-first selection, zone memory, species suppression and a shared speech guard reduce fatigue and may suppress distinct simultaneous hazards. The UI requires foreground attention. Do not have a driver operate it in motion.
- **P1 · Connectivity and duplicates.** Shared alerts depend on server connectivity and refreshed REST data. No guaranteed background delivery. GPS jitter and missing road metadata can split reports or merge separate animals within the 100 m / five-minute window. Retry IDs help, but unkeyed short-window suppression and a species-wide transaction gate have limits. Same-species writes can contend across distant sites. Recurrence within 150 m / seven days is a review signal.
- **P3 · Evidence.** A 200 m cluster of three cases over the default 30 days reflects reporting coverage. The 2,000-case input limit and roughly quadratic neighbour comparisons constrain scale. Missing traffic exposure, seasonal controls, verified crash outcomes and a comparison corridor prevent causal interpretation. An officer's recorded cause is a field judgment. QR codes can be copied or lost. Owner records depend on registration, updates and officer checks. No automatic identity or liability decision.

**Avoid promising** prevented crashes, validated safe distances, zero false alarms, offline operation, vehicle-to-vehicle radio, automatic dispatch, guaranteed delivery, proven percentage reductions, automatic owner identification, national registry integration or fleet-scale performance. Describe a working prototype that connects detection, review and follow-up.

## Security and privacy

| Priority | Existing control | Residual risk or required action |
| --- | --- | --- |
| P0 for submission | Isolated synthetic runs and masked captures | Keep all recordings fictional. Hide session codes, credentials, owner details, raw QR payloads and private paths. Never publish an unrestricted live instance as the submission shortcut. |
| P1 before wider access | bcrypt cost 12, signed HS256 HttpOnly SameSite Strict cookie, production Secure, 32-byte key check, default 60-minute lifetime, active officer and role checks, session version revocation, CSRF on protected writes, exact frontend origin | Missing Origin can be accepted. CORS cannot authenticate a caller. Ten failed logins per 15 minutes is a process-local guard. Officers can see full owner details across jurisdictions despite masked summaries. Restrict scope and audit reads before real records. |
| P1 before wider access | Generic clients cannot supply trusted AI confidence or administrative decisions. Public incident responses exclude owner links and private review fields. | incident.service.js and Incidents.jsx still expose precise coordinates, times, descriptions, addresses and rejected cases. Public manual source labels are self-reported. Uploads and public writes lack general rate and concurrency limits. Minimise public fields and bound inference resources before hosting. |
| P1 · Images and logs | Optional consented, hash-allowlisted, metadata-stripped JPEG crops. Officer access, default 24 h read expiry and cleanup at startup and approximately every five minutes. | No automatic face or plate blur. Crop failure can leave a report without evidence. Frames leave the device and multipart processing can use disk. Validation error details in ai-service/app/main.py may contain input. Avoid sensitive query logging, review deletion failures and keep FastAPI private. |
| P1 · Socket privacy | config/socket.js limits messages to 8 KiB and checks supplied origins. Public operation updates carry identifiers and status. Room tokens and codes isolate temporary activity from database workflows. | Event timing and IDs remain observable. A shared code confers demo participation. Session storage and in-process rooms are temporary. Room control has no authority over stored incidents. Never use room membership as officer authentication. |

**Dependency evidence, P1.** npm audit returned zero client findings and two moderate server entries on the development path through nodemon 3.1.14 and minimatch 10.2.6. pip check passed. A separate pip-audit scan of installed versions with --no-deps --disable-pip returned 35 rows across filelock 4.2.4 and setuptools 78.1.0, including repeated advisory IDs. Suggested versions included 4.3.0 and up to 84.1.0 respectively. Exact CPU builds torch 2.15.0+cpu and torchvision 0.29.2+cpu were skipped because the index lacked those variants. These are scanner results, not 35 demonstrated exploits. Assess reachability, confirm CPU vendor advisories and retest a clean locked build separately. No packages changed in the application.

## Judge estimate

**59/100** from available project evidence. This is an internal estimate, not an actual jury score. The rubric weights were supplied by the team.

| Criterion | Award | Evidence and reason for deductions |
| --- | ---: | --- |
| Road safety impact | 14/25 | Credible local and shared warnings plus follow-up. Lose 11 for unmeasured detection distance, hazard relevance, response time and safety outcomes. |
| Working proof of concept | 18/20 | Real inference, stored lifecycle and all rehearsals worked. Lose 2 for synthetic movement and unverified physical capture and sound. |
| Innovation | 7/10 | Useful connection between sightings, prevention work and registry history. Lose 3 for limited comparative evidence and reliance on conventional detection and tags. |
| Technical soundness | 8/10 | Transactions, replay protection and regression coverage. Lose 2 for failure handling, exposure controls and process-local state. |
| Problem understanding and evidence | 4/10 | Distinct driver, officer and owner workflows. Lose 6 for missing corroborated local incident rates, stakeholder validation and representative field dataset. |
| Feasibility and pilot readiness | 5/10 | Runnable CPU system and human workflow. Lose 5 for untested shift coverage, device ergonomics, consent operations and field reliability. |
| Demo video | 0/10 | No submitted demo film available for review. Automated clips and screenshots earn no video marks. |
| Scalability and cost | 3/5 | Measured single-host resource use and plausible starting topology. Lose 2 for absent concurrency tests, failover and unit costs. |

## Two-day plan under the freeze

| When | Priority and owner | Completion check |
| --- | --- | --- |
| Day 1, first 2 h | P0 · Engineer | Cold-start the presentation machine using the isolated replica set. Verify local weights, licensed samples, model warm-up, fictional login and all three tabs. Ignored assets must travel separately. |
| Day 1, next 2 h | P0 · Presenter | Rehearse with an authorized clip and stationary hardware. Check audible speech, screen scale, network and map fallback. Use desktop and explicitly label synthetic inputs. |
| Day 1, next 3 h | P0 · Video lead | Record all three stories, include the real stored verification path, credit assets and remove private details. Export a playable submission video within organizer limits and an offline backup. |
| Day 2, first 2 h | P1 · Evidence lead | Add independently sourced problem evidence to slides, quote measured limits, document pilot metrics and identify a verifier. Leave unsupported findings out. |
| Day 2, next 2 h | P1 · Engineer and presenter | Rehearse from a clean restart, disconnect AI, test fallback screenshots and play the exported film on a second device. Keep public access disabled. |
| Day 2, final buffer | P0 · Team lead | Check rules, duration, audio, captions, credits, links, privacy and final files. Reserve time to re-export. Verify submission receipt when the team submits. |

P0 means must fix before submission. P1 means important improvement. P2 is optional polish. P3 is future work. Public exposure gates apply before any hosted trial. Defer code fixes until the freeze is lifted, then tackle Driver Mode overflow and failure states first. Leave UI consistency for P2 and field research, shared infrastructure and longitudinal validation for P3.
