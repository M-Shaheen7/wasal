# Wasal (وصل) — Software Requirements Specification

**Version:** 1.0 · 1 December 2026
**Status:** Approved for build
**Related:** `01-Technical-Project-Description.md`, `03-Visual-Identity.md`, `04-Codex-Prompt.md`

---

## 1. Introduction

### 1.1 Purpose
This document lists everything the Wasal mobile app and backend must do, so a developer (or an AI coding agent) can build it and the team can test it. Each requirement has an ID, a priority and acceptance criteria.

### 1.2 Scope
Wasal is a mobile app for Greater Cairo's microbuses and buses. Riders find live vehicles on their route, see arrival time and free seats, reserve a seat and track the trip. Drivers of participating microbuses and buses share their position during a shift, receive seat requests from riders on their line, and update free seats. Metro lines are shown for information.

Out of scope: private cars, real payments, real subscriptions billing, driver identity verification, production launch.

### 1.3 Priorities
- **P0 — Must have for the demo video.** Build first.
- **P1 — Should have.** Build after all P0 items work on two phones.
- **P2 — Nice to have.** Only if time remains.

### 1.4 Definitions

| Term | Meaning |
| --- | --- |
| Line | A microbus, bus or metro route in one direction, with a code (R12, B07, M2) and a shape |
| Shape | The line's path on the map (LineString) |
| Fraction | Position along a shape from 0 (start) to 1 (end) |
| Vehicle | A microbus or bus assigned to a line, real (driver phone) or simulated |
| Seat request | A rider's request to reserve seats on a specific vehicle |
| Pickup point | The stop where the rider boards, preferably a safe pickup point |
| Shift | Period when a driver is active and sharing location |
| "I'm on" | Rider shares location while riding to help track a vehicle |
| SIM | A simulated vehicle that replays movement along a real shape |
| ETA range | Arrival estimate shown as "4–6 min" |

## 2. Overall description

### 2.1 Product perspective
A new React Native (Expo) app with a Supabase backend (Postgres + PostGIS, Realtime, Edge Functions). It replaces the earlier clickable prototype in this repository, which used fake map drawings and local mock data.

### 2.2 User classes

| User | Needs | Frequency |
| --- | --- | --- |
| Rider (commuter, student, visitor) | Know which vehicle, where to stand, when it comes, if there is a seat; reserve a seat; feel safe | Daily |
| Driver (participating microbus or bus) | Fill seats on the way without detours; simple, safe controls | Daily, during shifts |
| Demo operator (team member) | Reset state, run simulator, switch roles quickly for filming | During the hackathon |
| Admin (P2) | See vehicles and incidents on a dashboard | Occasional |

### 2.3 Operating environment
- Android 10+ (primary), iOS 16+ (secondary).
- Mobile data or Wi-Fi; must tolerate weak connections.
- Hosted Supabase project (free tier).

### 2.4 Constraints
- Free services only; no paid map or SMS APIs.
- Development build required (MapLibre, background location).
- Arabic (Egyptian) default with full RTL; English available.
- Deadline: features for the video must work by 3 December 2026.

### 2.5 Assumptions
- The team provides the Cairo GTFS files (road transport and metro).
- At least two team phones are available as rider and driver during filming.
- Location permissions are granted on demo phones.

## 3. Functional requirements

Format: **ID — Title (Priority).** Description. *Acceptance:* testable conditions.

### 3.1 Onboarding and account

**FR-ON-01 — Language choice (P0).** First launch asks Arabic or English; Arabic preselected. *Acceptance:* choosing a language applies it to all screens and RTL/LTR after reload.

**FR-ON-02 — Role choice (P0).** User picks Rider or Driver. *Acceptance:* the matching tab set opens; role is saved.

**FR-ON-03 — Sign-in (P0).** Phone number + OTP using Supabase test numbers (fixed codes) for the demo; anonymous sign-in allowed as fallback. *Acceptance:* a signed-in session survives app restart.

