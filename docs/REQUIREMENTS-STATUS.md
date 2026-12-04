# Wasal SRS delivery status

This report covers the source and local checks as of 1 December 2026. **Done** means the requirement has implementation and evidence at its stated level. **Partial** means implementation or verification is incomplete. **Not done** means there is no completed feature or measurement for the requirement.

TypeScript, ESLint, Jest, the GTFS parser test, the isolated PostGIS suite, Expo Android prebuild, Metro Android export, and the ARM64 Android development APK build passed. A clean local Supabase stack applied every migration and installed both cron jobs. Its integration test verified anonymous Auth, Realtime GPS and request updates, exactly one successful accept from two simultaneous calls, the pickup alert endpoint, and seat release on completion. Hosted deployment and the two-phone checklist still need verification. ADB listed zero attached phones. The hosted project settings and verified Cairo inputs were unavailable in this run.

## Milestones

| Milestone | Local evidence | Remaining sign-off |
| --- | --- | --- |
| M1 · Foundation | Android development APK, localization, local Supabase migration, Auth, cron and RLS checks | Hosted migration and onboarding on Android phones |
| M2 · Map and data | Android bundle, map and stop layers, GTFS parser test, verified GeoJSON importer | Import the real feeds or reviewed corridors and verify street alignment |
| M3 · Live vehicles | SIM SQL test, GPS batch and Realtime delivery on local Supabase | Hosted Realtime, physical GPS, and screen-off test |
| M4 · Matching | SQL direction, tolerance, freshness, ETA, and seat checks | Pilot results and latency on the rider phone |
| M5 · Trips | SQL trip and seat checks, plus request delivery and concurrent accept on local Supabase | Lock-screen alert and SRS §8 checklist |

## Functional requirements

| ID | Status | Evidence or remaining acceptance check |
| --- | --- | --- |
| FR-ON-01 | Partial | Bilingual onboarding and RTL reload. Verify first launch and both layout directions on Android. |
| FR-ON-02 | Partial | Rider and Driver routes and persisted role. Verify relaunch on a phone. |
| FR-ON-03 | Partial | Anonymous sign-in passed on local Supabase. Verify hosted Auth and session restore after phone restart. |
| FR-ON-04 | Partial | Location, background sharing, and notification explainers with denial handling. Exercise permission paths on Android. |
| FR-ON-05 | Partial | Demo role switch changes routes without signing out. Measure switching time on Android. |
| FR-MAP-01 | Partial | MapLibre with Cairo camera, public style, and attribution. Verify native map gestures and tile drawing. |
| FR-MAP-02 | Partial | Database-backed geometries and selected-line styling. Verify alignment with team route data. |
| FR-MAP-03 | Partial | Stops layer, labels, safe markers, and line lookup. Verify on the pilot data. |
| FR-MAP-04 | Partial | Local Supabase delivered a GPS row over Realtime. Verify native interpolation and two-phone timing. |
| FR-MAP-05 | Partial | GPS location dot, accuracy circle, and recenter action. Exercise Android permissions and GPS. |
| FR-MAP-06 | Partial | Vehicle emphasis, pickup/drop-off pins, server route segment, and dashed straight-line approach. Verify fit on a phone. |
| FR-MAP-07 | Partial | Fades after 30 seconds, hides at 90 seconds, and shows age on the selected marker card. Verify interruption on a phone. |
| FR-RS-01 | Partial | Local Arabic and English stop search and location origin. Normalization unit test passed. Verify named Cairo stops against the data. |
| FR-RS-02 | Not done | Map long-press is a P1 item. |
| FR-RS-03 | Not done | Saved and recent places UI is a P1 item. |
| FR-RS-04 | Partial | SQL tests pass for direction, tolerance, availability, and freshness. Verify result rendering and nearby alternatives with pilot stops. |
| FR-RS-05 | Partial | Cards use backend ETA, seats, pickup, walking estimate, and fare if provided. Verify live refresh and displayed values. |
| FR-RS-06 | Partial | SQL test proves zero-seat vehicles remain visible and unavailable. Verify the cross-phone update time. |
| FR-RS-07 | Partial | Input and SQL enforce up to four passengers. Verify search counts and interaction on Android. |
| FR-RS-08 | Not done | The importer reads metro feeds and headways. Metro results and train ETA presentation are deferred. |
| FR-RS-09 | Partial | Loading, offline, retry, and empty states with cached lines and stops. Verify airplane mode on a phone. |
| FR-RT-01 | Partial | A 120-second request reached the driver over local Realtime. Verify the rider countdown and cross-phone delivery time. |
| FR-RT-02 | Partial | SQL tests exact expiry and cleanup. The app offers the next eligible vehicle. Verify skip and fallback on phones. |
| FR-RT-03 | Partial | The rider received the acceptance over local Realtime and could read the plate. Verify the phone UI and latency. |
| FR-RT-04 | Partial | SQL test advances a request at pickup, boards it, and completes it at drop-off. Verify trip UI and timing on phones. |
| FR-RT-05 | Partial | The pickup monitor HTTP endpoint passed its waiting, ready, and stop checks on local Supabase. Verify on-device headless scheduling and screen-locked delivery. |
| FR-RT-06 | Partial | The tracking map shows the pickup path and walking estimate when the rider has provided an origin. OSRM pedestrian routing is deferred. |
| FR-RT-07 | Partial | SQL tests rider cancellation and one-time seat release. Verify the driver sees the cancellation. |
| FR-RT-08 | Partial | Android provides a share sheet and browser viewer. Demo links play an expiring simulation. A configured HTTPS Supabase deployment supplies live, revocable links that expire on trip completion. |
| FR-RT-09 | Not done | Trip rating is a P2 item. |
| FR-RT-10 | Not done | Trip history UI is a P1 item. |
| FR-CR-01 | Not done | Rider crowd tracking is a P1 item. |
| FR-DR-01 | Partial | Shift assignment/provisioning and start RPC tested locally. Verify Android foreground-service notification. |
| FR-DR-02 | Partial | Location task sampling, batching, and ordered retry are implemented. Verify ten minutes screen-off and device battery. |
| FR-DR-03 | Partial | SQL test verifies the marker row is removed on end shift. Verify phone capture stops and the other phone updates. |
| FR-DR-04 | Partial | Filtered request inbox and accept/skip controls built. Verify cards and three-second delivery with two phones. |
| FR-DR-05 | Partial | SQL test denies accept at 3 m/s and allows it at 0 m/s. Verify chime, haptic, and disabled controls on a phone. |
| FR-DR-06 | Done | Local Supabase integration raced two accepts. One succeeded and the other returned `REQUEST_CLOSED`. |
| FR-DR-07 | Partial | SQL tests clamping, reservation, and release. Verify the large counter and five-second Realtime update. |
| FR-DR-08 | Partial | Stop-ordered list and pickup/drop-off actions built. Exercise on Android. |
| FR-DR-09 | Partial | The driver can hold SOS or confirm with a tap. Demo stores an incident locally. Live mode records an incident from fresh shift GPS and returns the nearest safe stop. |
| FR-DR-10 | Not done | Shift summary is a P2 item. |
| FR-DR-11 | Not done | In-app route recorder is a P1 item. |
| FR-AD-01 | Not done | Sponsored cards are a P1 item. |
| FR-SUB-01 | Not done | Wasal Plus preview is a P2 item. |
| FR-DM-01 | Partial | SQL creates and updates six SIM vehicles in an isolated test. Verify visible smooth motion with the actual pilot shapes. |
| FR-DM-02 | Partial | SQL tests the seat reset. Verify the app’s reset control and clean state between takes. |
| FR-DM-03 | Partial | Demo flag, operator reset permission, and SIM labels wired. Verify a native demo build. |
| FR-DM-04 | Not done | Admin web view is a P2 item. |
| FR-L10N-01 | Partial | Catalog parity checks pass. Review all screens in Egyptian Arabic and English with the team. |
| FR-L10N-02 | Partial | RTL setting and reload wired. Verify the layout mirrors and map orientation stays geographic. |
| FR-L10N-03 | Partial | Arabic-Indic digit unit checks pass and map line codes use LTR text. Verify on screen. |
| FR-SET-01 | Partial | Profile language switching and per-trip alert controls exist. Full settings are deferred. |

