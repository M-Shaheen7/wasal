# Wasal (وصل) — Technical Project Description

**Project:** Wasal, live microbuses and buses for Greater Cairo
**Event:** GIW26 Geospatial Innovation Hackathon, Track 1: Urban Mobility
**Version:** 1.0 · 1 December 2026
**Video deadline:** Saturday 5 December 2026 (5–6 minute video)
**Read with:** `02-SRS.md` (requirements), `03-Visual-Identity.md` (design), `04-Codex-Prompt.md` (build instructions)

---

## 1. What we are building

Wasal is a mobile app for Greater Cairo's microbuses and buses. It has two modes in one app:

- **Rider mode.** Search a trip (A → B) on a real map, see which numbered microbus or bus lines go there, see live vehicles coming, their arrival time range and free seats, reserve a seat, walk to the exact pickup point, get an alert about 4 minutes before arrival, share the live trip with family, and tap "I'm on" to help track vehicles.
- **Driver mode.** Start a shift on a line, share live GPS only during the shift, receive seat requests only from riders on the same line and direction, accept or skip them while stopped, update free seats with a big +/− counter, and press a safe-stop assistance button in an emergency.

Wasal covers **public transport only**: microbuses, buses and metro information. It never matches riders with private cars.

The app must work **for real** in the demo: real map tiles, real Cairo coordinates, real GPS from two or more phones, real-time updates between rider and driver phones, and real geospatial matching on the server. Where there are not enough real drivers, **simulated vehicles** replay movement along real route shapes and are clearly labelled "Simulated".

## 2. Goals and success criteria for the demo

| Goal | How we know it works |
| --- | --- |
| Real map of Cairo with real lines | Lines from the Cairo GTFS draw on a MapLibre map at correct coordinates |
| Live vehicles | A driver phone moving on the street appears on the rider phone within 5 seconds |
| Real matching | A rider request only reaches drivers whose line passes the origin then the destination, ahead of the vehicle, with enough seats |
| Seat reservation end to end | Rider requests → driver accepts → rider sees "Seat reserved" with pickup point and ETA, on two different phones |
| Honest ETA | ETA shown as a range; marked "less reliable" when GPS is stale |
| 4-minute alert | A local notification fires when the vehicle is about 4 minutes from pickup |
| Arabic first | Full Egyptian Arabic RTL and English |
| Video-ready | A one-tap demo reset and a simulator so every take looks the same |

## 3. Constraints

- **Time:** about 3 days of build time before filming (filming 3–4 December, submit 5 December). Build in priority order: P0 first (see SRS), then P1, then P2.
- **Cost:** free tiers only. No paid APIs, no payments.
- **Devices:** Android phones first (team phones). iOS is nice to have.
- **Privacy:** location shared only while a driver is on shift or a rider is on an active trip or "I'm on". No selling of location data.
- **Legal:** prototype only. No real money changes hands. Fares are "estimated".

## 4. Architecture overview

```text
┌──────────────────────────── Mobile app (Expo, React Native, TypeScript) ────────────────────────────┐
│  Rider screens        Driver screens        Shared: map, i18n (AR/EN, RTL), auth, notifications      │
│  MapLibre map (OpenFreeMap tiles)   expo-location (+ background task for driver shift)               │
│  State: Zustand (UI) + TanStack Query (server data) + Supabase Realtime subscriptions                │
└───────────────┬───────────────────────────────────────────────────────────────┬──────────────────────┘
                │ HTTPS (supabase-js: Auth, RPC, REST)                           │ WebSocket (Realtime)
┌───────────────▼───────────────────────────────────────────────────────────────▼──────────────────────┐
│ Supabase (hosted free project)                                                                         │
│  Postgres 15 + PostGIS: lines, stops, shapes, vehicles, sessions, positions, seat requests, incidents  │
│  SQL functions (RPC): matching, ETA, seat request state machine, accept with row lock, seat counter   │
│  Realtime: vehicle_positions_latest, seat_requests, vehicles (seats)                                   │
│  Edge Functions (Deno): simulator tick, share-trip web page, push sender                              │
│  pg_cron: expire old requests, purge raw location history                                             │
└───────────────┬───────────────────────────────────────────────────────────────────────────────────────┘
                │
┌───────────────▼───────────────┐   ┌────────────────────────────────┐   ┌─────────────────────────────┐
│ Data pipeline (scripts/)       │   │ Routing (optional)              │   │ Simulator (scripts/ or Edge) │
│ GTFS → PostGIS importer        │   │ OSRM for walking directions     │   │ Moves "SIM" vehicles along   │
│ (Node + TypeScript)            │   │ (public demo server, low use)   │   │ real line shapes every 3 s   │
└───────────────────────────────┘   └────────────────────────────────┘   └─────────────────────────────┘
```

