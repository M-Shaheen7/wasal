export type Coordinate = [number, number];
export type Transport = "bus" | "microbus" | "metro";
export interface Line {
  id: string;
  type: Transport;
  code: string;
  name_en: string;
  name_ar: string;
  color: string;
  fare_egp_est: number | null;
  coordinates: Coordinate[];
}
export interface Stop {
  id: string;
  name_en: string;
  name_ar: string;
  is_safe_pickup: boolean;
  coordinates: Coordinate;
  line_ids: string[];
}
export interface Network {
  lines: Line[];
  stops: Stop[];
}
export interface Vehicle {
  id: string;
  line_id: string;
  type: Exclude<Transport, "metro">;
  capacity: number;
  seats_free: number;
  is_simulated: boolean;
}
export interface Position {
  vehicle_id: string;
  longitude: number;
  latitude: number;
  heading: number | null;
  speed_mps: number | null;
  recorded_at: string;
  source: "driver" | "sim" | "crowd";
}
export interface Candidate {
  vehicle_id: string;
  line_id: string;
  pickup_id: string;
  dropoff_id: string;
  seats_free: number;
  is_simulated: boolean;
  can_request: boolean;
  is_stale: boolean;
  eta_min_s: number;
  eta_max_s: number;
  walk_m: number;
}
export interface SearchResult {
  lines: string[];
  vehicles: Candidate[];
  alternatives: string[];
}
export interface Profile {
  id: string;
  display_name: string;
  role: "rider" | "driver" | "admin";
  demo_operator: boolean;
}
export interface Shift {
  id: string;
  vehicle_id: string;
  line_id: string;
}
export type TripStatus =
  | "searching"
  | "accepted"
  | "approaching"
  | "at_pickup"
  | "onboard"
  | "completed"
  | "cancelled"
  | "expired"
  | "no_show";
export interface Trip {
  id: string;
  line_id: string;
  vehicle_id: string;
  passengers: number;
  status: TripStatus;
  expires_at: string;
  pickup_stop_id: string;
  dropoff_stop_id: string;
  eta_min_s: number | null;
  eta_max_s: number | null;
  driver_first_name: string | null;
  plate: string | null;
  rider_first_name: string | null;
  distance_m: number | null;
  route_coordinates: Coordinate[];
  pickup_alert_ready: boolean;
  reliable_eta: boolean;
  cancel_reason: string | null;
}
