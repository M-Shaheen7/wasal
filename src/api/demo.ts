import AsyncStorage from "@react-native-async-storage/async-storage";
import { createStore } from "zustand/vanilla";
import { createJSONStorage, persist } from "zustand/middleware";
import { distanceMetres, interpolate } from "../lib/geo";
import {
  demoAccountId,
  demoDropoff,
  demoFleet,
  demoNetwork,
  demoPickup,
  demoRouteStops,
  demoVehicleId,
} from "./demo-data";
import type {
  Candidate,
  Coordinate,
  Position,
  Profile,
  SearchResult,
  Shift,
  Trip,
  TripStatus,
} from "./types";

type DemoTrip = Trip & {
  localRider: boolean;
  shiftId: string | null;
  createdAt: number;
  acceptedAt: number | null;
};

interface DemoState {
  profile: Profile | null;
  fleet: typeof demoFleet;
  shift: Shift | null;
  trips: DemoTrip[];
  nextId: number;
}

const initialScenario = {
  fleet: demoFleet,
  shift: null,
  trips: [],
} satisfies Partial<DemoState>;

export const demoDb = createStore<DemoState>()(
  persist<DemoState>(() => ({ ...initialScenario, profile: null, nextId: 1 }), {
    name: "wasal-demo-v1",
    storage: createJSONStorage(() => AsyncStorage),
    skipHydration: true,
  }),
);

const requestLifetime = 120_000;
const reserved = (status: TripStatus) =>
  status === "accepted" ||
  status === "approaching" ||
  status === "at_pickup" ||
  status === "onboard";
const isOpen = (trip: Trip) =>
  trip.status === "searching" || reserved(trip.status);
const activeTrip = (state: DemoState) =>
  state.trips.find((trip) => trip.localRider && isOpen(trip));

export function signOutDemo() {
  demoDb.setState({ ...initialScenario, profile: null });
}

function changeSeats(state: DemoState, vehicleId: string, delta: number) {
  const held = state.trips
    .filter((trip) => trip.vehicle_id === vehicleId && reserved(trip.status))
    .reduce((total, trip) => total + trip.passengers, 0);
  return state.fleet.map((vehicle) =>
    vehicle.id === vehicleId
      ? {
          ...vehicle,
          seats_free: Math.max(
            0,
            Math.min(vehicle.capacity - held, vehicle.seats_free + delta),
          ),
        }
      : vehicle,
  );
}

function setTrip(
  state: DemoState,
  trip: DemoTrip,
  status: TripStatus,
  now: number,
  reason: string | null = null,
) {
  const updated = {
    ...trip,
    status,
    ...(status === "at_pickup" ? { eta_min_s: 0, eta_max_s: 0 } : {}),
    cancel_reason: reason,
    acceptedAt: status === "accepted" ? now : trip.acceptedAt,
  };
  const next = {
    ...state,
    trips: state.trips.map((entry) => (entry.id === trip.id ? updated : entry)),
  };
  const delta =
    (Number(reserved(trip.status)) - Number(reserved(status))) *
    trip.passengers;
  if (delta) next.fleet = changeSeats(next, trip.vehicle_id, delta);
  return next;
}

export function tickDemo(now = Date.now()) {
  const state = demoDb.getState();
  let next = state;
  for (const trip of state.trips.filter(isOpen)) {
    if (trip.status === "searching") {
      if (Date.parse(trip.expires_at) <= now) {
        next = setTrip(next, trip, "expired", now);
      } else if (
        trip.vehicle_id !== demoVehicleId &&
        now - trip.createdAt >= 2500
      ) {
        const vehicle = next.fleet.find(({ id }) => id === trip.vehicle_id);
        next = setTrip(
          next,
          trip,
          vehicle && vehicle.seats_free >= trip.passengers
            ? "accepted"
            : "expired",
          now,
        );
      }
    } else if (trip.acceptedAt !== null) {
      const elapsed = now - trip.acceptedAt;
      if (
        (trip.status === "accepted" || trip.status === "approaching") &&
        elapsed >= 9000
      )
        next = setTrip(next, trip, "at_pickup", now);
      else if (trip.status === "accepted" && elapsed >= 4000)
        next = setTrip(next, trip, "approaching", now);
    }
  }
  if (next !== state) demoDb.setState(next);
}

