# PashuSafe AI · Feature inventory

17 December 2026 · Frozen build · [Audit](FINAL_AUDIT.md) · [Rehearsal](DEMO_WALKTHROUGH.md)

**Stored** means the implementation operates on MongoDB and was exercised with isolated fixtures. **Room** means temporary shared server state. **Fictional** means generated records or scripted behaviour. **Device** means the result depends on the browser, permissions or hardware. Simulation labels matter even where inference, sockets or charts are real.

## Module ledger

| Module | Working path and evidence | Behaviour to distinguish or improve |
| --- | --- | --- |
| 1 · Backend | Express boots after Mongoose connects. Health exposes database state. Socket.IO shares HTTP. See server/src/server.js and app.js. | Health returns HTTP 200 even if DB status is disconnected. It never checks YOLO. Startup failure blocks the UI's API. No supervisor or hosted configuration was exercised. |
| 2 · Incidents | Stored GeoJSON, paginated filters, detail, summary, 2dsphere nearby search. Public reads and submissions, officer-only decisions. | The web “New AI report” route opens photo detection. Plain manual entry is an API capability. Patrol and fleet are accepted source labels without organizational verification. |
| 3 · Detection | FastAPI loads local YOLO26n, validates JPEG/PNG and returns boxes, count, dimensions, timing and optional annotated JPEG. Real-weight tests ran. | Four labels survive filtering. No individual animal ID, depth, trajectory, road boundary, obstruction decision or calibrated risk. No road benchmark was found. |
| 4 · Service integration | Express forwards uploads, checks AI responses and aggregates by species in a Mongo transaction. Empty results make no case. | Stored still reports may merge with a case. A 201 alone cannot establish a new case. Frame analysis and annotation alone do not persist incidents. |
| 5 · Operations UI | Redux request ordering, summary totals, recent cases, Recharts, upload, bounding boxes and incident links work. | Overview refreshes once a minute. Totals include rejected cases while headline cards omit a rejected subtotal. Sidebar “Operations team” is static branding. |
| 6 · Driver Mode | Device camera or local MP4/WebM, periodic JPEG inference, opt-in speech, stable detections, late GPS, retry and cooldown. Recorded playback, pause, resume, restart and natural end exercised. | Live GPS can enable stored reporting. Recorded mode uses manual coordinates and dry-run writes, yet can read real nearby hazards. This is separate from the shared room. Browser capture and geolocation were simulated, not road-tested. |
| 7 · Map | Leaflet markers, filters, detail, fit, radius, fullscreen, expiry, socket refresh and fallback polling. Public nearby mode uses one requested GPS fix. | Noida demo uses client fixtures. Default map centre is Noida. Operations view filters only the latest 300 records. Nearby mode uses the nearest 300. Tile failure leaves overlays and list. |
| 8 · Live communication | Real Socket.IO invalidation follows successful database writes. Browsers fetch current records, calculate proximity and remember warning zones. Three-tab room rejoin, merge, warnings, resolution and reset passed. | Room A uses real YOLO or a manual cow. B follows waypoints. B's second report references A's point regardless of B's position. Control Room is a demo role, never a real officer. No persistent writes. No direct vehicle radio, push or background notification. |
| 9 · Authority | Seeded test account, login, restore, revocation, queues, verification, rejection, assignment, resolution, expiry, reconfirmation and history exercised. | Review is human. Assignment records a team label. No dispatch, external escalation or jurisdiction enforcement. No self-registration or public account recovery. |
| 10 · Duplicates and evidence | Separate reports, per-species transaction gates, replay IDs, time/distance/road matching, latest count, officer reconfirmation and confirmed recurrence. Consented allowlisted crop viewed by officer. | No biometric identity. Location metadata may be missing. Evidence is off by default and limited to approved still images. No automatic face or plate redaction. Original case fields may differ from a later report. |
| 11 · Hotspots | Protected aggregation, road-aware density clustering, weighted map, IST trends, scoring, field decisions, audit trail and fixed-location before/after queries. Real temporary database and fictional mode both exercised. | The 43-case scenario is fictional. Context in demo is scripted. External Overpass is optional and off by default. Live lookup was not tested. No causal attribution, trip denominator or crash model. |
| 12 · Livestock | Protected owner and animal storage, tag uniqueness, QR, ownership timeline, officer confirmation, correction, map, follow-ups, hotspot summary. DB integration and fictional QR workflows passed. | Demo has eight registered and two unidentified profiles plus five owners. No official ID, continuous GPS, automatic owner recognition, fine or outbound message. Historical sightings are incident points. |

