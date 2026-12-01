import AdmZip from "adm-zip";
import { parse } from "csv-parse/sync";
import type { Transport } from "../src/api/types.ts";
import { cairoPoint, type ImportLine, type ImportStop } from "./database.ts";

type Row = Record<string, string>;
type Table = Row[];

function readTable(archive: AdmZip, file: string, optional = false): Table {
  const entry = archive
    .getEntries()
    .find(({ entryName }) => entryName.split("/").at(-1) === file);
  if (!entry && !optional) throw new Error(`Missing GTFS file: ${file}`);
  return entry
    ? (parse(entry.getData(), {
        columns: true,
        bom: true,
        skip_empty_lines: true,
        relax_column_count: false,
      }) as Table)
    : [];
}

function group(rows: Table, key: string) {
  const grouped = new Map<string, Table>();
  for (const item of rows) {
    const id = item[key];
    if (!id) continue;
    const entries = grouped.get(id) ?? [];
    entries.push(item);
    grouped.set(id, entries);
  }
  return grouped;
}

function transitType(
  route: Row,
  agencyName: string,
  feed: string,
): Transport | null {
  const routeType = Number(route.route_type);
  const hints = [agencyName, route.route_desc, route.route_long_name].join(" ");
  if (feed === "metro" || routeType === 1 || routeType === 401) return "metro";
  if (
    routeType === 715 ||
    /micro\s?bus|mini\s?bus|informal|ميكروباص|ميكروبوس/i.test(hints)
  )
    return "microbus";
  return routeType === 3 || (routeType >= 700 && routeType <= 799)
    ? "bus"
    : null;
}

function nameFor(
  id: string,
  row: Row | undefined,
  column: string,
  translations: Map<string, string>,
) {
  const original = row?.[column] || id;
  return {
    english:
      row?.[`${column}_en`] ||
      translations.get(`en:${column}:${id}`) ||
      original,
    arabic:
      row?.[`${column}_ar`] ||
      translations.get(`ar:${column}:${id}`) ||
      original,
  };
}