### Why this stack

| Choice | Reason |
| --- | --- |
| **Expo + React Native + TypeScript** | The existing prototype already uses Expo SDK 58; one codebase for Android and iOS; fast iteration. |
| **Development build, not Expo Go** | MapLibre and background location need native modules. Build with `npx expo run:android` or EAS. |
| **MapLibre React Native + OpenFreeMap tiles** | Real vector map with no API key and no billing. Fallback: MapTiler free key, or `react-native-maps` in Expo Go if the dev build fails. |
| **Supabase** | Postgres + PostGIS for geospatial queries, built-in Auth, Realtime over WebSockets and Edge Functions, all on a free tier. It replaces the FastAPI + Redis + FCM stack from the earlier spec, which is too much to build in 3 days. The SQL functions keep the same API shape, so a FastAPI service can be added later. |
| **Cairo GTFS** | Real routes, stops and shapes from Transport for Cairo's fieldwork (2019–2023) and the Cairo Metro GTFS (Lines 1 and 2), the datasets named in the GIW26 materials. |

## 5. Mobile app

### 5.1 Project layout

Evolve the existing Expo project in this repository. Move the current prototype screens into the new structure or replace them; keep the demo spirit (role switch, reset).

```text
app/                      # expo-router routes
  _layout.tsx             # providers: i18n, theme, query client, auth gate, RTL
  (onboarding)/           # language, role, permissions explained
  (rider)/                # tabs: home, map, trips, saved, profile
  (driver)/               # tabs: shift, requests, seats, profile
  trip/[id].tsx           # live trip screen (rider)
  share/[token].tsx       # web-only share view (optional, see 6.6)
src/
  api/                    # supabase client, typed RPC wrappers, realtime hooks
  components/             # design-system components (see Visual Identity)
  features/
    map/                  # MapView wrapper, layers: lines, stops, vehicles, user, route
    search/               # place search, stop resolution, trip planner
    matching/             # vehicle cards, request flow
    trip/                 # trip state, ETA, alerts, share
    driver/               # shift, location task, request inbox, seat counter, SOS
    crowd/                # "I'm on" crowdsourced tracking
    ads/                  # sponsored card
  i18n/                   # ar.json, en.json, RTL helpers, number formatting
  lib/                    # geo utils (haversine, bearing, formatters), time, logger
  store/                  # zustand stores (role, language, demo mode)
  theme/                  # tokens from 03-Visual-Identity.md
supabase/
  migrations/             # SQL schema, RLS policies, functions
  functions/              # edge functions: simulator, share-trip, push
  seed.sql                # demo vehicles, drivers, ads, safe stops
scripts/
  import-gtfs.ts          # GTFS → PostGIS
  simulate.ts             # local simulator alternative to the edge function
  record-route.md         # how to record a corridor with the driver app
data/gtfs/                # raw GTFS zips (not committed if large)
docs/                     # these documents
```

### 5.2 Key libraries

Install with `npx expo install` so versions match the installed Expo SDK.

| Purpose | Library |
| --- | --- |
| Navigation | `expo-router` |
| Map | `@maplibre/maplibre-react-native` (config plugin) |
| Location | `expo-location`, `expo-task-manager` (driver background updates) |
| Notifications | `expo-notifications` (local alert at ~4 min; Expo push optional) |
| Backend | `@supabase/supabase-js`, `@react-native-async-storage/async-storage` |
| Server state | `@tanstack/react-query` |
| UI state | `zustand` |
| i18n | `i18next`, `react-i18next`, `expo-localization` |
| Fonts | `expo-font`, `@expo-google-fonts/cairo`, `@expo-google-fonts/ibm-plex-sans-arabic`, `@expo-google-fonts/inter` |
| Icons | `lucide-react-native` + `react-native-svg` |
| Sheets | `@gorhom/bottom-sheet`, `react-native-reanimated`, `react-native-gesture-handler` |
| Haptics | `expo-haptics` |
| Share | `expo-sharing` / React Native `Share` |
| Tests | `jest`, `jest-expo`, `@testing-library/react-native` |

