set search_path = public, extensions, pg_catalog;

create function private.lock_request_vehicle(target uuid) returns public.vehicles
language sql volatile security definer set search_path = pg_catalog, public as $$
  select v.* from public.vehicles v join public.seat_requests r on r.vehicle_id = v.id
  where r.id = target for update of v;
$$;

create function private.require_stationary(vehicle uuid, actor uuid) returns void
language plpgsql stable security definer set search_path = pg_catalog, public as $$
begin
  if actor is null or not exists (
    select 1 from public.driver_sessions s where s.vehicle_id = vehicle
      and s.driver_id = actor and s.ended_at is null
  ) then raise exception 'NOT_YOUR_SHIFT'; end if;
  if not exists (
    select 1 from public.vehicle_positions_latest p where p.vehicle_id = vehicle
      and p.source = 'driver' and p.speed_mps between 0 and 2
      and p.recorded_at > clock_timestamp() - interval '20 seconds'
  ) then raise exception 'STOP_SAFELY'; end if;
end;
$$;

create function public.start_shift(target_line uuid, target_vehicle uuid, free_seats integer)
returns public.driver_sessions language plpgsql security definer
set search_path = pg_catalog, public, private as $$
declare vehicle public.vehicles; shift public.driver_sessions;
begin
  select * into vehicle from public.vehicles where id = target_vehicle for update;
  if not found or vehicle.is_simulated or vehicle.line_id <> target_line or not exists (
    select 1 from private.vehicle_assignments
    where vehicle_id = target_vehicle and driver_id = auth.uid()
  ) then raise exception 'VEHICLE_NOT_ASSIGNED'; end if;
  if free_seats is null or free_seats not between 0 and vehicle.capacity then
    raise exception 'INVALID_SEATS';
  end if;
  insert into public.driver_sessions(driver_id, vehicle_id, line_id)
    values (auth.uid(), target_vehicle, target_line) returning * into shift;
  update public.vehicles set seats_free = free_seats, seats_updated_at = now() where id = target_vehicle;
  return shift;
end;
$$;

create function public.request_seat(
  target_vehicle uuid, origin_lon double precision, origin_lat double precision,
  destination_lon double precision, destination_lat double precision, passengers integer
) returns uuid language plpgsql security definer
set search_path = pg_catalog, public, private, extensions as $$
declare
  origin extensions.geography := private.point(origin_lon, origin_lat);
  destination extensions.geography := private.point(destination_lon, destination_lat);
  candidate record;
  request_id uuid;
  shift_id uuid;
  actor uuid := auth.uid();
begin
  if actor is null or passengers is null or passengers not between 1 and 4 then
    raise exception 'INVALID_SEARCH';
  end if;
  perform 1 from public.profiles where id = actor for update;
  if not found then raise exception 'INVALID_PROFILE'; end if;
  if exists (
    select 1 from public.seat_requests r join private.request_details d on d.request_id = r.id
    where d.rider_id = actor and (r.status in ('accepted','approaching','at_pickup','onboard')
      or (r.status = 'searching' and r.expires_at > now()))
  ) then raise exception 'ACTIVE_REQUEST'; end if;

  perform 1 from public.vehicles where id = target_vehicle for update;
  select * into candidate from private.trip_candidates(origin, destination, passengers) c
  where c.vehicle_id = target_vehicle and c.can_request;
  if not found then raise exception 'VEHICLE_UNAVAILABLE'; end if;
  select id into shift_id from public.driver_sessions where vehicle_id = target_vehicle
    and ended_at is null and driver_id <> actor;
  if not found then raise exception 'VEHICLE_UNAVAILABLE'; end if;

  insert into public.seat_requests (
    line_id, vehicle_id, pickup_stop_id, dropoff_stop_id, pickup_fraction, dropoff_fraction,
    passengers, eta_min_s, eta_max_s, expires_at
  ) values (candidate.line_id, target_vehicle, candidate.pickup_id, candidate.dropoff_id,
    candidate.pickup_fraction, candidate.dropoff_fraction, passengers, candidate.eta_min_s,
    candidate.eta_max_s, now() + interval '120 seconds')
  returning id into request_id;
  insert into private.request_details (request_id, rider_id, session_id, origin, destination)
    values (request_id, actor, shift_id, origin, destination);
  return request_id;