export function demoPositions(now = Date.now()): Position[] {
  const { fleet, trips, shift } = demoDb.getState();
  return fleet
    .filter(({ id }) => id !== demoVehicleId || shift)
    .map((vehicle, index) => {
      const line = demoNetwork.lines.find(({ id }) => id === vehicle.line_id)!;
      const approaching = trips.find(
        (trip) => trip.vehicle_id === vehicle.id && reserved(trip.status),
      );
      const pickup = demoNetwork.stops.find(
        ({ id }) => id === approaching?.pickup_stop_id,
      );
      const time = (now / 25_000 + index * 2) % (line.coordinates.length - 1);
      const segment = Math.floor(time);
      const moving = interpolate(
        line.coordinates[segment]!,
        line.coordinates[segment + 1]!,
        time - segment,
      );
      const [longitude, latitude] =
        pickup?.coordinates ??
        (vehicle.id === demoVehicleId ? demoPickup.coordinates : moving);
      return {
        vehicle_id: vehicle.id,
        longitude,
        latitude,
        heading: null,
        speed_mps: vehicle.id === demoVehicleId || pickup ? 0 : 7,
        recorded_at: new Date(now).toISOString(),
        source: "sim",
      };
    });
}

function searchDemo(
  { fleet, shift }: DemoState,
  args: Record<string, unknown>,
): SearchResult {
  const origin: Coordinate = [Number(args.origin_lon), Number(args.origin_lat)];
  const destination: Coordinate = [
    Number(args.destination_lon),
    Number(args.destination_lat),
  ];
  const passengers = Number(args.passengers);
  const lines: string[] = [];
  const vehicles: Candidate[] = [];
  for (const [lineId, stopIds] of Object.entries(demoRouteStops)) {
    const stops = stopIds.map((id) =>
      demoNetwork.stops.find((stop) => stop.id === id)!,
    );
    const closest = (point: Coordinate) =>
      stops.reduce((best, stop) =>
        distanceMetres(point, stop.coordinates) <
        distanceMetres(point, best.coordinates)
          ? stop
          : best,
      );
    const pickup = closest(origin);
    const dropoff = closest(destination);
    const walk = distanceMetres(origin, pickup.coordinates);
    if (
      !(
        walk <= 800 && distanceMetres(destination, dropoff.coordinates) <= 800
      ) ||
      stops.indexOf(pickup) >= stops.indexOf(dropoff)
    )
      continue;
    lines.push(lineId);
    for (const vehicle of fleet.filter(
      (vehicle) => vehicle.line_id === lineId,
    )) {
      if (vehicle.id === demoVehicleId && !shift) continue;
      vehicles.push({
        vehicle_id: vehicle.id,
        line_id: lineId,
        pickup_id: pickup.id,
        dropoff_id: dropoff.id,
        seats_free: vehicle.seats_free,
        is_simulated: true,
        can_request:
          Number.isInteger(passengers) &&
          passengers > 0 &&
          vehicle.seats_free >= passengers,
        is_stale: false,
        eta_min_s: vehicle.id === demoVehicleId ? 60 : 120,
        eta_max_s: vehicle.id === demoVehicleId ? 120 : 240,
        walk_m: walk,
      });
    }
  }
  return { lines, vehicles, alternatives: [] };
}

function addRequest(
  state: DemoState,
  candidate: Pick<
    Candidate,
    | "vehicle_id"
    | "line_id"
    | "pickup_id"
    | "dropoff_id"
    | "eta_min_s"
    | "eta_max_s"
  >,
  passengers: number,
  now: number,
  localRider: boolean,
) {
  const trip: DemoTrip = {
    id: `demo-trip-${state.nextId}`,
    vehicle_id: candidate.vehicle_id,
    line_id: candidate.line_id,
    pickup_stop_id: candidate.pickup_id,
    dropoff_stop_id: candidate.dropoff_id,
    status: "searching",
    passengers,
    expires_at: new Date(now + requestLifetime).toISOString(),
    eta_min_s: candidate.eta_min_s,
    eta_max_s: candidate.eta_max_s,
    driver_first_name:
      candidate.vehicle_id === demoVehicleId ? "Youssef · يوسف" : "Mona · منى",
    plate: candidate.vehicle_id === demoVehicleId ? "SIM M1" : "SIM 24",
    rider_first_name: localRider
      ? (state.profile?.display_name ?? null)
      : "Nour · نور",
    distance_m: 350,
    route_coordinates: demoNetwork.lines.find(
      ({ id }) => id === candidate.line_id,
    )!.coordinates,
    pickup_alert_ready: false,
    reliable_eta: true,
    cancel_reason: null,
    localRider,
    shiftId:
      candidate.vehicle_id === demoVehicleId ? (state.shift?.id ?? null) : null,
    createdAt: now,
    acceptedAt: null,
  };
  demoDb.setState({
    ...state,
    trips: [...state.trips, trip],
    nextId: state.nextId + 1,
  });
  return trip.id;
}

