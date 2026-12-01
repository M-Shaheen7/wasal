create schema if not exists extensions;
create extension if not exists postgis with schema extensions;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
set search_path = public, extensions, pg_catalog;

create type public.transport_type as enum ('microbus', 'bus', 'metro');
create type public.request_status as enum (
  'searching', 'accepted', 'approaching', 'at_pickup', 'onboard',
  'completed', 'cancelled', 'expired', 'no_show'
);

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  role text not null default 'rider' check (role in ('rider', 'driver', 'admin')),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 80),
  locale text not null default 'ar' check (locale in ('ar', 'en')),
  phone text,
  demo_operator boolean not null default false
);

create table public.lines (
  id uuid primary key default gen_random_uuid(),
  external_id text unique,
  code text not null,
  type transport_type not null,
  name_en text not null,
  name_ar text not null,
  color text not null check (color ~ '^#[[:xdigit:]]{6}$'),
  fare_egp_est numeric check (fare_egp_est >= 0),
  source text not null check (source in ('gtfs', 'recorded')),
  provenance text,
  is_pilot boolean not null default false,
  headway_s integer check (headway_s > 0)
);

create table public.stops (
  id uuid primary key default gen_random_uuid(),
  gtfs_id text unique,
  name_en text not null,
  name_ar text not null,
  geom geography(Point, 4326) not null,
  is_safe_pickup boolean not null default false
);

create table public.line_shapes (
  line_id uuid primary key references public.lines on delete cascade,
  geom geography(LineString, 4326) not null,
  length_m double precision not null check (length_m > 0)
);

create table public.line_stops (
  line_id uuid references public.lines on delete cascade,
  seq integer not null check (seq >= 0),
  stop_id uuid not null references public.stops,
  fraction double precision not null check (fraction between 0 and 1),
  primary key (line_id, seq)
);

create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  line_id uuid not null references public.lines,
  type transport_type not null check (type <> 'metro'),
  capacity integer not null check (capacity > 0),
  seats_free integer not null check (seats_free between 0 and capacity),
  seats_updated_at timestamptz not null default now(),
  is_simulated boolean not null default false,
  source_key text unique
);

create table private.vehicle_assignments (
  vehicle_id uuid primary key references public.vehicles on delete cascade,
  driver_id uuid not null references public.profiles on delete cascade,
  plate text not null check (char_length(btrim(plate)) > 0),
  seed_seats integer not null check (seed_seats >= 0)
);

create table public.driver_sessions (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references public.profiles on delete cascade,
  vehicle_id uuid not null references public.vehicles on delete cascade,
  line_id uuid not null references public.lines,
  started_at timestamptz not null default now(),
  ended_at timestamptz check (ended_at >= started_at)
);

create unique index driver_one_shift on public.driver_sessions (driver_id) where ended_at is null;
create unique index vehicle_one_shift on public.driver_sessions (vehicle_id) where ended_at is null;

create table public.vehicle_positions_latest (
  vehicle_id uuid primary key references public.vehicles on delete cascade,
  geom geography(Point, 4326) not null,
  longitude double precision generated always as (st_x(geom::geometry)) stored,
  latitude double precision generated always as (st_y(geom::geometry)) stored,
  heading double precision check (heading >= 0 and heading < 360),
  speed_mps double precision check (speed_mps >= 0),
  fraction double precision not null check (fraction between 0 and 1),
  recorded_at timestamptz not null,
  source text not null check (source in ('driver', 'crowd', 'sim'))
);

create table public.vehicle_positions (
  vehicle_id uuid references public.vehicles on delete cascade,
  geom geography(Point, 4326) not null,
  speed_mps double precision check (speed_mps >= 0),
  recorded_at timestamptz not null,
  primary key (vehicle_id, recorded_at)
);

create table public.seat_requests (
  id uuid primary key default gen_random_uuid(),
  line_id uuid not null references public.lines,
  vehicle_id uuid not null references public.vehicles,
  pickup_stop_id uuid not null references public.stops,
  dropoff_stop_id uuid not null references public.stops,
  pickup_fraction double precision not null check (pickup_fraction between 0 and 1),
  dropoff_fraction double precision not null check (dropoff_fraction between 0 and 1 and dropoff_fraction > pickup_fraction),
  passengers integer not null check (passengers between 1 and 4),
  status request_status not null default 'searching',
  eta_min_s integer check (eta_min_s > 0),
  eta_max_s integer check (eta_max_s >= eta_min_s),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null check (expires_at > created_at),
  accepted_at timestamptz,
  boarded_at timestamptz,
  completed_at timestamptz,
  cancel_reason text
);

create table private.request_details (
  request_id uuid primary key references public.seat_requests on delete cascade,
  rider_id uuid not null references public.profiles on delete cascade,
  session_id uuid not null references public.driver_sessions,
  origin geography(Point, 4326) not null,
  destination geography(Point, 4326) not null,
  pickup_alert_token uuid unique not null default gen_random_uuid(),
  share_token uuid unique
);

create table public.crowd_pings (
  id uuid primary key default gen_random_uuid(),
  rider_id uuid not null references public.profiles on delete cascade,
  line_id uuid not null references public.lines,
  geom geography(Point, 4326) not null,
  recorded_at timestamptz not null default now()
);