end;
$$;

create function public.accept_request(request_id uuid) returns void
language plpgsql security definer set search_path = pg_catalog, public, private as $$
declare vehicle public.vehicles; request public.seat_requests;
begin
  select * into vehicle from private.lock_request_vehicle(request_id);
  perform private.require_stationary(vehicle.id, auth.uid());
  select * into request from public.seat_requests where id = request_id for update;
  if not exists (select 1 from private.request_details d join public.driver_sessions s on s.id = d.session_id
    where d.request_id = accept_request.request_id and s.driver_id = auth.uid() and s.ended_at is null)
    then raise exception 'NOT_YOUR_SHIFT'; end if;
  if not found or request.status <> 'searching' or request.expires_at <= clock_timestamp() then
    raise exception 'REQUEST_CLOSED';
  end if;
  if vehicle.seats_free < request.passengers then raise exception 'VEHICLE_FULL'; end if;
  update public.vehicles set seats_free = seats_free - request.passengers, seats_updated_at = now()
    where id = vehicle.id;
  update public.seat_requests set status = 'accepted', accepted_at = now() where id = request.id;
end;
$$;

create function public.skip_request(request_id uuid) returns void
language plpgsql security definer set search_path = pg_catalog, public, private as $$
declare vehicle public.vehicles;
begin
  select * into vehicle from private.lock_request_vehicle(request_id);
  perform private.require_stationary(vehicle.id, auth.uid());
  update public.seat_requests r set status = 'expired', cancel_reason = 'driver_skipped', completed_at = now()
  where r.id = request_id and r.status = 'searching' and r.expires_at > clock_timestamp()
    and exists (select 1 from private.request_details d join public.driver_sessions s on s.id = d.session_id
      where d.request_id = r.id and s.driver_id = auth.uid() and s.ended_at is null);
  if not found then raise exception 'REQUEST_CLOSED'; end if;
end;
$$;

create function public.advance_trip(request_id uuid, to_status public.request_status, reason text default null)
returns void language plpgsql security definer set search_path = pg_catalog, public, private as $$
declare
  vehicle public.vehicles;
  request public.seat_requests;
  actor uuid := auth.uid();
  is_rider boolean;
  is_driver boolean;
begin
  select * into vehicle from private.lock_request_vehicle(request_id);
  select * into request from public.seat_requests where id = request_id for update;
  select d.rider_id = actor, s.driver_id = actor and s.ended_at is null into is_rider, is_driver
  from private.request_details d join public.driver_sessions s on s.id = d.session_id
  where d.request_id = request.id;
  if actor is null or not coalesce(is_rider or is_driver, false) or to_status is null then
    raise exception 'TRIP_FORBIDDEN';
  end if;
  if request.status = to_status then return; end if;
  if not (
    (to_status = 'cancelled' and is_rider and reason is not null and reason in ('plans_changed','other')
      and (request.status in ('accepted','approaching','at_pickup')
        or (request.status = 'searching' and request.expires_at > clock_timestamp())))
    or (to_status = 'onboard' and request.status = 'at_pickup')
    or (to_status = 'completed' and request.status = 'onboard')
    or (to_status = 'no_show' and is_driver and request.status = 'at_pickup')
  ) then raise exception 'INVALID_TRANSITION'; end if;
  if is_driver and not is_rider then perform private.require_stationary(vehicle.id, actor); end if;
  if to_status in ('completed','cancelled','no_show') and request.accepted_at is not null then
    update public.vehicles set seats_free = least(capacity, seats_free + request.passengers), seats_updated_at = now()
      where id = vehicle.id;
  end if;
  update public.seat_requests set status = to_status,
    cancel_reason = case when to_status = 'cancelled' then 'rider_' || reason end,
    boarded_at = case when to_status = 'onboard' then now() else boarded_at end,
    completed_at = case when to_status in ('completed','cancelled','no_show') then now() end
  where id = request.id;
