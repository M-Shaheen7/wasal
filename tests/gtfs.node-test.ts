import { strict as assert } from "node:assert";
import { test } from "node:test";
import AdmZip from "adm-zip";
import { readFeed } from "../scripts/gtfs.ts";

test("GTFS selects the common direction pattern, derives shape, and keeps translations", () => {
  const zip = new AdmZip();
  const add = (name: string, contents: string) =>
    zip.addFile(`feed/${name}.txt`, Buffer.from(contents));
  add(
    "routes",
    "route_id,route_type,route_short_name,route_long_name,route_desc\nr,3,R9,Test route,Microbus\n",
  );
  add("trips", "route_id,trip_id,direction_id\nr,a,0\nr,b,0\nr,c,0\nr,d,1\n");
  add(
    "stops",
    "stop_id,stop_name,stop_lat,stop_lon\np,Test Pickup,30.05,31.22\nq,Test Drop-off,30.05,31.24\nz,Test Alternative,30.05,31.25\n",
  );
  add(
    "stop_times",
    "trip_id,stop_id,stop_sequence\na,p,1\na,q,2\nb,p,1\nb,q,2\nc,p,1\nc,z,2\nd,q,1\nd,p,2\n",
  );
  add(
    "translations",
    "field_name,language,translation,record_id\nstop_name,ar,محطة اختبار,p\n",
  );
  const parsed = readFeed(zip.toBuffer(), "road", new Set(["road:r:0"]));
  assert.equal(parsed.errors.length, 0);
  assert.equal(parsed.lines.length, 2);
  assert.equal(parsed.inferredShapes, 2);
  const outbound = parsed.lines.find(
    ({ externalId }) => externalId === "road:r:0",
  );
  assert.ok(outbound?.pilot);
  assert.equal(outbound.type, "microbus");
  assert.deepEqual(
    outbound.stops.map(({ externalId }) => externalId),
    ["road:p", "road:q"],
  );
  assert.deepEqual(outbound.path, [
    [31.22, 30.05],
    [31.24, 30.05],
  ]);
  assert.equal(outbound.stops[0]?.arabic, "محطة اختبار");
});
