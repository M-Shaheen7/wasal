import { readFile } from "node:fs/promises";
import type { FeatureCollection } from "geojson";
import {
  cairoPoint,
  importLines,
  type ImportLine,
  type ImportStop,
} from "./database.ts";

const file = process.argv[2];
if (!file) throw new Error("Provide the team-reviewed GeoJSON file");
const collection = JSON.parse(
  await readFile(file, "utf8"),
) as FeatureCollection;
if (
  collection.type !== "FeatureCollection" ||
  !Array.isArray(collection.features)
) {
  throw new Error("Expected a GeoJSON FeatureCollection");
}

function text(value: unknown, property: string) {
  if (typeof value !== "string" || !value.trim())
    throw new Error(`Missing property: ${property}`);
  return value.trim();
}

const lines = new Map<string, ImportLine>();
const stops = new Map<string, Map<number, ImportStop>>();
for (const feature of collection.features) {
  const props = feature.properties ?? {};
  const english = text(props.name_en, "name_en");
  const arabic = text(props.name_ar, "name_ar");
  if (feature.geometry.type === "LineString") {
    const id = text(props.id, "id");
    const code = text(props.code, "code");
    if (lines.has(id) || !/^[A-Z0-9][A-Z0-9 _/-]*$/i.test(code))
      throw new Error(`Invalid or duplicated route ${id}`);
    const type = props.type;
    if (type !== "microbus" && type !== "bus" && type !== "metro")
      throw new Error(`Invalid route type ${id}`);
    if (props.verified !== true)
      throw new Error(`Verification required for ${id}`);
    const provenance = text(props.provenance, "provenance");
    const path = feature.geometry.coordinates.map(([lng, lat]) =>
      cairoPoint(lng, lat),
    );
    if (
      path.length < 2 ||
      !path.some((p) => p[0] !== path[0]?.[0] || p[1] !== path[0]?.[1])
    ) {
      throw new Error(`Line ${id} needs a nonzero shape`);
    }
    const fare: unknown = props.fare_egp_est;
    if (
      fare !== undefined &&
      (typeof fare !== "number" || !Number.isFinite(fare) || fare < 0)
    )
      throw new Error(`Invalid fare for ${id}`);
    lines.set(id, {
      externalId: `recorded:${id}`,
      code,
      type,
      english,
      arabic,
      path,
      source: "recorded",
      provenance,
      pilot: true,
      stops: [],
      fare: typeof fare === "number" ? fare : undefined,
    });
  } else if (feature.geometry.type === "Point") {
    const lineId = text(props.line_id, "line_id");
    const id = text(props.id, "id");
    const sequence: unknown = props.sequence;
    const [lng, lat] = feature.geometry.coordinates;
    const routeStops = stops.get(lineId) ?? new Map<number, ImportStop>();
    if (
      typeof sequence !== "number" ||
      !Number.isSafeInteger(sequence) ||
      sequence < 0 ||
      routeStops.has(sequence)
    ) {
      throw new Error(`Invalid or duplicated stop sequence on ${lineId}`);
    }
    if (props.safe === true && props.verified !== true)
      throw new Error(`Safe stop ${id} must be verified`);
    routeStops.set(sequence, {
      externalId: `recorded:${id}`,
      english,
      arabic,
      safe: props.safe === true,
      point: cairoPoint(lng, lat),
    });
    stops.set(lineId, routeStops);
  } else throw new Error("Use LineString routes and Point stops");
}
for (const id of stops.keys())
  if (!lines.has(id))
    throw new Error(`Unknown route referenced by stop: ${id}`);
for (const [id, line] of lines) {
  const route = [...(stops.get(id) ?? new Map<number, ImportStop>())]
    .sort(([a], [b]) => a - b)
    .map(([, stop]) => stop);
  if (route.length < 2)
    throw new Error(`Need at least two stops on route ${id}`);
  line.stops = route;
}
if (!lines.size) throw new Error("No verified pilot lines supplied");
console.log({ lines: lines.size, ...(await importLines([...lines.values()])) });
