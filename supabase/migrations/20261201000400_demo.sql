set search_path = public, extensions, pg_catalog;

create table private.sim_fleet (
  vehicle_id uuid primary key references public.vehicles on delete cascade,
  seed_seats integer not null check (seed_seats >= 0),
  phase double precision not null check (phase between 0 and 1),
  epoch timestamptz not null default now()
);
alter table private.sim_fleet enable row level security;

create function public.seed_sim_fleet() returns integer
language plpgsql security definer set search_path = pg_catalog, public, private as $$
declare
  pilot record;
  idx integer;
  capacity integer;
  vehicle_id uuid;
  fleet_count integer := 0;
  number_of_lines integer;
begin
  select count(*) into number_of_lines from (
    select 1 from public.lines l join public.line_shapes sh on sh.line_id = l.id
    where l.is_pilot and l.type <> 'metro' order by l.id limit 6
  ) available;
  if number_of_lines = 0 then return 0; end if;
  for pilot in
    select l.id, l.type, row_number() over (order by l.id) as rank
    from public.lines l join public.line_shapes sh on sh.line_id = l.id
    where l.is_pilot and l.type <> 'metro' order by l.id limit 6
  loop
    capacity := case when pilot.type = 'bus' then 40 else 14 end;
    for idx in 1..(6 / number_of_lines + case when pilot.rank <= 6 % number_of_lines then 1 else 0 end) loop
      insert into public.vehicles (line_id, type, capacity, seats_free, is_simulated, source_key)
      values (pilot.id, pilot.type, capacity, capacity / 2 + idx % 3, true, 'sim:' || pilot.id || ':' || idx)
      on conflict (source_key) do update set line_id = excluded.line_id
      returning id into vehicle_id;
      insert into private.sim_fleet values (vehicle_id, capacity / 2 + idx % 3, idx::double precision / 8, now())
      on conflict do nothing;
      fleet_count := fleet_count + 1;
    end loop;
  end loop;
  delete from public.vehicles v where v.is_simulated and v.source_key like 'sim:%'
    and (v.line_id not in (
      select l.id from public.lines l join public.line_shapes sh on sh.line_id = l.id
      where l.is_pilot and l.type <> 'metro' order by l.id limit 6
    ) or split_part(v.source_key, ':', 3)::integer >
      (6 / number_of_lines + case when (
        select count(*) from public.lines l join public.line_shapes sh on sh.line_id = l.id
        where l.is_pilot and l.type <> 'metro' and l.id <= v.line_id
      ) <= 6 % number_of_lines then 1 else 0 end));
  return fleet_count;
end;
$$;

create function public.simulator_tick() returns integer
language plpgsql security definer set search_path = pg_catalog, public, private, extensions as $$
declare
  tick_at timestamptz := clock_timestamp();
  sim record;
  elapsed double precision;
  fraction double precision;
  pace double precision;
  cycle_seconds double precision;
  pause_seconds double precision := 8;
  free_seats integer;
  point geography;
  next_point geography;
  updated integer := 0;
begin
  if not pg_try_advisory_xact_lock(6212314) then return 0; end if;
  for sim in select v.id, v.line_id, v.capacity, f.seed_seats, f.phase, f.epoch, sh.geom, sh.length_m
    from private.sim_fleet f join public.vehicles v on v.id = f.vehicle_id
    join public.line_shapes sh on sh.line_id = v.line_id where v.is_simulated
  loop
    pace := 4 + sim.phase * 4;
    select sim.length_m / pace + count(*) * pause_seconds into cycle_seconds
      from public.line_stops where line_id = sim.line_id;
    elapsed := extract(epoch from (tick_at - sim.epoch)) + sim.phase * cycle_seconds;
    elapsed := elapsed - floor(elapsed / cycle_seconds) * cycle_seconds;
    select coalesce((
      select stop.fraction from (
        select ls.fraction, ls.fraction * sim.length_m / pace
          + (row_number() over (order by ls.fraction, ls.seq) - 1) * pause_seconds as arrives
        from public.line_stops ls where ls.line_id = sim.line_id
      ) stop where elapsed >= stop.arrives and elapsed < stop.arrives + pause_seconds
      order by stop.arrives limit 1
    ), -1) into fraction;
    if fraction >= 0 then
      pace := 0;
    else
      select least(1, greatest(0, (elapsed - count(*) * pause_seconds) * pace / sim.length_m)) into fraction
      from (
        select ls.fraction * sim.length_m / pace
          + row_number() over (order by ls.fraction, ls.seq) * pause_seconds as departs
        from public.line_stops ls where ls.line_id = sim.line_id
      ) schedule where schedule.departs <= elapsed;
    end if;
    point := st_lineinterpolatepoint(sim.geom::geometry, fraction)::geography;
    next_point := st_lineinterpolatepoint(sim.geom::geometry, least(1, fraction + 0.0005))::geography;
    insert into public.vehicle_positions_latest as p
      (vehicle_id, geom, heading, speed_mps, fraction, recorded_at, source)
    values (sim.id, point, degrees(st_azimuth(point, next_point)), pace, fraction, tick_at, 'sim')
    on conflict (vehicle_id) do update set geom = excluded.geom, heading = excluded.heading,
      speed_mps = excluded.speed_mps, fraction = excluded.fraction, recorded_at = excluded.recorded_at
      where p.source = 'sim';
    insert into public.vehicle_positions (vehicle_id, geom, speed_mps, recorded_at)
      values (sim.id, point, pace, tick_at) on conflict do nothing;
    free_seats := greatest(0, least(sim.capacity, sim.seed_seats
      + (floor(extract(epoch from (tick_at - sim.epoch)) / 90)::integer + 2) % 5 - 2));
    update public.vehicles v set seats_free = free_seats, seats_updated_at = tick_at
    where v.id = sim.id and v.seats_free is distinct from free_seats;
    updated := updated + 1;
  end loop;
  return updated;