end;
$$;

create function public.update_seats(delta integer) returns integer
language plpgsql security definer set search_path = pg_catalog, public as $$
declare vehicle public.vehicles; reserved integer; result integer;
begin
  select v.* into vehicle from public.vehicles v join public.driver_sessions s on s.vehicle_id = v.id
  where s.driver_id = auth.uid() and s.ended_at is null for update of v;
  if not found or delta is null then raise exception 'NOT_YOUR_SHIFT'; end if;
  select coalesce(sum(passengers), 0)::integer into reserved from public.seat_requests
    where vehicle_id = vehicle.id and status in ('accepted','approaching','at_pickup','onboard');
  update public.vehicles set seats_free = greatest(0, least(capacity - reserved, seats_free::bigint + delta)),
    seats_updated_at = now() where id = vehicle.id returning seats_free into result;
  return result;
end;
$$;

create function public.end_shift() returns void
language plpgsql security definer set search_path = pg_catalog, public, private as $$
declare shift public.driver_sessions; released integer;
begin
  select s.* into shift from public.driver_sessions s join public.vehicles v on v.id = s.vehicle_id
    where s.driver_id = auth.uid() and s.ended_at is null for update of v;
  if not found then return; end if;
  with cancelled as (
    update public.seat_requests r set status = 'cancelled', cancel_reason = 'shift_ended', completed_at = now()
    from private.request_details d where d.request_id = r.id and d.session_id = shift.id
      and r.status in ('searching','accepted','approaching','at_pickup','onboard')
    returning r.passengers, r.accepted_at
  )
  select coalesce(sum(passengers) filter (where accepted_at is not null), 0)::integer into released from cancelled;
  update public.vehicles set seats_free = least(capacity, seats_free + released), seats_updated_at = now()
    where id = shift.vehicle_id;
  update public.driver_sessions set ended_at = now() where id = shift.id and ended_at is null;
  delete from public.vehicle_positions_latest where vehicle_id = shift.vehicle_id;
end;
$$;

create function private.refresh_trips(vehicle uuid, location extensions.geography, progress double precision, length_m double precision)
returns void language plpgsql security definer set search_path = pg_catalog, public, private, extensions as $$
declare finished integer;
begin
  update public.seat_requests r set eta_min_s = eta.eta_min_s, eta_max_s = eta.eta_max_s
  from public.seat_requests candidate
  cross join lateral private.vehicle_eta(vehicle, (candidate.pickup_fraction - progress) * length_m) eta
  where r.id = candidate.id and r.vehicle_id = vehicle and r.status in ('searching','accepted','approaching','at_pickup')
    and (r.eta_min_s, r.eta_max_s) is distinct from (eta.eta_min_s, eta.eta_max_s);
  update public.seat_requests r set status = 'approaching'
  from public.stops s where r.vehicle_id = vehicle and r.status = 'accepted'
    and s.id = r.pickup_stop_id and st_dwithin(s.geom, location, 1500);
  update public.seat_requests r set status = 'at_pickup'
  from public.stops s where r.vehicle_id = vehicle and r.status = 'approaching'
    and s.id = r.pickup_stop_id and st_dwithin(s.geom, location, 60);
  with completed as (
    update public.seat_requests r set status = 'completed', completed_at = now()
    from public.stops s where r.vehicle_id = vehicle and r.status = 'onboard'
      and s.id = r.dropoff_stop_id and st_dwithin(s.geom, location, 150)
    returning r.passengers
  )
  select coalesce(sum(passengers), 0)::integer into finished from completed;
  if finished > 0 then
    update public.vehicles set seats_free = least(capacity, seats_free + finished), seats_updated_at = now()
      where id = vehicle;
  end if;
end;
$$;

create function public.post_positions(session_id uuid, points jsonb) returns timestamptz
language plpgsql security definer set search_path = pg_catalog, public, private, extensions as $$
declare
  shift public.driver_sessions;
  route public.line_shapes;
  point record;
  gps extensions.geography;
  snapped extensions.geography;
  progress double precision;
  newest timestamptz;
  received timestamptz := clock_timestamp();