## Where state lives

| Surface | Data and reset behaviour |
| --- | --- |
| Public dashboard, photo reports, incident list, authority queues | Shared MongoDB. A submission may remain after closing a tab. |
| Driver video | Local file, sampled frames sent for inference. Dry-run submissions. Nearby reads use the connected API. |
| Map → Explore Demo Scenario | Isolated client dataset. Switching modes remounts the map. |
| Live Simulation | One server process, up to 64 rooms. Empty rooms age out after about 15 minutes. Tab membership uses sessionStorage. Restart removes rooms. |
| Analytics → Explore simulation | Server-generated relative IST dates, per-officer daily investigations in memory. Eviction at 50 sessions. |
| Livestock → Explore livestock simulation | Per-officer daily in-memory actions, 40-session limit. Shares fictional incident IDs with analytics, separate from the live room and stored registry. |
| Evidence | Private local JPEG linked to a report. Read expiry and asynchronous cleanup. Typical lifetime 24 hours. |

## Control and dependency review

- AppRoutes mounts all ten named screens. ModulePlaceholder is the unknown-route fallback. No named feature route still points to it. No proven inert primary button in the rehearsed paths. Browser automation did not exhaust every filter combination or hardware control.
- Apparent no-ops have different causes. ReportingVehicle requires a qualifying frame and no active room report. Start journey needs a ready stream or video and valid coordinates. B's “Report same point” can remain visible after the five-minute server window if the hazard is still open. The server rejects that late action. See Simulation.jsx and simulationRooms.js.
- The production client imports react-is indirectly through Recharts. npm ls shows it deduplicated. No evidence supports removing it blindly. Nodemon is development-only. Python requirements mix pytest and HTTP test tooling into the runtime installation. Audit and lock before trimming. Do not spend the final two days replacing the stack.
- Operational defaults and capacity limits are in [the deployment plan](DEPLOYMENT_PLAN.md). Distinguish official counts from samples and assumptions in every presentation.

## Screen evidence

The captures use Chromium and isolated generated data. Screens were taken at different stages and viewport widths. Fixture totals need not match from one image to the next. Grey masks hide account, QR, owner or room details. Empty basemaps show the restricted network run. The online images show a second run with normal tile access.

| Screen | Desktop and detail | Narrow viewport |
| --- | --- | --- |
| Dashboard | [Summary](screenshots/dashboard.png) | [375 px](screenshots/dashboard-mobile.png) |
| Detection | [Real YOLO upload](screenshots/detection.png) | [Form](screenshots/detection-mobile.png) |
| Driver | [Real inference on generated clip](screenshots/driver.png) · [AI unavailable with synthetic camera](screenshots/driver-offline.png) | [Overflow](screenshots/driver-mobile.png) |
| Map | [Online](screenshots/map-online.png) · [Missing tiles](screenshots/map.png) · [Verified DB case](screenshots/map-database.png) | [Map](screenshots/map-mobile.png) |
| Simulation | [Vehicle A](screenshots/simulation-a.png) · [Control](screenshots/simulation-control.png) · [Vehicle B](screenshots/simulation-b.png) | [Join](screenshots/simulation-mobile.png) |
| Authentication | [Blank officer login](screenshots/login.png) | |
| Authority | [Queues](screenshots/authority.png) · [Review with crop](screenshots/review.png) | [Queue](screenshots/authority-mobile.png) |
| Incident management | [List](screenshots/incidents.png) | [Table](screenshots/incidents-mobile.png) |
| Analytics | [Online](screenshots/analytics-online.png) · [Without tiles](screenshots/analytics.png) · [Investigation](screenshots/investigation.png) · [Comparison](screenshots/intervention.png) | [Charts](screenshots/analytics-mobile.png) |
| Livestock | [Fictional registry](screenshots/livestock.png) · [Redacted profile](screenshots/animal-profile.png) | [Profile](screenshots/animal-mobile.png) |

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Cattle sample and derived crops, overlays and video frames use the [Fleckvieh photograph by Kim Hansen (Slaunger)](https://commons.wikimedia.org/wiki/File:Cow_(Fleckvieh_breed)_Oeschinensee_Slaunger_2009-07-07.jpg), [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). Preserve attribution and applicable sharing terms when reusing these visuals. See ai-service/README.md for sample provenance.