create table public.incidents (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles,
  driver_id uuid not null references public.profiles,
  geom geography(Point, 4326) not null,
  nearest_safe_stop_id uuid references public.stops,
  type text not null default 'sos' check (type = 'sos'),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table public.ads (
  id uuid primary key default gen_random_uuid(),
  title_en text not null, title_ar text not null,
  body_en text not null, body_ar text not null,
  geom geography(Point, 4326) not null,
  radius_m integer not null check (radius_m > 0),
  active boolean not null default true
);

create table public.saved_places (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  label text not null,
  geom geography(Point, 4326) not null,
  name text not null
);

create table public.subscriptions (
  user_id uuid primary key references public.profiles on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'plus')),
  status text not null default 'preview' check (status = 'preview')
);

create index stops_geom on public.stops using gist (geom);
create index line_shapes_geom on public.line_shapes using gist (geom);
create index line_stops_stop on public.line_stops (stop_id);
create index line_stops_fraction on public.line_stops (line_id, fraction);
create index vehicles_line on public.vehicles (line_id);
create index latest_geom on public.vehicle_positions_latest using gist (geom);
create index positions_geom on public.vehicle_positions using gist (geom);
create index positions_retention on public.vehicle_positions (recorded_at);
create index requests_vehicle_status on public.seat_requests (vehicle_id, status);
create index requests_expiry on public.seat_requests (expires_at) where status = 'searching';
create index request_details_rider on private.request_details (rider_id);
create index request_details_session on private.request_details (session_id);
create index request_origin on private.request_details using gist (origin);
create index request_destination on private.request_details using gist (destination);
create index crowd_geom on public.crowd_pings using gist (geom);
create index crowd_retention on public.crowd_pings (recorded_at);
create index incidents_geom on public.incidents using gist (geom);
create index ads_geom on public.ads using gist (geom);
create index saved_places_geom on public.saved_places using gist (geom);

do $$
declare table_name regclass;
begin
  foreach table_name in array array[
    'public.profiles', 'public.lines', 'public.stops', 'public.line_shapes', 'public.line_stops',
    'public.vehicles', 'public.driver_sessions', 'public.vehicle_positions_latest',
    'public.vehicle_positions', 'public.seat_requests', 'public.crowd_pings', 'public.incidents',
    'public.ads', 'public.saved_places', 'public.subscriptions',
    'private.vehicle_assignments', 'private.request_details'
  ]::regclass[] loop
    execute format('alter table %s enable row level security', table_name);
    execute format('revoke all on %s from anon, authenticated', table_name);
    execute format('grant all on %s to service_role', table_name);
  end loop;
end $$;

create function private.request_visible(target uuid, actor uuid) returns boolean
language sql stable security definer set search_path = pg_catalog, public, private as $$
  select exists (
    select 1 from private.request_details d
    join public.driver_sessions s on s.id = d.session_id
    where d.request_id = target and (d.rider_id = actor or (s.driver_id = actor and s.ended_at is null))
  );
$$;

revoke all on function private.request_visible(uuid, uuid) from public;
grant execute on function private.request_visible(uuid, uuid) to authenticated;
grant select on public.profiles, public.lines, public.stops, public.line_shapes, public.line_stops,
  public.vehicles, public.vehicle_positions_latest, public.seat_requests, public.driver_sessions,
  public.crowd_pings, public.incidents, public.ads, public.saved_places, public.subscriptions to authenticated;
create policy profile_self on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy line_read on public.lines for select to authenticated using (true);
create policy stop_read on public.stops for select to authenticated using (true);
create policy shape_read on public.line_shapes for select to authenticated using (true);
create policy line_stop_read on public.line_stops for select to authenticated using (true);
create policy vehicle_read on public.vehicles for select to authenticated using (true);
create policy latest_read on public.vehicle_positions_latest for select to authenticated
  using (recorded_at > now() - interval '90 seconds');
create policy request_participant on public.seat_requests for select to authenticated
  using (private.request_visible(id, (select auth.uid())));
create policy shift_self on public.driver_sessions for select to authenticated using (driver_id = (select auth.uid()));
create policy pings_self on public.crowd_pings for select to authenticated using (rider_id = (select auth.uid()));
create policy incidents_self on public.incidents for select to authenticated using (driver_id = (select auth.uid()));
create policy ads_active on public.ads for select to authenticated using (active);
create policy saved_self on public.saved_places for select to authenticated using (user_id = (select auth.uid()));
create policy subscription_self on public.subscriptions for select to authenticated using (user_id = (select auth.uid()));

alter publication supabase_realtime add table public.vehicle_positions_latest, public.seat_requests, public.vehicles;

create function public.ensure_profile(name text, language text) returns public.profiles
language plpgsql security definer set search_path = pg_catalog, public as $$
declare result public.profiles;
begin
  if auth.uid() is null or name is null or char_length(btrim(name)) not between 1 and 80
    or language is null or language not in ('ar', 'en') then
    raise exception 'INVALID_PROFILE';
  end if;
  insert into public.profiles (id, display_name, locale) values (auth.uid(), btrim(name), language)
  on conflict (id) do update set locale = excluded.locale returning * into result;
  return result;
end;
$$;
revoke all on function public.ensure_profile(text, text) from public, anon;
grant execute on function public.ensure_profile(text, text) to authenticated;