begin
  if jsonb_typeof(points) is distinct from 'array' or jsonb_array_length(points) not between 1 and 50 then
    raise exception 'INVALID_POINTS';
  end if;
  select s.* into shift from public.driver_sessions s join public.vehicles v on v.id = s.vehicle_id
    where s.id = session_id and s.driver_id = auth.uid() and s.ended_at is null for update of v;
  if not found or not exists (select 1 from public.driver_sessions s where s.id = shift.id and s.ended_at is null)
    then raise exception 'NOT_YOUR_SHIFT'; end if;
  select * into strict route from public.line_shapes where line_id = shift.line_id;
  select recorded_at into newest from public.vehicle_positions_latest where vehicle_id = shift.vehicle_id;
  for point in select * from jsonb_to_recordset(points) as p(
    lng double precision, lat double precision, heading double precision, speed_mps double precision, recorded_at timestamptz
  ) order by recorded_at loop
    if point.recorded_at is null or point.recorded_at < shift.started_at - interval '10 seconds'
      or point.recorded_at < received - interval '24 hours' or point.recorded_at > received + interval '10 seconds' then
      continue;
    end if;
    -- The device discards fixes captured before tracking began. Normalize
    -- small clock differences to the server's shift boundary.
    point.recorded_at := greatest(point.recorded_at, shift.started_at);
    gps := private.point(point.lng, point.lat);
    insert into public.vehicle_positions (vehicle_id, geom, speed_mps, recorded_at)
      values (shift.vehicle_id, gps, point.speed_mps, point.recorded_at) on conflict do nothing;
    if newest is not null and point.recorded_at <= newest then continue; end if;
    progress := st_linelocatepoint(route.geom::geometry, gps::geometry);
    snapped := st_lineinterpolatepoint(route.geom::geometry, progress)::geography;
    if not st_dwithin(gps, route.geom, 400) or point.recorded_at < received - interval '90 seconds' then
      delete from public.vehicle_positions_latest where vehicle_id = shift.vehicle_id;
      newest := point.recorded_at;
      continue;
    end if;
    insert into public.vehicle_positions_latest (vehicle_id, geom, heading, speed_mps, fraction, recorded_at, source)
      values (shift.vehicle_id, snapped, point.heading, point.speed_mps, progress, point.recorded_at, 'driver')
    on conflict (vehicle_id) do update set geom = excluded.geom, heading = excluded.heading,
      speed_mps = excluded.speed_mps, fraction = excluded.fraction, recorded_at = excluded.recorded_at, source = 'driver';
    newest := point.recorded_at;
    if newest > received - interval '30 seconds' then
      perform private.refresh_trips(shift.vehicle_id, gps, progress, route.length_m);
    end if;
  end loop;
  return newest;
end;
$$;

create function private.expire_requests() returns void
language sql set search_path = pg_catalog, public as $$
  update public.seat_requests set status = 'expired', completed_at = now()
  where status = 'searching' and expires_at <= now();
$$;

create function private.purge_locations() returns void
language sql set search_path = pg_catalog, public as $$
  delete from public.vehicle_positions where recorded_at < now() - interval '24 hours';
  delete from public.crowd_pings where recorded_at < now() - interval '24 hours';
  delete from public.vehicle_positions_latest where recorded_at < now() - interval '24 hours';
$$;

revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.request_visible(uuid, uuid) to authenticated;
revoke all on function public.start_shift(uuid, uuid, integer),
  public.request_seat(uuid, double precision, double precision, double precision, double precision, integer),
  public.accept_request(uuid), public.skip_request(uuid), public.advance_trip(uuid, public.request_status, text),
  public.update_seats(integer), public.end_shift(), public.post_positions(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.start_shift(uuid, uuid, integer),
  public.request_seat(uuid, double precision, double precision, double precision, double precision, integer),
  public.accept_request(uuid), public.skip_request(uuid), public.advance_trip(uuid, public.request_status, text),
  public.update_seats(integer), public.end_shift(), public.post_positions(uuid, jsonb) to authenticated;
