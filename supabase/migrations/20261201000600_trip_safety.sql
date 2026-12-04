alter table private.request_details add column share_expires_at timestamptz;

create function private.trip_shareable(status public.request_status, request_expiry timestamptz)
returns boolean language sql stable set search_path = pg_catalog, public as $$
  select status in ('accepted','approaching','at_pickup','onboard')
    or (status = 'searching' and request_expiry > now());
$$;

create function public.create_share_link(request_id uuid) returns uuid
language sql volatile security definer set search_path = pg_catalog, public, private as $$
  update private.request_details d
  set share_token = case when d.share_expires_at > now() and d.share_token is not null
      then d.share_token else gen_random_uuid() end,
    share_expires_at = case when d.share_expires_at > now() and d.share_token is not null
      then d.share_expires_at else now() + interval '2 hours' end
  from public.seat_requests r
  where d.request_id = create_share_link.request_id and r.id = d.request_id
    and d.rider_id = auth.uid() and private.trip_shareable(r.status, r.expires_at)
  returning d.share_token;
$$;

create function public.trip_share_active(request_id uuid) returns boolean
language sql stable security definer set search_path = pg_catalog, public, private as $$
  select exists (
    select 1 from private.request_details d
    join public.seat_requests r on r.id = d.request_id
    where d.request_id = trip_share_active.request_id and d.rider_id = auth.uid()
      and d.share_token is not null and d.share_expires_at > now()
      and private.trip_shareable(r.status, r.expires_at)
  );
$$;

create function public.stop_trip_share(request_id uuid) returns void
language sql volatile security definer set search_path = pg_catalog, public, private as $$
  update private.request_details d set share_token = null, share_expires_at = null
  where d.request_id = stop_trip_share.request_id and d.rider_id = auth.uid();
$$;

create function public.poll_shared_trip(token uuid) returns jsonb
language sql stable security definer set search_path = pg_catalog, public, private, extensions as $$
  select coalesce((
    select jsonb_build_object(
      'state', 'active',
      'status', r.status,
      'line', l.code,
      'pickup', jsonb_build_object(
        'name_en', pickup.name_en, 'name_ar', pickup.name_ar,
        'point', jsonb_build_array(st_x(pickup.geom::geometry), st_y(pickup.geom::geometry))
      ),
      'dropoff', jsonb_build_object(
        'name_en', dropoff.name_en, 'name_ar', dropoff.name_ar,
        'point', jsonb_build_array(st_x(dropoff.geom::geometry), st_y(dropoff.geom::geometry))
      ),
      'route', st_asgeojson(st_linesubstring(sh.geom::geometry, r.pickup_fraction, r.dropoff_fraction), 6, 0)::jsonb->'coordinates',
      'position', case when p.vehicle_id is not null then jsonb_build_array(p.longitude, p.latitude) end,
      'updated_at', p.recorded_at
    )
    from private.request_details d
    join public.seat_requests r on r.id = d.request_id
    join public.driver_sessions s on s.id = d.session_id and s.ended_at is null
    join public.lines l on l.id = r.line_id
    join public.stops pickup on pickup.id = r.pickup_stop_id
    join public.stops dropoff on dropoff.id = r.dropoff_stop_id
    join public.line_shapes sh on sh.line_id = r.line_id
    left join public.vehicle_positions_latest p on p.vehicle_id = r.vehicle_id
      and p.recorded_at > now() - interval '90 seconds'
      and p.recorded_at >= s.started_at - interval '10 seconds'
    where d.share_token = poll_shared_trip.token and d.share_expires_at > now()
      and private.trip_shareable(r.status, r.expires_at)
  ), '{"state":"ended"}'::jsonb);
$$;

create function public.trigger_sos() returns jsonb
language plpgsql volatile security definer set search_path = pg_catalog, public, extensions as $$
declare
  shift public.driver_sessions;
  point geography;
  safe_stop uuid;
  incident_id uuid;
begin
  select * into shift from public.driver_sessions s
  where s.driver_id = auth.uid() and s.ended_at is null;
  if not found then raise exception 'NOT_YOUR_SHIFT'; end if;

  select p.geom into point from public.vehicle_positions_latest p
  where p.vehicle_id = shift.vehicle_id and p.source = 'driver'
    and p.recorded_at >= shift.started_at - interval '10 seconds'
    and p.recorded_at > now() - interval '90 seconds';
  if not found then raise exception 'LOCATION_UNAVAILABLE'; end if;

  select s.id into safe_stop from public.stops s
  where s.is_safe_pickup order by s.geom <-> point limit 1;
  insert into public.incidents (vehicle_id, driver_id, geom, nearest_safe_stop_id)
  values (shift.vehicle_id, shift.driver_id, point, safe_stop) returning id into incident_id;
  return jsonb_build_object('id', incident_id, 'nearest_safe_stop_id', safe_stop);
end;
$$;

revoke all on function private.trip_shareable(public.request_status, timestamptz)
  from public, anon, authenticated;
revoke all on function public.create_share_link(uuid), public.trip_share_active(uuid),
  public.stop_trip_share(uuid), public.poll_shared_trip(uuid), public.trigger_sos()
  from public, anon, authenticated;
grant execute on function public.create_share_link(uuid), public.trip_share_active(uuid),
  public.stop_trip_share(uuid), public.trigger_sos() to authenticated;
grant execute on function public.poll_shared_trip(uuid) to anon, authenticated;