**FR-ON-04 — Permission explainers (P0).** Before asking for location (and background location for drivers) and notifications, show a short screen explaining why. *Acceptance:* denying permission keeps the app usable with a clear banner and a "Grant" button.

**FR-ON-05 — Role switch in demo mode (P0).** When demo mode is on, a header switch changes Rider ↔ Driver without signing out. *Acceptance:* switch takes under 1 s and keeps state.

### 3.2 Map

**FR-MAP-01 — Real map (P0).** MapLibre map of Greater Cairo with OpenFreeMap tiles and OSM attribution. *Acceptance:* map pans, zooms and rotates; attribution visible.

**FR-MAP-02 — Lines layer (P0).** Draw line shapes from the database in their colours; selected line highlighted. *Acceptance:* imported pilot lines appear at correct streets.

**FR-MAP-03 — Stops layer (P0).** Stops as small circles; names visible from zoom 15; safe pickup points with a distinct icon. *Acceptance:* tapping a stop shows its name and lines serving it.

**FR-MAP-04 — Live vehicles (P0).** Vehicles from `vehicle_positions_latest` via Realtime, icon by type, rotated by heading, line code label, "SIM" badge for simulated. *Acceptance:* a moving driver phone updates on another phone within 5 s; markers move smoothly.

**FR-MAP-05 — User location (P0).** Blue dot with accuracy circle; "locate me" button. *Acceptance:* button centres the map on the user.

**FR-MAP-06 — Trip overlay (P0).** During a trip: pickup pin, destination pin, highlighted line segment between them, assigned vehicle emphasised, walking path to pickup (dashed). *Acceptance:* all elements visible and camera fits them.

**FR-MAP-07 — Staleness (P1).** Vehicles not updated for 30–90 s fade and show age ("updated 45 s ago"); > 90 s hidden. *Acceptance:* stopping a driver phone's GPS fades then hides its marker.

### 3.3 Rider: search and results

**FR-RS-01 — Origin and destination (P0).** "From" defaults to current location; "To" via search. Search covers stops (Arabic and English names) and places from OSM search (Nominatim, P1). *Acceptance:* typing "الدقي" or "Dokki" suggests Dokki stops.

**FR-RS-02 — Tap on map to set a point (P1).** Long-press sets From or To. *Acceptance:* pin drops and the search re-runs.

**FR-RS-03 — Saved places and recent searches (P1).** Home, University, custom places; last 5 searches. *Acceptance:* tapping fills the search.

**FR-RS-04 — Trip search (P0).** Call `search_trip`. Results list lines serving the trip (right direction, within 400 m), each with live vehicles. *Acceptance:* reverse direction returns no vehicles on one-way lines; a destination off every line returns "No line goes there" with nearby alternatives.

**FR-RS-05 — Vehicle card (P0).** Line code chip, type icon, ETA range to pickup, free seats with "live/estimated" label, pickup stop name and walking minutes, estimated fare, "Request seat" button. *Acceptance:* values match the database and update live.

**FR-RS-06 — Full vehicles (P0).** Vehicles with fewer free seats than passengers are not requestable and show "Full". *Acceptance:* setting a vehicle to 0 seats from the driver phone changes the card to Full within 5 s.

**FR-RS-07 — Passenger count (P0).** 1–4 passengers. *Acceptance:* results respect the count.

**FR-RS-08 — Metro and other lines (P1).** Show metro lines that serve the trip (no seat requests) with next train ETA from GTFS headway. *Acceptance:* Dokki → Tahrir shows Metro Line 2.

**FR-RS-09 — Empty, loading and error states (P0).** Skeletons while loading; friendly messages for no results, offline, server error with "Try again". *Acceptance:* airplane mode shows the offline banner and cached lines.

### 3.4 Rider: seat request and trip

**FR-RT-01 — Request seat (P0).** `request_seat` creates a request valid for 120 s, sent only to that vehicle's driver. Rider sees "Waiting for the driver" with a countdown and Cancel. *Acceptance:* driver phone shows it within 3 s.

