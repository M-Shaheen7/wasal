set search_path = public, extensions, pg_catalog;

create function private.point(lon double precision, lat double precision) returns geography
language plpgsql immutable set search_path = pg_catalog, extensions as $$
begin
  if lon is null or lat is null or lon not between -180 and 180 or lat not between -90 and 90 then
    raise exception 'INVALID_POINT';
  end if;
  return st_setsrid(st_makepoint(lon, lat), 4326)::geography;
end;
$$;

create function public.map_network() returns jsonb
language sql stable security definer set search_path = pg_catalog, public, extensions as $$
  select jsonb_build_object(
    'lines', coalesce((
      select jsonb_agg(to_jsonb(l) || jsonb_build_object(
        'coordinates', st_asgeojson(sh.geom, 6, 0)::jsonb->'coordinates'
      ) order by l.code, l.id)
      from public.lines l join public.line_shapes sh on sh.line_id = l.id
      where l.is_pilot
    ), '[]'::jsonb),
    'stops', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'name_en', s.name_en, 'name_ar', s.name_ar, 'is_safe_pickup', s.is_safe_pickup,
        'coordinates', st_asgeojson(s.geom, 6, 0)::jsonb->'coordinates', 'line_ids', links.line_ids
      ) order by s.name_en, s.id)
      from public.stops s
      join lateral (
        select jsonb_agg(distinct l.id) as line_ids
        from public.line_stops ls join public.lines l on l.id = ls.line_id
        where ls.stop_id = s.id and l.is_pilot
      ) links on links.line_ids is not null
    ), '[]'::jsonb)
  ) where auth.uid() is not null;
$$;

create function private.vehicle_eta(vehicle uuid, metres double precision)
returns table (eta_min_s integer, eta_max_s integer)
language sql stable security definer set search_path = pg_catalog, public as $$
  with recent as (
    select speed_mps from public.vehicle_positions p
    where p.vehicle_id = vehicle and recorded_at > now() - interval '3 minutes' and speed_mps is not null
    order by recorded_at desc limit 6
  ), speed as (
    select case when count(*) >= 3 then greatest(1, percentile_cont(0.5) within group (order by speed_mps))
      when extract(hour from now() at time zone 'Africa/Cairo') in (7, 8, 9, 15, 16, 17, 18)
        then 12.0 / 3.6 else 20.0 / 3.6 end as mps
    from recent
  )
  select greatest(1, floor(greatest(0, metres) / (mps * 1.25) / 60))::integer * 60,
    greatest(1, ceil(greatest(0, metres) / (mps * 0.8) / 60))::integer * 60
  from speed;
$$;

create function private.match_lines(origin geography, destination geography)
returns table (
  line_id uuid, pickup_id uuid, dropoff_id uuid,
  pickup_fraction double precision, dropoff_fraction double precision,
  length_m double precision, walk_m double precision
)
language sql stable security definer set search_path = pg_catalog, public, extensions as $$
  select s.line_id, up.stop_id, down.stop_id, up.fraction, down.fraction, s.length_m, up.distance
  from public.line_shapes s
  join public.lines l on l.id = s.line_id and l.is_pilot
  cross join lateral (
    select st_linelocatepoint(s.geom::geometry, origin::geometry) as origin_at,
      st_linelocatepoint(s.geom::geometry, destination::geometry) as destination_at
  ) fractions
  cross join lateral (
    select ls.stop_id, ls.fraction, st_distance(p.geom, origin) as distance
    from public.line_stops ls join public.stops p on p.id = ls.stop_id
    where ls.line_id = s.line_id
      and ls.fraction >= fractions.origin_at - 50 / s.length_m
      and ls.fraction < fractions.destination_at
      and st_dwithin(p.geom, origin, 400)
    order by (p.is_safe_pickup and st_dwithin(p.geom, origin, 150)) desc, distance, ls.seq
    limit 1
  ) up
  cross join lateral (
    select ls.stop_id, ls.fraction, st_distance(p.geom, destination) as distance
    from public.line_stops ls join public.stops p on p.id = ls.stop_id
    where ls.line_id = s.line_id and ls.fraction > up.fraction
      and st_dwithin(p.geom, destination, 400)
    order by (p.is_safe_pickup and st_dwithin(p.geom, destination, 150)) desc, distance, ls.seq
    limit 1
  ) down
  where st_dwithin(s.geom, origin, 400) and st_dwithin(s.geom, destination, 400)
    and fractions.origin_at < fractions.destination_at;
