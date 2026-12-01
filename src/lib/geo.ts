import type { Coordinate } from "../api/types";

export function distanceMetres(a: Coordinate, b: Coordinate) {
  const rad = Math.PI / 180;
  const latitude = (b[1] - a[1]) * rad;
  const longitude = (b[0] - a[0]) * rad;
  const chord =
    Math.sin(latitude / 2) ** 2 +
    Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(longitude / 2) ** 2;
  return 12_742_000 * Math.asin(Math.sqrt(Math.min(1, chord)));
}

export function walkMinutes(metres: number) {
  return Math.max(1, Math.ceil(metres / 72));
}

export function secondsUntil(isoTime: string, now: number) {
  return Math.max(0, Math.ceil((Date.parse(isoTime) - now) / 1000));
}

export function ageSeconds(isoTime: string, now: number) {
  return Math.max(0, Math.floor((now - Date.parse(isoTime)) / 1000));
}

export function interpolate(
  a: Coordinate,
  b: Coordinate,
  progress: number,
): Coordinate {
  return [a[0] + (b[0] - a[0]) * progress, a[1] + (b[1] - a[1]) * progress];
}

export function normalizedName(value: string) {
  return value
    .trim()
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u064b-\u065f\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي");
}
