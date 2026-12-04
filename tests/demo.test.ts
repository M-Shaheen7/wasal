import {
  demoDropoff,
  demoNetwork,
  demoPickup,
  demoVehicleId,
} from "../src/api/demo-data";
import {
  demoDb,
  demoPositions,
  demoRpc,
  signOutDemo,
  tickDemo,
} from "../src/api/demo";
import type { SearchResult, Trip } from "../src/api/types";
import {
  demoShareLink,
  isBrowserPublicKey,
} from "../src/features/trip/share-link";
import { currentTripPosition } from "../src/features/trip/tracking";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

const sample = {
  origin_lon: demoPickup.coordinates[0],
  origin_lat: demoPickup.coordinates[1],
  destination_lon: demoDropoff.coordinates[0],
  destination_lat: demoDropoff.coordinates[1],
  passengers: 2,
};

const matches = () => (demoRpc("search_trip", sample) as SearchResult).vehicles;
const trip = (id: string) => demoRpc("get_trip", { request_id: id }) as Trip;

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date("2026-12-01T10:00:00Z"));
  signOutDemo();
  demoRpc("ensure_profile", { name: "Test guest" });
});

afterEach(() => jest.useRealTimers());

test("books a sample vehicle, simulates pickup, and restores seats after the ride", () => {
  const vehicle = matches()[0]!;
  expect(vehicle).toMatchObject({ is_simulated: true, can_request: true });
  const id = demoRpc("request_seat", {
    ...sample,
    target_vehicle: vehicle.vehicle_id,
  }) as string;
  expect(demoRpc("active_rider_trip")).toBe(id);
  expect(trip(id).status).toBe("searching");
  expect(() =>
    demoRpc("request_seat", { ...sample, target_vehicle: vehicle.vehicle_id }),
  ).toThrow("REQUEST_UNAVAILABLE");

  jest.advanceTimersByTime(3000);
  tickDemo();
  expect(trip(id).status).toBe("accepted");
  expect(matches()[0]?.seats_free).toBe(vehicle.seats_free - 2);
  const pickupDistance = trip(id).distance_m ?? 0;
  expect(pickupDistance).toBeGreaterThan(0);
  const position = currentTripPosition(
    demoPositions(),
    vehicle.vehicle_id,
    Date.now(),
  );
  const link = demoShareLink(
    trip(id),
    demoNetwork.lines[0]!,
    demoPickup,
    demoDropoff,
    position,
    "ar",
  );
  const payload = JSON.parse(
    new URLSearchParams(new URL(link).hash.slice(1)).get("demo")!,
  );
  expect(payload).toEqual({
    status: "accepted",
    line: "M1",
    pickup: expect.objectContaining({ point: demoPickup.coordinates }),
    dropoff: expect.objectContaining({ point: demoDropoff.coordinates }),
    route: expect.any(Array),
    position: [position?.longitude, position?.latitude],
    started_at: Date.now(),
    expires_at: Date.now() + 300_000,
  });
  expect(
    currentTripPosition([position!], vehicle.vehicle_id, Date.now() + 90_000),
  ).toBeUndefined();
  jest.advanceTimersByTime(7000);
  tickDemo();
  expect(trip(id).status).toBe("approaching");
  expect(trip(id).distance_m).toBeLessThan(pickupDistance);
  jest.advanceTimersByTime(8000);
  tickDemo();
  expect(trip(id)).toMatchObject({ status: "at_pickup", eta_max_s: 0 });
  demoRpc("advance_trip", { request_id: id, to_status: "onboard" });
  demoRpc("advance_trip", { request_id: id, to_status: "completed" });
  expect(trip(id).status).toBe("completed");
  expect(demoRpc("active_rider_trip")).toBeNull();
  expect(matches()[0]?.seats_free).toBe(vehicle.seats_free);
});

test("shares Rider requests and seat counts with the local practice shift", () => {
  expect(matches().some(({ vehicle_id }) => vehicle_id === demoVehicleId)).toBe(
    false,
  );
  demoRpc("start_shift", {
    target_vehicle: demoVehicleId,
    target_line: demoPickup.line_ids[0],
    free_seats: 4,
  });
  expect(
    demoPositions().find(({ vehicle_id }) => vehicle_id === demoVehicleId),
  ).toMatchObject({ source: "sim", speed_mps: 0 });
  expect(demoRpc("driver_inbox")).toEqual([
    expect.objectContaining({ status: "searching" }),
  ]);
  expect(demoRpc("trigger_sos")).toMatchObject({
    nearest_safe_stop_id: demoPickup.id,
  });
  expect(demoDb.getState().incidents).toHaveLength(1);

  const id = demoRpc("request_seat", {
    ...sample,
    target_vehicle: demoVehicleId,
  }) as string;
  expect(demoRpc("driver_inbox")).toContainEqual(
    expect.objectContaining({ id }),
  );
  demoRpc("accept_request", { request_id: id });
  expect(matches()[0]?.seats_free).toBe(2);
  expect(() => demoRpc("accept_request", { request_id: id })).toThrow(
    "REQUEST_CLOSED",
  );
  demoRpc("end_shift");
  expect(trip(id)).toMatchObject({
    status: "cancelled",
    cancel_reason: "shift_ended",
  });
  expect(demoRpc("active_rider_trip")).toBeNull();
  expect(() => demoRpc("trigger_sos")).toThrow("NOT_YOUR_SHIFT");

  demoRpc("demo_reset");
  expect(demoDb.getState()).toMatchObject({
    profile: { display_name: "Test guest" },
    trips: [],
    incidents: [],
    shift: null,
  });
  expect(demoRpc("driver_vehicles")).toEqual([
    expect.objectContaining({ seats_free: 5 }),
  ]);
});

test("publishes browser keys and rejects server-only credentials", () => {
  const encode = (role: string) =>
    Buffer.from(JSON.stringify({ role })).toString("base64url");
  expect(isBrowserPublicKey("sb_publishable_sample")).toBe(true);
  expect(isBrowserPublicKey(`header.${encode("anon")}.signature`)).toBe(true);
  expect(isBrowserPublicKey(`header.${encode("service_role")}.signature`)).toBe(
    false,
  );
  expect(isBrowserPublicKey("sb_secret_sample")).toBe(false);
});
