import type { Position, TripStatus } from "../../api/types";
import { ageSeconds } from "../../lib/geo";

type ActiveTripStatus =
  "searching" | "accepted" | "approaching" | "at_pickup" | "onboard";

export function isTrackingTrip(
  status: TripStatus | undefined,
): status is ActiveTripStatus {
  return (
    status === "searching" ||
    status === "accepted" ||
    status === "approaching" ||
    status === "at_pickup" ||
    status === "onboard"
  );
}

export function currentTripPosition(
  positions: Position[] | undefined,
  vehicleId: string | undefined,
  now: number,
) {
  return positions?.find(
    (position) =>
      position.vehicle_id === vehicleId &&
      Number.isFinite(Date.parse(position.recorded_at)) &&
      ageSeconds(position.recorded_at, now) < 90,
  );
}