**FR-RT-02 — Expiry and retry (P0).** On expiry or skip, rider sees "No answer" and the next best vehicle with one tap to request. *Acceptance:* waiting 120 s without accept expires the request on both phones.

**FR-RT-03 — Accepted (P0).** Rider sees "Seat reserved", driver first name, plate, line code, pickup point, ETA range. *Acceptance:* appears within 3 s of accept.

**FR-RT-04 — Live trip states (P0).** `accepted → approaching → at_pickup → onboard → completed`. `approaching` when the vehicle is within 1.5 km of pickup; `at_pickup` within 60 m; `onboard` when rider taps "I'm on board" or driver taps "Picked up"; `completed` when within 150 m of drop-off or either taps "Arrived". *Acceptance:* the stepper reflects each state on both phones.

**FR-RT-05 — 4-minute alert (P0).** Local notification and in-app banner once when the ETA upper bound ≤ 4 min. *Acceptance:* fires once, also when the app is in the background.

**FR-RT-06 — Walking guidance (P1).** Walking path and minutes from the rider to the pickup (OSRM foot profile or straight line fallback). *Acceptance:* path drawn; minutes shown.

**FR-RT-07 — Cancel (P0).** Rider can cancel before onboard with a reason; seats are released. *Acceptance:* driver sees "Cancelled by rider"; seat count restores.

**FR-RT-08 — Share live trip (P1).** Creates a link to a read-only web page with the live vehicle position and trip status, shared via the system share sheet. *Acceptance:* link opens in a phone browser and moves live; stops after completion.

**FR-RT-09 — Rate trip (P2).** 1–5 stars and optional note after completion.

**FR-RT-10 — Trip history (P1).** List of past trips with date, line, from/to, status.

### 3.5 Rider: crowdsourcing

**FR-CR-01 — "I'm on" (P1).** On a line card, "I'm on" starts trip-only location sharing linked to that line. Banner shows sharing is active with a Stop button; auto-stops after 60 min. *Acceptance:* if no driver is active on that line, a crowd-sourced vehicle appears from the rider's pings, labelled "From riders".

### 3.6 Driver

**FR-DR-01 — Start shift (P0).** Choose line (and direction) and vehicle; confirm free seats; start background location. *Acceptance:* persistent notification shown; the vehicle appears on rider maps.

**FR-DR-02 — Location sharing (P0).** Send positions every 5 s or 15 m, batched, with heading and speed; status bar shows "Sharing location · last sent 3 s ago". *Acceptance:* works with the screen off for at least 10 minutes.

**FR-DR-03 — End shift (P0).** Stops location immediately and removes the vehicle from rider maps. *Acceptance:* marker disappears on rider phone within 5 s.

**FR-DR-04 — Request inbox (P0).** Incoming request card: rider first name, passengers, pickup stop, drop-off stop, distance and ETA to pickup, seats after accepting, countdown. Accept and Skip. *Acceptance:* only requests for this vehicle appear; accept updates the rider within 3 s.

**FR-DR-05 — Safe review (P0).** While speed > 2 m/s, the card shows "Stop safely to review" and the buttons are disabled; an audio chime announces new requests. *Acceptance:* buttons enable when stopped.

**FR-DR-06 — Double-accept protection (P0).** Accept uses a row lock; a second accept of the same request fails with a clear message. *Acceptance:* SQL test passes.

**FR-DR-07 — Seat counter (P0).** Large − and + buttons; value clamped 0..capacity; rider cards update live. Accepting reserves seats; completing or cancelling releases them. *Acceptance:* seat changes visible on rider phone within 5 s.

**FR-DR-08 — Accepted trips list (P0).** Shows accepted riders with pickup stops in route order; buttons "Picked up" and "Dropped off".

**FR-DR-09 — Safe-stop assistance (P1).** SOS button with a 3-second hold; creates an incident with the vehicle, position and nearest safe stop; shows confirmation. *Acceptance:* incident row created with correct nearest safe stop.

**FR-DR-10 — Shift summary (P2).** Trips, seats filled, distance and time for the shift.