## Non-functional requirements

| ID | Status | Evidence or remaining acceptance check |
| --- | --- | --- |
| NFR-PERF-01 | Not done | Measure real driver movement to rider rendering p95 on two phones. |
| NFR-PERF-02 | Not done | Measure matching latency with the team’s pilot data. |
| NFR-PERF-03 | Not done | Measure cold start on a mid-range Android. |
| NFR-PERF-04 | Not done | Profile frame rate with 30 vehicles on Android. |
| NFR-BAT-01 | Not done | Measure battery use during a one-hour shift. |
| NFR-REL-01 | Partial | Realtime reconnect reconciliation and reconnecting banner implemented. Test network loss on device. |
| NFR-REL-02 | Partial | Cached map and bounded ordered GPS queue implemented. Verify airplane-mode reconnect on phones. |
| NFR-SEC-01 | Done | PostGIS role tests cover participant access and direct mutation denial. State changes use role-checked RPCs. |
| NFR-SEC-02 | Done | App reads only public configuration. Server commands read separate keys and `.env` is ignored. |
| NFR-PRIV-01 | Partial | Visible consent and stop controls are implemented. Verify Android behavior during shift end and trip completion. |
| NFR-PRIV-02 | Done | SQL tests confirm rider identity isolation and plate disclosure only while the rider’s accepted trip is active. |
| NFR-SAFE-01 | Partial | Matching app and SQL speed checks implemented. Verify against Android GPS while moving and stopped. |
| NFR-A11Y-01 | Partial | Controls include labels and 48 dp targets. Run TalkBack, contrast, and 130% font-scale checks on device. |
| NFR-L10N-01 | Done | Automated check compares all nonempty keys and interpolation placeholders across both catalogs. |
| NFR-MAINT-01 | Done | Strict TypeScript, feature structure, and ESLint checks pass. |
| NFR-TEST-01 | Done | Geo, time and locale Jest tests, GTFS parsing, PostGIS ETA, matching and seat checks, and the concurrent accept test passed. |