export function readFeed(
  path: string | Buffer,
  feed: "road" | "metro",
  pilots: ReadonlySet<string>,
) {
  const archive = new AdmZip(path);
  const routes = readTable(archive, "routes.txt");
  const agencies = new Map(
    readTable(archive, "agency.txt", true).map((agency) => [
      agency.agency_id,
      agency.agency_name ?? "",
    ]),
  );
  const trips = group(readTable(archive, "trips.txt"), "route_id");
  const rawStops = new Map(
    readTable(archive, "stops.txt").map((stop) => [stop.stop_id, stop]),
  );
  const translations = new Map(
    readTable(archive, "translations.txt", true)
      .filter((row) => row.record_id && row.translation)
      .map((row) => [
        `${row.language?.split("-")[0]}:${row.field_name}:${row.record_id}`,
        row.translation as string,
      ]),
  );
  const stopTimes = group(readTable(archive, "stop_times.txt"), "trip_id");
  const shapes = group(readTable(archive, "shapes.txt", true), "shape_id");
  const frequencies = group(
    readTable(archive, "frequencies.txt", true),
    "trip_id",
  );
  const lines: ImportLine[] = [];
  const errors: string[] = [];
  let inferredShapes = 0;
  let missingShapes = 0;

  for (const [index, route] of routes.entries()) {
    const id = route.route_id;
    if (!id) {
      errors.push(`Route ${index + 1} has no route_id`);
      continue;
    }
    const type = transitType(
      route,
      agencies.get(route.agency_id) ?? agencies.get(undefined) ?? "",
      feed,
    );
    if (!type) continue;
    const patterns = new Map<
      string,
      Map<string, { trips: Row[]; ordered: Table }>
    >();
    for (const trip of trips.get(id) ?? []) {
      const ordered = [...(stopTimes.get(trip.trip_id ?? "") ?? [])].sort(
        (a, b) => Number(a.stop_sequence) - Number(b.stop_sequence),
      );
      if (ordered.length < 2) continue;
      const direction =
        trip.direction_id ||
        (String(ordered[0]?.stop_id).localeCompare(
          String(ordered.at(-1)?.stop_id),
        ) < 0
          ? "0"
          : "1");
      const signature = JSON.stringify(ordered.map((row) => row.stop_id));
      const variants =
        patterns.get(direction) ??
        new Map<string, { trips: Row[]; ordered: Table }>();
      const pattern = variants.get(signature) ?? { trips: [], ordered };
      pattern.trips.push(trip);
      variants.set(signature, pattern);
      patterns.set(direction, variants);
    }
    if (!patterns.size) {
      errors.push(`No usable stop sequence for ${feed}:${id}`);
      missingShapes++;
    }
    for (const [direction, variants] of patterns) {
      const winner = [...variants.entries()].sort(
        (a, b) =>
          b[1].trips.length - a[1].trips.length || a[0].localeCompare(b[0]),
      )[0]?.[1];
      if (!winner) continue;
      const externalId = `${feed}:${id}:${direction}`;
      try {
        const stops = winner.ordered.map((time): ImportStop => {
          const stopId = time.stop_id;
          const row = stopId ? rawStops.get(stopId) : undefined;
          if (!row || !stopId)
            throw new Error(`Unknown stop ${stopId ?? "(blank)"}`);
          return {
            externalId: `${feed}:${stopId}`,
            ...nameFor(stopId, row, "stop_name", translations),
            point: cairoPoint(row.stop_lon, row.stop_lat),
            safe: false,
          };
        });
        const availableShapes = winner.trips
          .map((trip) => shapes.get(trip.shape_id ?? ""))
          .filter((shape): shape is Table =>
            Boolean(shape && shape.length > 1),
          );
        const shapePoints = availableShapes[0];
        let path = stops.map(({ point }) => point);
        if (shapePoints) {
          path = [...shapePoints]
            .sort(
              (a, b) =>
                Number(a.shape_pt_sequence) - Number(b.shape_pt_sequence),
            )
            .map((row) => cairoPoint(row.shape_pt_lon, row.shape_pt_lat));
        } else inferredShapes++;
        if (
          !path.some(
            (point) => point[0] !== path[0]?.[0] || point[1] !== path[0]?.[1],
          )
        ) {
          throw new Error("Shape has no length");
        }
        const originalCode = route.route_short_name?.trim();
        const code =
          originalCode && /^[A-Z0-9][A-Z0-9 _/-]*$/i.test(originalCode)
            ? type === "metro" && /^[0-9]+$/.test(originalCode)
              ? `M${originalCode}`
              : originalCode
            : `${type === "microbus" ? "R" : type === "bus" ? "B" : "M"}${index + 1}`;
        const headways = winner.trips
          .flatMap((trip) =>
            (frequencies.get(trip.trip_id ?? "") ?? [])
              .map(({ headway_secs }) => Number(headway_secs))
              .filter((value) => Number.isSafeInteger(value) && value > 0),
          )
          .sort((a, b) => a - b);
        lines.push({
          externalId,
          code,
          type,
          ...nameFor(
            id,
            {
              ...route,
              route_long_name: route.route_long_name || originalCode || id,
            },
            "route_long_name",
            translations,
          ),
          provenance: `Team-provided Cairo ${feed} GTFS: ${id}, direction ${direction}`,
          source: "gtfs",
          pilot: pilots.has(externalId),
          headway: headways[Math.floor(headways.length / 2)],
          path,
          stops,
        });
      } catch (error) {
        errors.push(
          `${externalId}: ${error instanceof Error ? error.message : "Invalid route"}`,
        );
        missingShapes++;
      }
    }
  }
  return { lines, errors, inferredShapes, missingShapes };
}