**FR-DR-11 — Route recorder (P1, hidden in demo settings).** Record a GPS trace while driving, mark stops with a button, save as a new `recorded` line with Arabic and English names. *Acceptance:* the recorded line appears on the map and can be matched.

### 3.7 Contextual advertising and subscriptions

**FR-AD-01 — Sponsored card (P1).** While waiting for pickup, show at most one clearly labelled "Sponsored" card for a business near the pickup point. Never shown in driver mode. *Acceptance:* card appears only within the ad radius.

**FR-SUB-01 — Wasal Plus preview (P2).** Profile shows plan benefits (no ads, favourite stop alerts) with "Coming soon"; toggling Plus in demo hides ads. No payment.

### 3.8 Demo and operations

**FR-DM-01 — Simulator (P0).** Simulated vehicles move along real pilot line shapes every 3 s, stopping briefly at stops, with realistic speeds and seat changes. Runs as an Edge Function on a schedule or `npm run simulate`. *Acceptance:* at least 6 SIM vehicles move smoothly on the map.

**FR-DM-02 — Demo reset (P0).** Profile → "Reset demo" restores seed state. *Acceptance:* after reset, no open requests and seats back to seed values.

**FR-DM-03 — Demo mode flag (P0).** `EXPO_PUBLIC_DEMO_MODE=true` shows role switch, reset and SIM labels.

**FR-DM-04 — Admin web view (P2).** Simple web page listing vehicles, live map and incidents.

### 3.9 Localisation and settings

**FR-L10N-01 — Arabic and English (P0).** All text in both languages; Egyptian Arabic wording.

**FR-L10N-02 — RTL (P0).** Layouts mirror in Arabic; map does not.

**FR-L10N-03 — Numbers (P0).** Arabic-Indic digits for minutes and seats in Arabic; line codes stay Latin.

**FR-SET-01 — Settings (P1).** Language, notifications on/off, units, privacy (stop all sharing), about and licences (OSM, OpenFreeMap, GTFS source).

## 4. Data requirements

- Coordinates stored as WGS84 (SRID 4326) `geography`.
- GTFS import must report counts and errors; lines without shapes get shapes from ordered stops.
- Raw positions and crowd pings deleted after 24 hours.
- Seat counts: integer, `0 ≤ seats_free ≤ capacity` (database CHECK).
- Request status transitions only through RPC functions.
- See `01-Technical-Project-Description.md` §6.1 for the full schema.

## 5. External interfaces

| Interface | Use |
| --- | --- |
| Supabase REST/RPC (`supabase-js`) | All reads and state changes |
| Supabase Realtime | `vehicle_positions_latest`, `seat_requests`, `vehicles` |
| OpenFreeMap vector tiles | Base map (style URL in env var) |
| Nominatim (OSM) | Place search, max 1 request per second, with a descriptive User-Agent naming the app (no personal data) |
| OSRM public server | Walking path to pickup (P1), cached, low volume |
| Expo Notifications | Local 4-minute alert; optional push |
| Device GPS | Rider location, driver shift, "I'm on" |

## 6. Non-functional requirements

| ID | Requirement |
| --- | --- |
| NFR-PERF-01 | Position update to rider map < 5 s (p95) |
| NFR-PERF-02 | `search_trip` < 800 ms on pilot data |
| NFR-PERF-03 | Cold start to interactive map < 4 s on a mid-range Android |
| NFR-PERF-04 | Map stays at 50+ fps with 30 vehicles on screen |
| NFR-BAT-01 | Driver shift uses ≤ 8% battery per hour |
| NFR-REL-01 | Realtime reconnects automatically; app shows "Reconnecting…" |
| NFR-REL-02 | Offline: cached lines and stops; queued driver positions sent on reconnect |
| NFR-SEC-01 | RLS on all tables; state changes only via `security definer` RPC with `auth.uid()` checks |
| NFR-SEC-02 | No service-role key in the app; secrets in `.env`, not committed |
| NFR-PRIV-01 | Location sharing opt-in, visible, and stopped on shift end, trip end or "Stop sharing" |
| NFR-PRIV-02 | Riders see driver identity only after accept; drivers see rider first name only |
| NFR-SAFE-01 | Driver request actions disabled while moving |
| NFR-A11Y-01 | Touch targets ≥ 48 dp; contrast ≥ 4.5:1; screen-reader labels on all controls |
| NFR-L10N-01 | 100% of strings translated; automated test fails on missing keys |
| NFR-MAINT-01 | TypeScript strict mode; ESLint clean; feature folders as in the technical description |
| NFR-TEST-01 | Unit tests for geo, ETA, formatting; SQL tests for matching, accept and seats |

