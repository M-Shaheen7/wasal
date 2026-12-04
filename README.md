# Wasal · وصل

Wasal is an Arabic-first Android app for Greater Cairo’s public microbuses and buses. Riders can find vehicles going their way, see available seats and an ETA range, and request a pickup from a participating driver. Drivers share their vehicle location during a shift and accept requests while stopped. Simulated vehicles are labelled `SIM`.

The Android app opens in demo mode by default. Demo profiles, sample Cairo routes, vehicle locations, seats, and reservations use an on-device mock database. Live testing uses a team-owned Supabase project, verified Cairo routes and stops, and two physical Android phones. The requirements status is in [REQUIREMENTS-STATUS.md](docs/REQUIREMENTS-STATUS.md).

## Run the demo

1. Install Node 24, JDK 17, and Android Studio with Android SDK Platform 37 and platform tools. Run `npm ci`, then `npx expo run:android` with an emulator or Android phone connected. If the development client asks for Metro, run `npm start`.
2. Tap **Enter demo**. In Rider mode, tap **Try Tahrir to Dokki** and request a seat. With your practice shift off, the simulated driver accepts automatically. After it reaches pickup, you can board and complete the trip.
3. Tap **Driver** in the Rider header, then **Start shift**. The assigned demo vehicle gets a sample seat request. Try accepting it, changing the available seats, and completing the pickup and drop-off.
4. Open **Profile → Reset demo** to clear reservations, end the practice shift, and restore starting seats.

The demo needs zero Supabase configuration and uses simulated GPS. State belongs to the current device. Street tiles use OpenFreeMap when available. Wasal shows its sample routes and stops on a plain map if the tiles fail.

Open a reservation to see the selected vehicle, its distance to pickup or drop-off, and when its location last updated. After arrival, the screen keeps the route and stops. Under **Safety sharing**, tap **Share demo link** to send a read-only browser preview. The preview moves using simulated data and expires within five minutes. It runs independently of changes on the phone.

During a practice shift, hold **SOS** for three seconds to record a sample incident and see the nearest safe stop. You can also tap the button and confirm.

## Live architecture

```mermaid
flowchart LR
  R[Rider phone] -->|Stops, search, reservation| S[Supabase Auth and PostGIS RPCs]
  D[Driver phone] -->|Shift, GPS batches, seat changes| S
  S -->|Realtime positions, seats and request status| R
  S -->|Realtime request inbox| D
  R -->|Pickup ETA state| S
  R -->|Android local notification| A[Pickup monitor]
  G[Verified GeoJSON or Cairo GTFS] -->|Import| S
  X[SIM runner] -->|Vehicle positions every 3 s| S
  T[OpenFreeMap street tiles] --> R
```

The app uses Expo SDK 58, Expo Router, MapLibre, TanStack Query, Zustand, and i18next. PostGIS handles route filtering and matching. Database RPCs enforce participant permissions, driver speed and trip status, reserve seats atomically, and restrict driver identity to the rider’s active reservation.

## Configure a live backend

1. Install Node 24, JDK 17, and Android Studio with Android SDK Platform 37 and platform tools. Enable USB debugging and accept each phone’s authorization prompt. Check the two device IDs with `adb devices -l`.
2. Run `npm ci`. Copy `.env.example` to `.env` and set `EXPO_PUBLIC_DEMO_MODE=false`, `EXPO_PUBLIC_SUPABASE_URL`, and `EXPO_PUBLIC_SUPABASE_ANON_KEY`. Restart Metro after changing the flag. Use `SUPABASE_SERVICE_ROLE_KEY` for the provisioning and simulator scripts and `SUPABASE_DB_URL` for the importer. Keep both out of app config and Git.
3. For an authorized hosted project, enable anonymous sign-in in Supabase Auth and link the CLI to the team’s project. Run `npx supabase db push`. For an isolated local stack, start Docker Desktop and run `npx supabase start` then `npx supabase db reset`. Hosted devices need a reachable Supabase URL. A phone’s loopback address points to that phone.
4. Import pilot routes and stops as described below. Build with `npx expo prebuild --platform android` and `npx expo run:android --device`. Install on each phone. If the dev client asks for Metro, run `npm start` on the same network or use USB forwarding. The map, GPS, and pickup monitor require a native development build.
5. On each phone, sign in anonymously and open Profile to copy the account ID. Provision the driver against one verified pilot line. Give reset permission to a designated rider or driver.

For the SDK prepared in this Windows workspace, set `ANDROID_HOME` to `(Resolve-Path .wasal-tools/sdk).Path` and `JAVA_HOME` to the JDK 17 directory before running Expo. After prebuild, `.\gradlew.bat :app:assembleDebug -PreactNativeArchitectures=arm64-v8a` from `android` builds an ARM64 APK without a connected device. The debug APK requires Metro when it runs.

