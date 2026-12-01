import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { createClient, type RealtimeChannel } from "@supabase/supabase-js";
import pg from "pg";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anon = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
const databaseUrl = process.env.SUPABASE_DB_URL;
const loopback = new Set(["127.0.0.1", "localhost"]);
if (
  !url ||
  !anon ||
  !service ||
  !databaseUrl ||
  !loopback.has(new URL(url).hostname) ||
  !loopback.has(new URL(databaseUrl).hostname)
) {
  throw new Error(
    "Provide the URL, keys and database URL for the isolated loopback Supabase stack",
  );
}

const auth = { persistSession: false, autoRefreshToken: false };
const rider = createClient(url, anon, { auth });
const driver = createClient(url, anon, { auth });
const admin = createClient(url, service, { auth });
const database = new pg.Client({ connectionString: databaseUrl });
const fixture = randomUUID();
const pickup = randomUUID();
const dropoff = randomUUID();
const users: string[] = [];
const cleanups: (() => Promise<unknown>)[] = [];

function value<T>({
  data,
  error,
}: {
  data: T;
  error: { message: string } | null;
}) {
  if (error) throw new Error(error.message);
  return data;
}

async function observe(
  client: typeof rider,
  table: string,
  event: "INSERT" | "UPDATE",
  filter: string,
  predicate: (row: Record<string, unknown>) => boolean = () => true,
) {
  let channel: RealtimeChannel;
  const message = Promise.withResolvers<Record<string, unknown>>();
  const subscription = Promise.withResolvers<void>();
  const timer = setTimeout(() => {
    const error = new Error(`Timed out observing ${table} ${event}`);
    message.reject(error);
    subscription.reject(error);
  }, 10_000);
  channel = client
    .channel(randomUUID())
    .on(
      "postgres_changes",
      { event, schema: "public", table, filter },
      (payload) => {
        if (predicate(payload.new)) {
          clearTimeout(timer);
          message.resolve(payload.new);
        }
      },
    )
    .subscribe((status, error) => {
      if (status === "SUBSCRIBED") subscription.resolve();
      else if (error) subscription.reject(error);
    });
  cleanups.push(async () => {
    clearTimeout(timer);
    await client.removeChannel(channel);
  });
  void message.promise.catch(() => undefined);
  await subscription.promise;
  const sessionResult = await client.auth.getSession();
  if (sessionResult.error) throw sessionResult.error;
  const session = sessionResult.data.session;
  assert.ok(session);
  const waitsUntil = Date.now() + 4000;
  for (;;) {
    const result = await database.query(
      "select 1 from realtime.subscription where entity=to_regclass($1) and claims->>'sub'=$2",
      [`public.${table}`, session.user.id],
    );
    if (result.rowCount) break;
    if (Date.now() >= waitsUntil) {
      throw new Error(
        `The WebSocket joined, but Postgres Changes did not subscribe to ${table}`,
      );
    }
    await sleep(100);
  }
  return { next: () => message.promise };
}