### 5.3 Map

- Base style: `https://tiles.openfreemap.org/styles/liberty` (no key). Show OpenStreetMap attribution.
- Initial camera: Greater Cairo, about 30.05° N, 31.24° E, zoom 11.
- Layers (bottom to top): line shapes (colour per line), stops (small circles, labelled from zoom 15), safe pickup points, vehicles (icon by type, rotated by heading, "SIM" badge when simulated), rider pickup pin, destination pin, walking route to pickup (dashed), user location.
- Vehicle markers animate smoothly between position updates (interpolate over 1 s).
- Tap a vehicle → card with line code, seats, ETA range, last update time.
- Map must keep working when tiles are slow: show a skeleton and the lines layer still draws from local data.

### 5.4 Location

- Rider: foreground location to set "From: my location" and to show the walking route.
- Driver: foreground and **background** location while on shift, every 5 seconds or 15 m (whichever first), with a persistent notification "Wasal is sharing your location (shift on)". Stop immediately on End shift.
- "I'm on" (rider crowdsourcing): foreground updates every 10 seconds for that trip only, auto-stop after 60 minutes or at destination.
- Batch and retry offline points (keep last 50 in memory), send in order.

### 5.5 Internationalisation and RTL

- Arabic (Egyptian dialect) is the default. English is available.
- Use `I18nManager.forceRTL()` and reload the app on language change (`expo-updates` `reloadAsync` or `DevSettings.reload` in dev).
- All strings in `src/i18n/{ar,en}.json`. No hard-coded text.
- Numbers: Arabic-Indic digits in Arabic for times, minutes and seats; Latin digits for line codes (R12, B07, M2) in both languages.
- Mirror icons with direction (arrows, chevrons); never mirror the map.

### 5.6 Demo mode

- A "Demo" switch in Profile (on by default for the video build): shows the role switcher in the header and a "Reset demo" button.
- Reset demo calls RPC `demo_reset()` which cancels open requests, restores seed seats, restarts simulated vehicles and clears the user's trips.
- A rider and a driver can run on **two phones** (real demo) or on **one phone** with the role switcher.

## 6. Backend (Supabase)

### 6.1 Data model (PostGIS, SRID 4326)

| Table | Key columns | Notes |
| --- | --- | --- |
| `profiles` | `id` (auth uid), `role` (`rider`/`driver`/`admin`), `display_name`, `locale`, `phone` | One row per user |
| `stops` | `id`, `gtfs_id`, `name_en`, `name_ar`, `geom geography(Point)`, `is_safe_pickup bool` | From GTFS + manual safe points |
| `lines` | `id`, `code` (R12, B07, M2), `type` (`microbus`/`bus`/`metro`), `name_en`, `name_ar`, `color`, `fare_egp_est`, `source` (`gtfs`/`recorded`) | One row per line and direction |
| `line_shapes` | `line_id`, `geom geography(LineString)`, `length_m` | Simplified to ~10 m tolerance for the app |
| `line_stops` | `line_id`, `stop_id`, `seq`, `fraction` (0–1 along shape) | `fraction` precomputed with `ST_LineLocatePoint` |
| `vehicles` | `id`, `line_id`, `type`, `plate`, `capacity`, `seats_free`, `seats_updated_at`, `is_simulated`, `driver_id` | Seats always 0..capacity (CHECK) |
| `driver_sessions` | `id`, `driver_id`, `vehicle_id`, `line_id`, `started_at`, `ended_at` | Active when `ended_at is null` |
| `vehicle_positions_latest` | `vehicle_id` PK, `geom`, `heading`, `speed_mps`, `fraction`, `recorded_at`, `source` (`driver`/`crowd`/`sim`) | Realtime enabled; one row per vehicle |
| `vehicle_positions` | `vehicle_id`, `geom`, `speed_mps`, `recorded_at` | History, deleted after 24 h (pg_cron) |
| `seat_requests` | `id`, `rider_id`, `line_id`, `vehicle_id`, `origin geom`, `destination geom`, `pickup_stop_id`, `dropoff_stop_id`, `pickup_fraction`, `dropoff_fraction`, `passengers`, `status`, `eta_min_s`, `eta_max_s`, `created_at`, `expires_at`, `accepted_at`, `boarded_at`, `completed_at`, `cancel_reason`, `share_token` | Realtime enabled; status enum below |
| `crowd_pings` | `rider_id`, `line_id`, `geom`, `recorded_at` | "I'm on" points; 24 h retention |
| `incidents` | `id`, `vehicle_id`, `driver_id`, `geom`, `nearest_safe_stop_id`, `type` (`sos`), `created_at`, `resolved_at` | Safe-stop assistance |
| `ads` | `id`, `title_en/ar`, `body_en/ar`, `geom`, `radius_m`, `active` | Contextual sponsored card |
| `saved_places` | `user_id`, `label`, `geom`, `name` | |
| `subscriptions` | `user_id`, `plan` (`free`/`plus`), `status` | Mock only, no billing |