## 7. Use cases

### UC-1 Rider reserves a seat (main demo flow)
1. Rider opens Wasal; map shows nearby lines and live vehicles.
2. Rider sets To = "GUC"; From = current location.
3. App lists line R14 with a microbus 5–7 min away, 4 seats, pickup "Ramses terminal bay 2", 3 min walk.
4. Rider taps Request seat; waits.
5. Driver phone chimes; driver stops, reviews and accepts.
6. Rider sees "Seat reserved", walks to the pickup with the walking path.
7. At ~4 min the rider gets the alert; vehicle shown approaching.
8. Vehicle arrives; rider boards and taps "I'm on board"; seats update.
9. Near GUC the trip completes; rider can share and rate.

*Alternatives:* 4a no answer in 120 s → next vehicle offered. 5a driver skips → same as 4a. 6a rider cancels → seats released.

### UC-2 Driver shift
Start shift on line R14 with 5 free seats → share location → receive and accept a request → pick up → update seats → drop off → end shift.

### UC-3 Rider helps tracking
Rider on a microbus with no Wasal driver taps "I'm on" → vehicle appears for other riders as "From riders".

### UC-4 Safe-stop assistance
Driver holds SOS 3 s → incident created with nearest safe stop → confirmation shown.

## 8. Acceptance test checklist (demo readiness)

Run on two Android phones (A = rider, B = driver) with the simulator on.

- [ ] Both phones show the real Cairo map with pilot lines and moving SIM vehicles.
- [ ] B starts a shift on a pilot line; A sees B's vehicle move within 5 s while B walks or drives.
- [ ] A searches to a stop on B's line ahead of B; B's vehicle is listed with ETA range and seats.
- [ ] A searches the reverse direction; B's vehicle is not listed.
- [ ] A requests; B sees the request within 3 s; B moving → buttons disabled; B stopped → accept works.
- [ ] A shows "Seat reserved" with pickup and plate; seats on B decrease by the passenger count.
- [ ] 4-minute notification fires once on A (also with A's app in background).
- [ ] B sets seats to 0; other riders see "Full".
- [ ] A cancels a second request; seats restore on B.
- [ ] Two simultaneous accepts of one request (test script) → one succeeds, one fails.
- [ ] Full flow in Arabic RTL with Arabic-Indic digits; then in English.
- [ ] Airplane mode on A → offline banner; back online → recovers.
- [ ] Share link opens on a third phone and moves live (P1).
- [ ] SOS creates an incident with the correct nearest safe stop (P1).
- [ ] Reset demo restores the seed state.

## 9. Traceability to the video (5–6 minutes)

| Video section | Requirements shown |
| --- | --- |
| Problem (0:00–0:30) | — (filmed scenes) |
| Solution and innovation (0:30–1:30) | FR-MAP-01..04, FR-RS-04/05, FR-RT-01/03 |
| Technical and geospatial (1:30–3:30) | GTFS import (§4), matching (FR-RS-04), ETA (FR-RT-04/05), PostGIS, simulator, route recorder |
| Prototype and UX (3:30–4:30) | UC-1 on two phones, Arabic RTL, 4-minute alert, share trip |
| Business (4:30–5:30) | FR-AD-01, FR-SUB-01, data reports idea |
| Impact (5:30–6:00) | Pilot measurements: wait time, ETA error |
