import { existsSync } from "node:fs";
import { parseArgs } from "node:util";
import { importLines } from "./database.ts";
import { readFeed } from "./gtfs.ts";

const { values } = parseArgs({
  options: {
    road: { type: "string", default: "data/gtfs/cairo-road-transport.zip" },
    metro: { type: "string", default: "data/gtfs/cairo-metro.zip" },
    pilot: { type: "string", multiple: true },
    inspect: { type: "boolean" },
  },
});
const feeds = [
  { path: values.road, type: "road" },
  { path: values.metro, type: "metro" },
] as const;
const missing = feeds.filter((feed) => !existsSync(feed.path));
if (missing.length) {
  console.error(
    `Team GTFS input missing: ${missing.map(({ path }) => path).join(", ")}`,
  );
  process.exitCode = 1;
} else {
  const pilots = new Set(values.pilot);
  const parsed = feeds.map((feed) => readFeed(feed.path, feed.type, pilots));
  const lines = parsed.flatMap((feed) => feed.lines);
  const errors = parsed.flatMap((feed) => feed.errors);
  const unknownPilot = [...pilots].filter(
    (id) => !lines.some((line) => line.externalId === id),
  );
  if (unknownPilot.length)
    throw new Error(`Unknown pilot data IDs: ${unknownPilot.join(", ")}`);
  const summary = {
    lines: Object.fromEntries(
      ["microbus", "bus", "metro"].map((type) => [
        type,
        lines.filter((line) => line.type === type).length,
      ]),
    ),
    stopIds: new Set(
      lines.flatMap((line) => line.stops.map((stop) => stop.externalId)),
    ).size,
    shapes: lines.length,
    inferredShapes: parsed.reduce(
      (count, item) => count + item.inferredShapes,
      0,
    ),
    missingShapes: parsed.reduce(
      (count, item) => count + item.missingShapes,
      0,
    ),
    errors,
  };
  if (values.inspect)
    console.table(
      lines.map(({ externalId, english, code, type }) => ({
        externalId,
        english,
        code,
        type,
      })),
    );
  const written = values.inspect ? {} : await importLines(lines);
  console.log(JSON.stringify({ ...summary, ...written }, null, 2));
}
