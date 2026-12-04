import type { Coordinate, Line, Position, Stop, Trip } from "../../api/types";

const viewerUrl =
  process.env.EXPO_PUBLIC_TRIP_SHARE_URL ||
  "https://m-shaheen7.github.io/wasal/share/";

export function demoShareLink(
  trip: Trip,
  line: Line,
  pickup: Stop,
  dropoff: Stop,
  position: Position | undefined,
  language: "ar" | "en",
  now = Date.now(),
) {
  const stop = ({ name_en, name_ar, coordinates }: Stop) => ({
    name_en,
    name_ar,
    point: coordinates,
  });
  const point: Coordinate | null = position
    ? [position.longitude, position.latitude]
    : null;
  const preview = {
    status: trip.status,
    line: line.code,
    pickup: stop(pickup),
    dropoff: stop(dropoff),
    route: trip.route_coordinates,
    position: point,
    started_at: now,
    expires_at: now + 5 * 60_000,
  };
  return `${viewerUrl}#lang=${language}&demo=${encodeURIComponent(JSON.stringify(preview))}`;
}

export function isBrowserPublicKey(key: string) {
  if (/^sb_publishable_[\w-]+$/.test(key)) return true;
  const payload = key.split(".")[1];
  if (!payload || !/^[\w-]+$/.test(payload)) return false;
  const alphabet =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  let bytes = "";
  let bits = 0;
  let value = 0;
  for (const char of payload) {
    value = (value << 6) | alphabet.indexOf(char);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes += String.fromCharCode((value >> bits) & 255);
    }
  }
  try {
    return JSON.parse(bytes).role === "anon";
  } catch {
    return false;
  }
}

export function liveShareLink(
  service: string,
  key: string,
  token: string,
  language: "ar" | "en",
) {
  return `${viewerUrl}#lang=${language}&service=${encodeURIComponent(service)}&key=${encodeURIComponent(key)}&token=${encodeURIComponent(token)}`;
}