export function demoRpc(name: string, args: Record<string, unknown> = {}) {
  const now = Date.now();
  const state = demoDb.getState();
  const trip = state.trips.find(({ id }) => id === args.request_id);
  const vehicle = state.fleet.find(({ id }) => id === demoVehicleId)!;

  switch (name) {
    case "ensure_profile": {
      const profile: Profile = {
        id: demoAccountId,
        display_name: String(args.name),
        role: "rider",
        demo_operator: true,
      };
      demoDb.setState({ profile });
      return profile;
    }
    case "map_network":
      return demoNetwork;
    case "search_trip":
      return searchDemo(state, args);
    case "active_rider_trip":
      return activeTrip(state)?.id ?? null;
    case "get_trip":
      return trip && trip.acceptedAt === null
        ? { ...trip, driver_first_name: null, plate: null }
        : (trip ?? null);
    case "driver_vehicles":
      return [vehicle];
    case "driver_inbox":
      return state.shift
        ? state.trips.filter((entry) => entry.shiftId === state.shift?.id)
        : [];
    case "request_seat": {
      const candidate = searchDemo(state, args).vehicles.find(
        ({ vehicle_id }) => vehicle_id === args.target_vehicle,
      );
      if (!candidate?.can_request || activeTrip(state))
        throw new Error("REQUEST_UNAVAILABLE");
      return addRequest(state, candidate, Number(args.passengers), now, true);
    }
    case "start_shift": {
      if (state.shift) return state.shift;
      if (
        args.target_vehicle !== vehicle.id ||
        args.target_line !== vehicle.line_id
      )
        throw new Error("NOT_YOUR_VEHICLE");
      const shift = {
        id: `demo-shift-${state.nextId}`,
        vehicle_id: vehicle.id,
        line_id: vehicle.line_id,
      };
      const fleet = changeSeats(
        state,
        vehicle.id,
        Number(args.free_seats) - vehicle.seats_free,
      );
      const next = { ...state, shift, fleet };
      addRequest(
        next,
        {
          vehicle_id: vehicle.id,
          line_id: vehicle.line_id,
          pickup_id: demoPickup.id,
          dropoff_id: demoDropoff.id,
          eta_min_s: 60,
          eta_max_s: 120,
        },
        1,
        now,
        false,
      );
      return shift;
    }
    case "end_shift": {
      let next = state;
      for (const entry of state.trips) {
        if (entry.vehicle_id === vehicle.id && isOpen(entry))
          next = setTrip(next, entry, "cancelled", now, "shift_ended");
      }
      demoDb.setState({ ...next, shift: null });
      return;
    }
    case "update_seats":
      if (!state.shift) throw new Error("NOT_YOUR_SHIFT");
      demoDb.setState({
        fleet: changeSeats(state, vehicle.id, Number(args.delta)),
      });
      return;
    case "accept_request":
    case "skip_request":
      if (
        !trip ||
        !state.shift ||
        trip.shiftId !== state.shift.id ||
        trip.status !== "searching" ||
        Date.parse(trip.expires_at) <= now
      )
        throw new Error("REQUEST_CLOSED");
      if (name === "accept_request" && vehicle.seats_free < trip.passengers)
        throw new Error("NO_SEATS");
      demoDb.setState(
        setTrip(
          state,
          trip,
          name === "accept_request" ? "accepted" : "expired",
          now,
        ),
      );
      return;
    case "advance_trip": {
      const status = args.to_status;
      if (!trip) throw new Error("REQUEST_CLOSED");
      if (trip.status === status) return;
      if (
        (status === "onboard" && trip.status === "at_pickup") ||
        (status === "completed" && trip.status === "onboard") ||
        (status === "cancelled" &&
          trip.localRider &&
          isOpen(trip) &&
          trip.status !== "onboard")
      ) {
        demoDb.setState(
          setTrip(
            state,
            trip,
            status,
            now,
            status === "cancelled" ? `rider_${args.reason}` : null,
          ),
        );
        return;
      }
      throw new Error("INVALID_TRANSITION");
    }
    case "demo_reset":
      demoDb.setState(initialScenario);
      return;
    default:
      throw new Error(`Unsupported demo operation: ${name}`);
  }
}