$$;

create function private.trip_candidates(origin geography, destination geography, party integer)
returns table (
  vehicle_id uuid, line_id uuid, pickup_id uuid, dropoff_id uuid,
  pickup_fraction double precision, dropoff_fraction double precision,
  seats_free integer, is_simulated boolean, can_request boolean, is_stale boolean,
  eta_min_s integer, eta_max_s integer, walk_m double precision, score double precision
)
language sql stable security definer set search_path = pg_catalog, public, private, extensions as $$
  select v.id, m.line_id, m.pickup_id, m.dropoff_id, m.pickup_fraction, m.dropoff_fraction,
    v.seats_free, v.is_simulated, v.seats_free >= party and active.id is not null,
    p.recorded_at < now() - interval '30 seconds', eta.eta_min_s, eta.eta_max_s, m.walk_m,
    0.6 * (eta.eta_min_s + eta.eta_max_s) / 2.0 + 0.2 * m.walk_m / 1.2
      + 0.1 * extract(epoch from (now() - p.recorded_at)) - 0.1 * least(v.seats_free, 8) * 10
  from private.match_lines(origin, destination) m
  join public.vehicles v on v.line_id = m.line_id
  join public.vehicle_positions_latest p on p.vehicle_id = v.id
  left join public.driver_sessions active on active.vehicle_id = v.id and active.ended_at is null
  cross join lateral private.vehicle_eta(v.id, (m.pickup_fraction - p.fraction) * m.length_m) eta
  where (v.is_simulated or active.id is not null) and p.fraction < m.pickup_fraction
    and (m.pickup_fraction - p.fraction) * m.length_m <= 8000
    and p.recorded_at > now() - interval '90 seconds';
$$;

create function public.search_trip(
  origin_lon double precision, origin_lat double precision,
  destination_lon double precision, destination_lat double precision, passengers integer
) returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, public, private, extensions as $$
declare
  origin extensions.geography := private.point(origin_lon, origin_lat);
  destination extensions.geography := private.point(destination_lon, destination_lat);
  result jsonb;
begin
  if auth.uid() is null or passengers is null or passengers not between 1 and 4 then
    raise exception 'INVALID_SEARCH';
  end if;

  with matches as materialized (select * from private.match_lines(origin, destination)),
  candidates as materialized (
    select c.*, row_number() over (partition by c.can_request order by c.score, c.vehicle_id) as rank
    from private.trip_candidates(origin, destination, passengers) c
  )
  select jsonb_build_object(
    'lines', coalesce((select jsonb_agg(m.line_id) from matches m join public.lines l on l.id = m.line_id
      where l.type <> 'metro'), '[]'::jsonb),
    'vehicles', coalesce((select jsonb_agg(to_jsonb(c) - 'rank' - 'score' order by c.can_request desc, c.rank)
      from candidates c where c.rank <= 5), '[]'::jsonb),
    'alternatives', coalesce((
      select jsonb_agg(nearby.id order by nearby.distance) from (
        select s.id, st_distance(s.geom, destination) as distance
        from public.stops s
        where st_dwithin(s.geom, destination, 1500) and exists (
          select 1 from public.line_stops ls join public.lines l on l.id = ls.line_id
          where ls.stop_id = s.id and l.is_pilot and l.type <> 'metro'
        ) order by s.geom <-> destination limit 3
      ) nearby
    ), '[]'::jsonb)
  ) into result;
  return result;
end;
$$;

create function public.driver_vehicles() returns setof public.vehicles
language sql stable security definer set search_path = pg_catalog, public, private as $$
  select v.* from public.vehicles v join private.vehicle_assignments a on a.vehicle_id = v.id
  where a.driver_id = auth.uid() order by v.id;
$$;

