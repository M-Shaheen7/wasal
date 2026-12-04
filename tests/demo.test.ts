import { demoDropoff, demoPickup, demoVehicleId } from "../src/api/demo-data";
import {
  demoDb,
  demoPositions,
  demoRpc,
  signOutDemo,
  tickDemo,
} from "../src/api/demo";
import type { SearchResult, Trip } from "../src/api/types";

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
  jest.advanceTimersByTime(9000);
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

  demoRpc("demo_reset");
  expect(demoDb.getState()).toMatchObject({
    profile: { display_name: "Test guest" },
    trips: [],
    shift: null,
  });
  expect(demoRpc("driver_vehicles")).toEqual([
    expect.objectContaining({ seats_free: 5 }),
  ]);
});