**Seat request status enum:** `searching → accepted → approaching → at_pickup → onboard → completed`, plus `cancelled`, `expired`, `no_show`. Allowed transitions are enforced in SQL (see 6.3).

### 6.2 Row Level Security

- Enable RLS on every table.
- Riders read lines, stops, shapes, `vehicle_positions_latest`, vehicles (public columns), ads; read and write only their own requests, pings, saved places.
- Drivers read requests where `vehicle_id` is their current vehicle and status is not terminal; update only their own vehicle seats via RPC; insert positions only for their own active session.
- All state changes go through `security definer` RPC functions that check `auth.uid()`; clients never update `status` directly.
- A rider sees a driver's name, vehicle plate and live position **only after accept**, and only until the trip ends.

### 6.3 RPC functions (SQL, `security definer`)

| Function | What it does |
| --- | --- |
| `search_trip(origin, destination, passengers)` | Returns lines that serve origin → destination and the live vehicles on them (see matching below), with ETA ranges, seats, pickup and drop-off stops, walking distance |
| `request_seat(vehicle_id, origin, destination, passengers)` | Re-validates the match, creates a `searching` request with `expires_at = now() + 120 s`, returns it |
| `accept_request(request_id)` | Driver only. `SELECT … FOR UPDATE` on the request and vehicle; fails if not `searching`, expired, or seats < passengers; sets `accepted`, reserves seats, returns pickup details. Two drivers can never accept the same request |
| `skip_request(request_id)` | Driver hides the request for this session |
| `advance_trip(request_id, to_status)` | Validates allowed transition and actor; `onboard` keeps seats taken; `completed`/`cancelled`/`no_show` release seats |
| `update_seats(delta)` | Driver's own vehicle; clamps 0..capacity; sets `seats_updated_at` |
| `start_shift(line_id, vehicle_id)` / `end_shift()` | Creates/ends `driver_sessions`; `end_shift` removes `vehicle_positions_latest` row |
| `post_positions(points jsonb)` | Batch insert of driver GPS; snaps to line shape, updates `fraction`, `speed_mps`, latest row |
| `im_on(line_id, point)` / `im_off()` | Crowd pings; if a vehicle on that line has no driver position for 60 s, a crowd position is derived from recent pings |
| `trigger_sos(point)` | Creates incident with nearest safe stop (`ORDER BY geom <-> point LIMIT 1`) |
| `create_share_link(request_id)` | Returns a random token; `share-trip` edge function serves a read-only live page |
| `nearby_ad(point)` | One active ad within its radius, nearest first |
| `demo_reset()` | Admin/demo only: restores seed state |

### 6.4 Matching algorithm (in `search_trip` and `request_seat`)

For each line with a shape:

1. **Snap** the rider's origin and destination to the line: `o_f = ST_LineLocatePoint(shape, origin)`, `d_f = ST_LineLocatePoint(shape, destination)`.
2. **Distance tolerance:** both points must be within **400 m** (configurable) of the shape: `ST_Distance(shape, point) <= 400`.
3. **Direction:** `o_f < d_f` (the line goes from origin to destination). Lines are stored per direction.
4. **Pickup and drop-off stops:** nearest `line_stops` with `fraction >= o_f - small margin` (pickup) and nearest to `d_f` (drop-off), preferring `is_safe_pickup` stops within 150 m.
5. **Vehicles:** active vehicles on that line where:
   - the vehicle is **behind the pickup**: `vehicle.fraction < pickup_fraction`,
   - **seats:** `seats_free >= passengers`,
   - **freshness:** `recorded_at > now() - 90 s` (else excluded; between 30–90 s marked "less reliable"),
   - distance to pickup along the line ≤ 8 km (configurable).
6. **Rank** by weighted score: `0.6 × ETA_mid + 0.2 × walking_time + 0.1 × staleness_penalty − 0.1 × seat_bonus`. Return the top 5.
7. **Fan-out limit:** a new request is visible only to the chosen vehicle. If not accepted within 120 s it expires and the rider is offered the next vehicle.

### 6.5 ETA

- Distance along line to pickup: `(pickup_fraction − vehicle_fraction) × length_m`.
- Speed: median of the vehicle's last 6 speeds (positions in the last 3 minutes); if fewer than 3, use the time-of-day default (peak 7–10 and 15–19: 12 km/h; off-peak: 20 km/h; metro: from GTFS headway).
- ETA range: `[distance / (speed × 1.25), distance / (speed × 0.8)]`, rounded to whole minutes, minimum 1 minute.
- The app recomputes on each Realtime position update. Stale GPS (> 30 s) → show "less reliable" label.
- **4-minute alert:** when the upper ETA bound drops to ≤ 4 minutes for an accepted request, fire one local notification ("Your microbus R12 arrives in about 4 minutes. Head to the pickup point.").

### 6.6 Edge Functions

- `simulator`: invoked every 3 s by pg_cron (or `scripts/simulate.ts` running on a laptop during filming). Moves each `is_simulated` vehicle along its shape at a realistic speed with small random stops at `line_stops`, writes `vehicle_positions_latest`. Loops at end of line.
- `share-trip`: GET `/share-trip?token=…` returns a small HTML page (Leaflet + OSM tiles) that polls the trip position every 5 s. Read-only, expires when the trip ends.
- `push` (optional): sends Expo push notifications for request accepted / driver arrived when the app is in the background.

### 6.7 Scheduled jobs (pg_cron)

- Every 30 s: expire `searching` requests past `expires_at`.
- Hourly: delete `vehicle_positions` and `crowd_pings` older than 24 h.

## 7. Data pipeline

### 7.1 GTFS import (`scripts/import-gtfs.ts`)