create function public.get_trip(request_id uuid) returns jsonb
language sql stable security definer set search_path = pg_catalog, public, private, extensions as $$
  select to_jsonb(r) || jsonb_build_object(
    'status', case when r.status = 'searching' and r.expires_at <= now() then 'expired'::request_status else r.status end,
    'driver_first_name', case when d.rider_id = auth.uid() and r.status in ('accepted','approaching','at_pickup','onboard')
      then split_part(driver.display_name, ' ', 1) end,
    'plate', case when d.rider_id = auth.uid() and r.status in ('accepted','approaching','at_pickup','onboard')
      then a.plate end,
    'rider_first_name', case when s.driver_id = auth.uid() and r.status in ('searching','accepted','approaching','at_pickup','onboard')
      then split_part(rider.display_name, ' ', 1) end,
    'distance_m', case when p.recorded_at > now() - interval '90 seconds'
      then greatest(0, (r.pickup_fraction - p.fraction) * sh.length_m) end,
    'route_coordinates', st_asgeojson(st_linesubstring(sh.geom::geometry, r.pickup_fraction, r.dropoff_fraction), 6, 0)::jsonb->'coordinates',
    'pickup_alert_ready', r.status in ('accepted','approaching','at_pickup') and r.eta_max_s <= 240
      and p.recorded_at > now() - interval '90 seconds',
    'reliable_eta', coalesce(p.recorded_at > now() - interval '30 seconds', false)
  )
  from public.seat_requests r
  join private.request_details d on d.request_id = r.id
  join public.driver_sessions s on s.id = d.session_id
  join public.profiles driver on driver.id = s.driver_id
  join public.profiles rider on rider.id = d.rider_id
  join private.vehicle_assignments a on a.vehicle_id = r.vehicle_id
  join public.line_shapes sh on sh.line_id = r.line_id
  left join public.vehicle_positions_latest p on p.vehicle_id = r.vehicle_id
  where r.id = get_trip.request_id and private.request_visible(r.id, auth.uid());
$$;

create function public.driver_inbox() returns setof jsonb
language sql stable security definer set search_path = pg_catalog, public, private as $$
  select public.get_trip(r.id) from public.seat_requests r
  join private.request_details d on d.request_id = r.id
  join public.driver_sessions s on s.id = d.session_id
  where s.driver_id = auth.uid() and s.ended_at is null
    and (r.status in ('accepted','approaching','at_pickup','onboard')
      or (r.status = 'searching' and r.expires_at > now())
      or (r.status = 'cancelled' and r.cancel_reason like 'rider_%'
        and r.completed_at > now() - interval '2 minutes'))
  order by r.pickup_fraction, r.created_at;
$$;

create function public.active_rider_trip() returns uuid
language sql stable security definer set search_path = pg_catalog, public, private as $$
  select r.id from public.seat_requests r join private.request_details d on d.request_id = r.id
  where d.rider_id = auth.uid() and r.status in ('searching','accepted','approaching','at_pickup','onboard')
  order by r.created_at desc limit 1;
$$;

create function public.pickup_alert_token(request_id uuid) returns uuid
language sql stable security definer set search_path = pg_catalog, public, private as $$
  select d.pickup_alert_token from private.request_details d
  join public.seat_requests r on r.id = d.request_id
  where r.id = pickup_alert_token.request_id and d.rider_id = auth.uid()
    and r.status in ('searching','accepted','approaching','at_pickup');
$$;

create function public.poll_pickup_alert(token uuid) returns jsonb
language sql stable security definer set search_path = pg_catalog, public, private as $$
  select coalesce((
    select jsonb_build_object(
      'state', case
        when r.status in ('accepted','approaching','at_pickup') and r.eta_max_s <= 240
          and p.recorded_at > now() - interval '90 seconds' then 'ready'
        when r.status in ('accepted','approaching','at_pickup')
          or (r.status = 'searching' and r.expires_at > now()) then 'monitor'
        else 'stop' end,
      'line_code', l.code
    )
    from private.request_details d join public.seat_requests r on r.id = d.request_id
    join public.lines l on l.id = r.line_id
    left join public.vehicle_positions_latest p on p.vehicle_id = r.vehicle_id
    where d.pickup_alert_token = token and r.created_at > now() - interval '2 hours'
  ), '{"state":"stop"}'::jsonb);
$$;

revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.request_visible(uuid, uuid) to authenticated;
revoke all on function public.map_network(), public.search_trip(double precision, double precision, double precision, double precision, integer),
  public.driver_vehicles(), public.get_trip(uuid), public.driver_inbox(), public.active_rider_trip(),
  public.pickup_alert_token(uuid), public.poll_pickup_alert(uuid) from public, anon, authenticated;
grant execute on function public.map_network(), public.search_trip(double precision, double precision, double precision, double precision, integer),
  public.driver_vehicles(), public.get_trip(uuid), public.driver_inbox(), public.active_rider_trip(),
  public.pickup_alert_token(uuid) to authenticated;
grant execute on function public.poll_pickup_alert(uuid) to anon, authenticated;