await database.connect();
try {
  const signupRider = value(await rider.auth.signInAnonymously());
  assert.ok(signupRider.user && signupRider.session);
  users.push(signupRider.user.id);
  const signupDriver = value(await driver.auth.signInAnonymously());
  assert.ok(signupDriver.user && signupDriver.session);
  users.push(signupDriver.user.id);
  await rider.realtime.setAuth(signupRider.session.access_token);
  await driver.realtime.setAuth(signupDriver.session.access_token);
  value(
    await rider.rpc("ensure_profile", { name: "Test Rider", language: "en" }),
  );
  await database.query(
    `insert into public.lines(id,external_id,code,type,name_en,name_ar,color,source,is_pilot)
     values($1,$2,'TEST','microbus','Test fixture','اختبار','#087F73','recorded',true)`,
    [fixture, `test:${fixture}`],
  );
  await database.query(
    `insert into public.line_shapes(line_id,geom,length_m)
     values($1,'SRID=4326;LINESTRING(31.20 30.05,31.25 30.05)'::extensions.geography,4823)`,
    [fixture],
  );
  await database.query(
    `insert into public.stops(id,name_en,name_ar,geom,is_safe_pickup)
     values($1,'Test pickup','ركوب',private.point(31.22,30.05),true),
           ($2,'Test drop-off','نزول',private.point(31.24,30.05),true)`,
    [pickup, dropoff],
  );
  await database.query(
    "insert into public.line_stops values($1,0,$2,0.4),($1,1,$3,0.8)",
    [fixture, pickup, dropoff],
  );

  const vehicle = value(
    await admin.rpc("provision_demo", {
      user_id: signupDriver.user.id,
      first_name: "Test Driver",
      demo_operator: false,
      pilot_line: fixture,
      vehicle_plate: "TEST",
      starting_seats: 5,
    }),
  );
  assert.ok(vehicle);
  const shift = value(
    await driver.rpc("start_shift", {
      target_line: fixture,
      target_vehicle: vehicle,
      free_seats: 5,
    }),
  );
  async function updatePosition(longitude: number) {
    const recordedAt = new Date().toISOString();
    const recorded = value(
      await driver.rpc("post_positions", {
        session_id: shift.id,
        points: [
          {
            lng: longitude,
            lat: 30.05,
            heading: 90,
            speed_mps: 0,
            recorded_at: recordedAt,
          },
        ],
      }),
    );
    assert.ok(
      recorded,
      `Position RPC stored no fresh GPS sample (client fix ${recordedAt}; server shift ${shift.started_at})`,
    );
  }
  const positionEvent = await observe(
    rider,
    "vehicle_positions_latest",
    "INSERT",
    `vehicle_id=eq.${vehicle}`,
  );
  await updatePosition(31.21);
  const point = value(
    await rider
      .from("vehicle_positions_latest")
      .select("vehicle_id,longitude,latitude")
      .eq("vehicle_id", vehicle)
      .single(),
  );
  assert.equal(point?.vehicle_id, vehicle);
  assert.equal((await positionEvent.next()).vehicle_id, vehicle);
  const args = {
    origin_lon: 31.22,
    origin_lat: 30.05,
    destination_lon: 31.24,
    destination_lat: 30.05,
    passengers: 2,
  };
  const search = value(await rider.rpc("search_trip", args));
  assert.equal(
    search.vehicles.find(
      (candidate: { vehicle_id: string }) => candidate.vehicle_id === vehicle,
    )?.can_request,
    true,
  );

  const incoming = await observe(
    driver,
    "seat_requests",
    "INSERT",
    `vehicle_id=eq.${vehicle}`,
  );
  const request = value(
    await rider.rpc("request_seat", { ...args, target_vehicle: vehicle }),
  );
  assert.equal((await incoming.next()).id, request);
  const alertToken = value(
    await rider.rpc("pickup_alert_token", { request_id: request }),
  );
  assert.ok(alertToken);
  async function pickupAlertState() {
    const response = await fetch(
      new URL("/rest/v1/rpc/poll_pickup_alert", url),
      {
        method: "POST",
        headers: { apikey: String(anon), "Content-Type": "application/json" },
        body: JSON.stringify({ token: alertToken }),
      },
    );
    assert.ok(
      response.ok,
      `Pickup alert endpoint returned HTTP ${response.status}`,
    );
    const body = (await response.json()) as { state: string };
    return body.state;
  }
  assert.equal(await pickupAlertState(), "monitor");
  const accepted = await observe(
    rider,
    "seat_requests",
    "UPDATE",
    `id=eq.${request}`,
    (row) => row.status === "accepted",
  );
  const winners = await Promise.all([
    driver.rpc("accept_request", { request_id: request }),
    driver.rpc("accept_request", { request_id: request }),
  ]);
  assert.equal(winners.filter(({ error }) => !error).length, 1);
  assert.equal(
    winners.filter(({ error }) => error?.message.includes("REQUEST_CLOSED"))
      .length,
    1,
  );
  assert.equal((await accepted.next()).status, "accepted");
  const reserved = value(await rider.rpc("get_trip", { request_id: request }));
  assert.equal(reserved.plate, "TEST");
  const seats = async () =>
    value(
      await rider
        .from("vehicles")
        .select("seats_free")
        .eq("id", vehicle)
        .single(),
    )?.seats_free;
  assert.equal(await seats(), 3);
  await updatePosition(31.22);
  assert.equal(await pickupAlertState(), "ready");
  value(
    await rider.rpc("advance_trip", {
      request_id: request,
      to_status: "onboard",
    }),
  );
  assert.equal(await pickupAlertState(), "stop");
  await updatePosition(31.24);
  assert.equal(
    value(await rider.rpc("get_trip", { request_id: request })).status,
    "completed",
  );
  assert.equal(await seats(), 5);
  value(await driver.rpc("end_shift"));
  console.log(
    "Local Supabase Auth, Realtime, concurrent acceptance, and seat release passed",
  );
} finally {
  await Promise.allSettled(cleanups.map((cleanup) => cleanup()));
  rider.realtime.disconnect();
  driver.realtime.disconnect();
  try {
    await database.query("delete from public.seat_requests where line_id=$1", [
      fixture,
    ]);
    await database.query("delete from public.vehicles where line_id=$1", [
      fixture,
    ]);
    await database.query("delete from public.lines where id=$1", [fixture]);
    await database.query("delete from public.stops where id=any($1::uuid[])", [
      [pickup, dropoff],
    ]);
    await database.query("delete from auth.users where id=any($1::uuid[])", [
      users,
    ]);
  } finally {
    await database.end();
  }
}
