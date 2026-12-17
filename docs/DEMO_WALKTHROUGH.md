# PashuSafe AI | Presentation rehearsal

[Audit and test results](FINAL_AUDIT.md) · [Screenshot fallback and credits](FEATURE_INVENTORY.md) · [Configuration](DEPLOYMENT_PLAN.md)

Use a stationary desktop with a presenter. Keep the three stories separate. The shared room, stored incidents, fictional investigations and fictional registry have different state. Opening one does not populate the others.

## Before recording

1. Stage the tested dependencies, local YOLO26n weights, permitted cattle image, an authorized several-second animal clip and a blank negative image. Check that the assets exist on the presentation computer. Git ignores the weights and sample files. The audit clip was an animated still. Say so if using that method. Preserve the [sample and map credits](FEATURE_INVENTORY.md#screen-evidence).
2. Follow [Windows setup for an isolated demonstration](../README.md#windows-setup-for-an-isolated-demonstration) from the project root. Use an unused 27165 port and fresh temporary MongoDB 8 directory, loopback replica set pashuTest, pashusafe_test for checks and pashusafe_test_demo for the fictional officer. Stop if the port is already in use. Do not reuse a normal app database. In the server shell set the unused DOTENV_CONFIG_PATH from that guide **before** any scripts. Use the masked password prompt off camera.
3. Use the complete authority setup in that section, including the temporary signing key and demo database, for Express. Run npm.cmd start in that same server shell. In another terminal follow its client commands with VITE_API_BASE_URL set to http://localhost:5000/api/v1 and localhost:5173 as the exact browser origin.
4. In a fourth PowerShell terminal from the root, with the tested AI environment installed, run

```powershell
Set-Location ai-service
$env:YOLO_OFFLINE = 'true'
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

5. Require connected database status in [Express health](http://localhost:5000/api/v1/health) and modelLoaded true in [AI health](http://127.0.0.1:8000/health). Warm up with the approved photo in [Detection](http://localhost:5173/detection). Analyze without reporting for the warm-up. Test audio with a user gesture and confirm tiles load. Sign in at [Authority](http://localhost:5173/authority) off camera.
6. Close unrelated tabs and notifications. Hide officer identifiers, private URLs, room codes, QR content, owner fields and login prompts in the recording. Use only fictional data. Set the presentation machine to IST. Stage the [screenshots](screenshots/) and an exported film locally before travel. No submission film was produced in this audit.

## 1 · Immediate collision prevention scenario

**Opening line** — “The camera can flag a possible animal locally in the driver workflow. A separate review step controls which reports become shared hazards.” Inference runs on the configured AI server. Use the term proximity warning and avoid promising collision prevention.

1. Open [Live Simulation](http://localhost:5173/simulation) in three independent tabs. Create a Control Room session and join as Vehicle A and Vehicle B using its eight-character code. Keep all tabs open. Enable voice in B with a click. Use fullscreen after joining.
2. In A select the clip, start detection and wait for a qualifying animal. Show the box and confidence. Choose **Report AI detection** and stop sampling. Control should see one pending hazard. If inference is unavailable, label the fallback and use **Manual demo hazard**.
3. Verify in Control. In B select **Report same point (demo)** promptly within five minutes. Show two reports under one case. This deliberately reuses A's coordinates. It is a duplicate-handling demonstration.
4. In B start driving at the illustrative 120 km/h setting. The starting distance is about 1.54 km. Allow the vehicle to approach. Show advisory near 1 km, near at 500 m and close at 200 m. Keep B foregrounded. Let it pass to demonstrate suppression, or resolve before passing to show warning removal while still nearby. Return to Control and resolve.
5. If time allows, submit another manual cow before resetting to show recurrence. Reset only the demo room. Try rejection on a new run. No room action should populate [Incidents](http://localhost:5173/incidents).

**Proof of persistence, separate cut.** On the isolated database use [Detection](http://localhost:5173/detection) with the approved photo, latitude 28.5285 and longitude 77.365. Analyze and submit. In [Authority](http://localhost:5173/authority) review the pending case, enter the required notes, verify and assign a team. The [Map](http://localhost:5173/map) in live mode should show the active case. Resolve with notes and check that the active marker disappears and history remains. Refresh the incident list. An eligible existing case can absorb the new report. Evidence is optional and requires prior allowlisting and explicit consent. Never promise a photo on every record.

**Optional device cut.** In [Driver Mode](http://localhost:5173/driver-mode) select recorded video, supply valid coordinates and start. Pause, resume, restart and let playback end. Confirm the journey stops. This mode samples actual frames with dry-run reporting. It does not control Vehicle A.

## 2 · Hotspot investigation and intervention tracking

**Opening line** — “Repeated verified sightings tell an officer where to investigate. The officer records the field finding.”

1. While signed in, open [Analytics](http://localhost:5173/analytics), select **Explore simulation** and the last 30 days. In a fresh scenario expect 43 cases, 83 reports and four sites. Point to the map and trend charts. Explain why multiple reports are counted separately from cases.
2. Choose Sector 150 crossing, the critical 18-case cow example. Investigate the location, open the investigation, enter fictional inspection notes and record damaged fencing. Confirm the cause using the required acknowledgement, assign an inspection team and record a fence repair.
3. Show **Monitoring in progress**. A repair entered now cannot supply a full week of follow-up. Switch to the older Knowledge Park turn example. Compare six to one in equal seven-day windows and eight to two over fourteen days. State that the figures are fictional and cannot prove the repair caused a reduction.
4. If the scenario is already advanced, show the recorded timeline or another open site. Changes are held per officer and IST day in memory. Rehearse a reset before recording. Restarting Express also removes active room state.

## 3 · Livestock identification and traceability

**Opening line** — “A tag gives an authorized officer a record to check. A person confirms the animal and the historical association.”

1. Open [Livestock](http://localhost:5173/livestock) and choose **Explore livestock simulation**. Expect eight registered profiles, two unidentified and five fictional owners. Search TAG-101 and open PS-DEMO-101.
2. Download the demo tag QR and use the upload scanner to reopen the record. If testing a physical camera, grant access while stationary and stop the stream afterwards. Use tag search if permission or focus fails. Avoid filming a readable code.
3. Show five sightings, the map and transfer history. Explain that the owner at the incident date may differ from the current owner. Keep personal details off screen. Show the owner-hidden PDF preview.
4. Preview a simulated notification, save a disputed follow-up and reopen history. No message, fine or owner identification from a camera image occurred. End with the distinction between a confirmed link and an unidentified sighting.

## Recovery and closeout

| Symptom | Presenter action |
| --- | --- |
| Connected UI, no detection | Check AI health separately and retry one known image. Use the labelled manual room fallback and disclose the outage. |
| No sound | Check the active tab, voice opt-in and device output. Use the visible zone change. Browser rehearsal verified speech requests only. |
| No map streets | Show the list and [online map](screenshots/map-online.png) or [analytics capture](screenshots/analytics-online.png), labelled as earlier captures. |
| Missing room | Reload the original tab for session restoration. After a server restart create a fresh room and rejoin. |
| Login or empty protected page | Sign in again at Authority, then navigate back and explicitly select the simulation. Never switch to real owner data. |
| Repeated recording | Use a fresh scenario or show its recorded history. Keep the stored proof and simulation counts separate. |

Stop the journey, camera and screen recording. Sign out from Authority. Stop only the dedicated demo services. Review the exported recording offline for sound, attribution, readable text and privacy before submission.