end;
$$;

create function public.provision_demo(
  user_id uuid, first_name text, demo_operator boolean,
  pilot_line uuid default null, vehicle_plate text default null, starting_seats integer default 5
) returns uuid language plpgsql security definer set search_path = pg_catalog, public, private as $$
declare line public.lines; size integer; result uuid;
begin
  if pilot_line is not null then
    select * into line from public.lines where id = pilot_line and type <> 'metro' and is_pilot;
    if not found or length(btrim(coalesce(vehicle_plate, ''))) = 0 then raise exception 'INVALID_DEMO_VEHICLE'; end if;
    size := case when line.type = 'bus' then 40 else 14 end;
    if starting_seats is null or starting_seats not between 0 and size then raise exception 'INVALID_SEATS'; end if;
  end if;
  insert into public.profiles(id, role, display_name, demo_operator)
    values (user_id, case when pilot_line is null then 'rider' else 'driver' end, btrim(first_name), coalesce(demo_operator, false))
    on conflict (id) do update set role = excluded.role, display_name = excluded.display_name, demo_operator = excluded.demo_operator;
  if pilot_line is null then return null; end if;
  insert into public.vehicles(line_id, type, capacity, seats_free, is_simulated, source_key)
    values (pilot_line, line.type, size, starting_seats, false, 'demo:' || user_id || ':' || pilot_line)
    on conflict (source_key) do update set line_id = excluded.line_id returning id into result;
  insert into private.vehicle_assignments(vehicle_id, driver_id, plate, seed_seats)
    values (result, user_id, btrim(vehicle_plate), starting_seats)
    on conflict (vehicle_id) do update set plate = excluded.plate, seed_seats = excluded.seed_seats;
  return result;
end;
$$;

create function public.demo_reset() returns void
language plpgsql security definer set search_path = pg_catalog, public, private as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and demo_operator) then
    raise exception 'DEMO_FORBIDDEN';
  end if;
  perform pg_advisory_xact_lock(6212314);
  perform 1 from public.vehicles where is_simulated or source_key like 'demo:%' order by id for update;
  update public.seat_requests r set status = 'cancelled', cancel_reason = 'demo_reset', completed_at = now()
    where r.status in ('searching','accepted','approaching','at_pickup','onboard')
    and exists (select 1 from public.vehicles v where v.id = r.vehicle_id and v.source_key like 'demo:%');
  update public.vehicles v set seats_free = a.seed_seats, seats_updated_at = now()
    from private.vehicle_assignments a where a.vehicle_id = v.id and v.source_key like 'demo:%';
  update public.vehicles v set seats_free = sim.seed_seats, seats_updated_at = now()
    from private.sim_fleet sim where sim.vehicle_id = v.id;
  update private.sim_fleet set epoch = now();
  delete from public.vehicle_positions_latest where source = 'sim';
end;
$$;

revoke all on function public.seed_sim_fleet(), public.simulator_tick(),
  public.provision_demo(uuid, text, boolean, uuid, text, integer), public.demo_reset() from public, anon, authenticated;
grant execute on function public.seed_sim_fleet(), public.simulator_tick(),
  public.provision_demo(uuid, text, boolean, uuid, text, integer) to service_role;
grant execute on function public.demo_reset() to authenticated;