```powershell
npm run demo:provision -- --user <driver-uid> --name <first-name> --line <line-external-id> --plate <approved-demo-plate> --seats 5
npm run demo:provision -- --user <rider-uid> --name <first-name> --reset
npm run simulate
```

Tap **Driver** in the Rider screen header to open Driver mode. Tap **Rider** in the Driver screen header to switch back. Drivers need an assigned vehicle to start a shift. They can share their Profile ID with the operator for assignment.

Keep the two filming accounts on their original installs so anonymous sessions persist. On a filming backend, set `EXPO_PUBLIC_LIVE_DEMO_RESET=true` to show the Profile reset button for accounts with reset permission.

Run the trip-safety migration before using **Share live trip** or **Safe-stop assistance** with Supabase. Live sharing requires a reachable HTTPS Supabase URL and an anonymous or publishable key. Recipients can open the link without signing in. The viewer refreshes every five seconds and stops when the rider revokes the link, the trip ends, or the two-hour link expires. The driver’s SOS action records an incident and returns the nearest marked safe stop.

The browser viewer is served from `docs/share/` via GitHub Pages. Use `EXPO_PUBLIC_TRIP_SHARE_URL` to point cloned builds at another HTTPS deployment of that viewer.

## Import pilot data

Put the team’s Cairo road and Metro Lines 1 and 2 feeds under `data/gtfs/` with the filenames below.

```powershell
npm run import:gtfs -- --inspect
npm run import:gtfs -- --pilot <road-route-direction-id> --pilot <second-route-direction-id>
npm run import:pilot -- data/pilot/verified-corridors.geojson
```

The GTFS importer expects `data/gtfs/cairo-road-transport.zip` and `data/gtfs/cairo-metro.zip`. Inspect the feed first to get IDs such as `road:<route_id>:<direction_id>`. Pass one `--pilot` flag per verified direction to publish that direction to the app. The importer reports lines by mode, stops, real and inferred shapes, and malformed records. It preserves feed provenance and only advertises a fare when verified data supplies one.

The verified GeoJSON importer expects a WGS84 `FeatureCollection` using `[longitude, latitude]` coordinates. A route is a `LineString` with `id`, `code`, `type`, `name_en`, `name_ar`, `verified: true`, `provenance`, and an optional `fare_egp_est`. A stop is a `Point` with `id`, `line_id`, `sequence`, `name_en`, `name_ar`, and optionally `safe: true` with `verified: true`. The recorded directions have IDs `recorded:<id>`. Confirm the actual roads and pickup points with the team before marking them verified. The importers seed six SIM vehicles once pilot road shapes are available.

For an Edge Function runner, set the server-side `WASAL_SIMULATOR_SECRET`, deploy `simulator`, and invoke its POST endpoint with that secret as a bearer token. Use a single 3-second caller. The local script is the filming default.

## Checks and troubleshooting

```powershell
npm run typecheck
npm run lint
npm test
npm run test:gtfs
npm run test:db
npx expo export --platform android
```

The SQL suite runs migrations and transaction scenarios in a local PostGIS engine with Supabase-compatible mock roles. With a clean local Supabase Docker stack running, point the four Supabase connection settings in `.env` at that loopback stack and run `npm run test:integration`. The test creates and removes its own fixture accounts and routes, checks Postgres Changes, and races two accepts. To race two accepts on a separate isolated test deployment, set `WASAL_TEST_DRIVER_ACCESS_TOKEN` locally and run `npm run test:concurrency -- --request <pending-request-id>` while the test driver has a fresh stationary GPS position.

- Check network access to the map style URL when street tiles fail. The app keeps the route and stop layers on a plain map with a retry control. Configure a no-cost alternate MapLibre style in `.env` if needed. A `react-native-maps` fallback requires a provider and Android build validation.
- Use Ninja 1.12 or newer if Windows fails to create a long Reanimated object path. This workspace built the APK with Ninja 1.13.2 in its local Android SDK. Clear the generated CMake caches for the affected modules before rebuilding. [Reanimated Windows build guide](https://docs.swmansion.com/react-native-reanimated/docs/guides/building-on-windows/)
- During a shift, allow precise and background GPS and look for the persistent location notification. Walk behind the selected pickup on the active direction. The app filters points farther than 400 m from the chosen shape. If a shift ends offline, location tracking stops on the phone and cleanup retries after reconnect.
- Enable pickup alerts on the rider’s trip screen, grant notification permission, and keep the visible trip service running. The app uses the server’s fresh upper ETA bound and posts the local notification once. Validate this with the screen locked on the filming device.
- For Realtime troubleshooting, confirm `vehicle_positions_latest`, `seat_requests`, and `vehicles` are in `supabase_realtime`. Check Auth sessions on both phones and the active shift. Reconnecting refetches snapshots. Airplane mode can show cached lines and stops.
- Use a provisioned operator account to reset reservations and seats between takes. [Filming walkthrough](docs/DEMO-SCRIPT.md)
