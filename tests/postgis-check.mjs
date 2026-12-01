import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { postgis } from "@electric-sql/pglite-postgis";

const db = await PGlite.create({ extensions: { postgis } });
try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role;
    create schema auth;
    grant usage on schema auth to authenticated;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid;
    $$;
    create publication supabase_realtime;
  `);
  const path = new URL("../supabase/migrations/", import.meta.url);
  const files = (await readdir(path))
    .filter((entry) => entry.endsWith(".sql"))
    .sort();
  for (const file of files) {
    if (file.endsWith("_cron.sql")) continue;
    await db.exec(await readFile(new URL(file, path), "utf8"));
    console.log(`Applied ${file}`);
  }
  await db.exec(
    await readFile(new URL("./database-core.sql", import.meta.url), "utf8"),
  );
  console.log("PostGIS matching, trip, simulation, and RLS checks passed");
} catch (error) {
  console.error(error.message, error.where ?? "", error.detail ?? "");
  process.exitCode = 1;
} finally {
  await db.close();
}