1. Input: `data/gtfs/cairo-road-transport.zip` and `data/gtfs/cairo-metro.zip` (the team provides the files from the GIW26 materials).
2. Parse `routes.txt`, `trips.txt`, `stops.txt`, `stop_times.txt`, `shapes.txt` (if `shapes.txt` is missing, build the shape by joining stop coordinates in order).
3. For each route and direction, pick the most common trip pattern; create one `lines` row per direction.
4. Map `route_type` to `microbus` / `bus` / `metro` (check the dataset's agency and route fields; informal microbus routes are marked in the TfC data).
5. Assign display codes: keep the GTFS short name when present; otherwise `R<number>` for microbus, `B<number>` for bus, `M<line>` for metro.
6. Insert stops (dedupe within 20 m), shapes (`ST_SimplifyPreserveTopology` ~10 m), `line_stops` with precomputed `fraction`.
7. Arabic names: use GTFS names if Arabic exists; otherwise keep English and add Arabic for the pilot corridor stops manually in `supabase/seed.sql`.
8. Print a report: number of lines per type, stops, shapes, lines with no shape.

### 7.2 Pilot corridors

The demo focuses on corridors the team will film. Seed at least:

| Corridor | Lines | Why |
| --- | --- | --- |
| Ramses → Nasr City → Tagamoa → GUC | microbus lines from GTFS (or recorded) | Daily campus trip |
| GUC → El Salam | microbus (recorded if missing) | Matches scene 1 of the script |
| Giza → Dokki → Tahrir → Ramses | microbus + bus + Metro Line 2 | Dense central corridor with metro comparison |

If a filmed corridor is not in the GTFS, record it: the driver app has a hidden **Route recorder** (P1) that saves a GPS trace while driving and uploads it as a `recorded` line with stops marked by a button press.

### 7.3 Seed data (`supabase/seed.sql`)

- 6–10 simulated vehicles spread across the pilot lines, capacities 14 (microbus) and 40 (bus), realistic seat counts.
- 2 real driver accounts for team phones, 2 rider accounts.
- Safe pickup points at the main stops of each pilot corridor (Ramses terminal bays, GUC Gate 3, Dokki Metro Exit 2, etc.).
- 3 demo ads near pilot pickups.

## 8. Security, privacy and safety

- Auth: Supabase phone OTP with **test phone numbers and fixed codes** configured in the dashboard for the demo (no SMS cost), or anonymous sign-in plus a chosen role. No real passwords in the repo.
- Secrets in `.env` (`EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`); service role key only in edge functions and scripts, never in the app.
- Location is opt-in and visible: persistent notification for drivers; banner for riders sharing "I'm on".
- Show the driver only: pickup stop, passenger count, drop-off stop. Show the rider the driver's name and plate only after accept.
- Driver safety: incoming request cards are actionable only when speed < 2 m/s (otherwise "Stop safely to review"); large touch targets; no animations competing for attention.
- Pickup points must be legal, safe stops (no instructions to wait in traffic lanes).

## 9. Non-functional targets

| Area | Target |
| --- | --- |
| Live update latency | Driver move → rider map < 5 s (p95) |
| Search response | `search_trip` < 800 ms on pilot data |
| App start | Cold start to usable map < 4 s on a mid-range Android |
| Battery | Driver shift ≤ 8% per hour (5 s / 15 m updates) |
| Offline | App opens with cached lines/stops; shows "Offline" banner |
| Accessibility | Touch targets ≥ 48 dp, contrast ≥ 4.5:1, screen-reader labels |
| Localisation | 100% strings in AR and EN; RTL correct on all screens |

## 10. Testing

- **Unit (Jest):** geo utils, ETA formula, number formatting, state machine helpers, i18n completeness (every key in both languages).
- **Database:** SQL tests for `search_trip` (direction, tolerance, seats, freshness), `accept_request` (double accept fails), `update_seats` (clamping), RLS (rider cannot read other riders' requests).
- **Integration:** script that signs in as rider and driver, requests, accepts, advances to completed, and checks seats.
- **Manual demo checklist:** see `02-SRS.md` section 8.

## 11. Delivery plan (fits the 5 December deadline)

| Day | Build | Done when |
| --- | --- | --- |
| 1 Dec (today) | Supabase project, schema, RLS, GTFS import, seed, Expo dev build with MapLibre showing lines | Map shows real Cairo lines and stops on a phone |
| 2 Dec | Driver shift + background GPS, live vehicles via Realtime, simulator, rider search with `search_trip`, vehicle cards, ETA | Rider phone sees driver phone moving; search returns real matches |
| 3 Dec morning | Seat request → accept → trip states, 4-minute alert, seat counter, Arabic RTL pass, demo reset | Full rider–driver flow on two phones |
| 3 Dec afternoon | P1: share trip, "I'm on", SOS, sponsored card, polish | Ready to film |
| 4 Dec | Filming; bug fixes only | Footage done |
| 5 Dec | Edit and submit video | Submitted |

## 12. Risks

| Risk | Mitigation |
| --- | --- |
| MapLibre dev build fails on the friend's machine | Fallback to `react-native-maps` (works in Expo Go) behind the same `MapView` wrapper |
| GTFS missing a filmed corridor | Route recorder or manual GeoJSON in `seed.sql` |
| Not enough real drivers | Simulator vehicles labelled "SIM" |
| Weak mobile data on the street | Batch positions; Realtime reconnect; last-known positions shown with age |
| OpenFreeMap tiles slow or down | Switch style URL to MapTiler (free key) via env var |
| Time | Strict P0 → P1 → P2 order; P2 only if time remains |
