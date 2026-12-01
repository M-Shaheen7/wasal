import {
  ageSeconds,
  distanceMetres,
  interpolate,
  normalizedName,
  secondsUntil,
  walkMinutes,
} from "../src/lib/geo";

test("calculates a geodesic distance and walking estimate", () => {
  expect(distanceMetres([31.24, 30.05], [31.24, 30.051])).toBeCloseTo(
    111.195,
    2,
  );
  expect(walkMinutes(140)).toBe(2);
  expect(walkMinutes(0)).toBe(1);
});

test("interpolates coordinates and clamps timers at zero", () => {
  expect(interpolate([30, 30], [32, 34], 0.5)).toEqual([31, 32]);
  const start = "2026-12-01T10:00:00Z";
  const now = Date.parse(start);
  expect(secondsUntil(start, now - 1800)).toBe(2);
  expect(secondsUntil(start, now + 1000)).toBe(0);
  expect(ageSeconds(start, now + 10001)).toBe(10);
});

test("normalizes Arabic diacritics and Latin case for local stop search", () => {
  expect(normalizedName(" الدُّقي ")).toBe("الدقي");
  expect(normalizedName(" DOKKI ")).toBe("dokki");
});
