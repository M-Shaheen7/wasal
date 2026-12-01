import pg from "pg";
import { lineColors, metroColors } from "../src/theme/tokens.ts";
import type { Coordinate, Transport } from "../src/api/types.ts";

export interface ImportStop {
  externalId: string;
  english: string;
  arabic: string;
  point: Coordinate;
  safe: boolean;
}
export interface ImportLine {
  externalId: string;
  code: string;
  type: Transport;
  english: string;
  arabic: string;
  source: "gtfs" | "recorded";
  provenance: string;
  pilot: boolean;
  headway?: number;
  fare?: number;
  path: Coordinate[];
  stops: ImportStop[];
}

export function cairoPoint(lng: unknown, lat: unknown): Coordinate {
  const x = Number(lng);
  const y = Number(lat);
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    x < 30 ||
    x > 33 ||
    y < 28 ||
    y > 32
  ) {
    throw new Error("Missing or out-of-region Cairo coordinates");
  }
  return [x, y];
}

const qualifiedPoint =
  "extensions.st_setsrid(extensions.st_makepoint($4, $5), 4326)::extensions.geography";
const shape = "extensions.st_setsrid(extensions.st_geomfromgeojson($2), 4326)";
const simplified = `extensions.st_transform(extensions.st_simplifypreservetopology(extensions.st_transform(${shape},32636),10),4326)`;

export async function importLines(lines: ImportLine[]) {
  const connectionString = process.env.SUPABASE_DB_URL;
  if (!connectionString) throw new Error("Set SUPABASE_DB_URL for the import");
  const database = new pg.Client({ connectionString });
  await database.connect();
  const stopped = new Set<string>();
  try {
    await database.query("begin");
    for (const [index, line] of lines.entries()) {
      const metroColor =
        line.type === "metro"
          ? metroColors[line.code as keyof typeof metroColors]
          : undefined;
      const color = metroColor ?? lineColors[index % lineColors.length];
      const result = await database.query<{ id: string }>(
        `insert into public.lines(external_id,code,type,name_en,name_ar,color,source,provenance,is_pilot,headway_s,fare_egp_est)
         values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
         on conflict(external_id) do update set code=excluded.code, name_en=excluded.name_en,
           name_ar=excluded.name_ar, provenance=excluded.provenance, is_pilot=public.lines.is_pilot or excluded.is_pilot,
           headway_s=excluded.headway_s, fare_egp_est=coalesce(excluded.fare_egp_est,public.lines.fare_egp_est)
         returning id`,
        [
          line.externalId,
          line.code,
          line.type,
          line.english,
          line.arabic,
          color,
          line.source,
          line.provenance,
          line.pilot,
          line.headway ?? null,
          line.fare ?? null,
        ],
      );
      const id = result.rows[0]?.id;
      await database.query(
        `insert into public.line_shapes(line_id,geom,length_m)
         select $1, g, extensions.st_length(g) from (select ${simplified}::extensions.geography g) simplified
         on conflict(line_id) do update set geom=excluded.geom,length_m=excluded.length_m`,
        [id, JSON.stringify({ type: "LineString", coordinates: line.path })],
      );
      await database.query("delete from public.line_stops where line_id=$1", [
        id,
      ]);
      for (const [sequence, stop] of line.stops.entries()) {
        const [lng, lat] = stop.point;
        const stopResult = await database.query<{ id: string }>(
          `with candidate as (
             select id from public.stops
             where gtfs_id=$1 or extensions.st_dwithin(geom,${qualifiedPoint},20)
             order by (gtfs_id=$1) desc nulls last, extensions.st_distance(geom,${qualifiedPoint}) limit 1
           ), inserted as (
             insert into public.stops(gtfs_id,name_en,name_ar,geom,is_safe_pickup)
             select $1,$2,$3,${qualifiedPoint},$6 where not exists(select 1 from candidate)
             returning id
           ), verified as (
             update public.stops set is_safe_pickup=true,
               name_en=$2, name_ar=$3, geom=${qualifiedPoint}
             where $6 and id in (select id from candidate) returning id
           )
           select id from candidate union all select id from inserted`,
          [stop.externalId, stop.english, stop.arabic, lng, lat, stop.safe],
        );
        const stopId = stopResult.rows[0]?.id;
        stopped.add(stopId ?? stop.externalId);
        await database.query(
          `insert into public.line_stops(line_id,seq,stop_id,fraction)
           select $1,$2,s.id,extensions.st_linelocatepoint(sh.geom::extensions.geometry,s.geom::extensions.geometry)
           from public.stops s cross join public.line_shapes sh where s.id=$3 and sh.line_id=$1`,
          [id, sequence, stopId],
        );
      }
    }
    const sim = await database.query<{ count: number }>(
      "select public.seed_sim_fleet() as count",
    );
    await database.query("commit");
    return { stops: stopped.size, simulated: sim.rows[0]?.count ?? 0 };
  } catch (error) {
    await database.query("rollback");
    throw error;
  } finally {
    await database.end();
  }
}
