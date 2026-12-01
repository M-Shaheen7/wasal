-- Coordinates here exercise PostGIS in an isolated database. They are never imported or served by Wasal.
begin;

insert into auth.users(id) values
  ('00000000-0000-4000-8000-000000000001'),
  ('00000000-0000-4000-8000-000000000002'),
  ('00000000-0000-4000-8000-000000000003');
insert into public.profiles(id, display_name) values
  ('00000000-0000-4000-8000-000000000001','Test Rider'),
  ('00000000-0000-4000-8000-000000000002','Test Driver'),
  ('00000000-0000-4000-8000-000000000003','Test Stranger');

insert into public.lines(id,external_id,code,type,name_en,name_ar,color,source,is_pilot) values
  ('10000000-0000-4000-8000-000000000001','test-route','T1','microbus','Test','اختبار','#087F73','recorded',true);
insert into public.line_shapes(line_id, geom, length_m) values
  ('10000000-0000-4000-8000-000000000001',
   'SRID=4326;LINESTRING(31.20 30.05,31.25 30.05)'::extensions.geography,4823);
insert into public.stops(id,name_en,name_ar,geom,is_safe_pickup) values
  ('20000000-0000-4000-8000-000000000001','Pickup','ركوب',private.point(31.22,30.05),true),
  ('20000000-0000-4000-8000-000000000002','Dropoff','نزول',private.point(31.24,30.05),true);
insert into public.line_stops values
  ('10000000-0000-4000-8000-000000000001',0,'20000000-0000-4000-8000-000000000001',0.4),
  ('10000000-0000-4000-8000-000000000001',1,'20000000-0000-4000-8000-000000000002',0.8);

do $$
declare
  rider uuid := '00000000-0000-4000-8000-000000000001';
  driver uuid := '00000000-0000-4000-8000-000000000002';
  stranger uuid := '00000000-0000-4000-8000-000000000003';
  route uuid := '10000000-0000-4000-8000-000000000001';
  vehicle uuid;
  shift public.driver_sessions;
  trip uuid;
  second_trip uuid;
  token uuid;
  found_trip jsonb;
  candidate jsonb;
begin
  if public.seed_sim_fleet() <> 6 or public.simulator_tick() <> 6 then raise exception 'SIM fleet failed'; end if;
  vehicle := public.provision_demo(driver,'Driver Test',true,route,'TEST',5);
  perform set_config('request.jwt.claim.sub',driver::text,true);
  shift := public.start_shift(route,vehicle,5);
  perform public.post_positions(shift.id,jsonb_build_array(jsonb_build_object(
    'lng',31.21,'lat',30.05,'heading',90,'speed_mps',0,'recorded_at',shift.started_at - interval '500 milliseconds')));
  if (select count(*) from public.vehicle_positions_latest where vehicle_id=vehicle) <> 1 then raise exception 'GPS missing'; end if;
  if (select recorded_at from public.vehicle_positions_latest where vehicle_id=vehicle) <> shift.started_at then
    raise exception 'Small device clock difference was not normalized to shift start';
  end if;
  if (select eta_max_s from private.vehicle_eta(vehicle,1000)) < (select eta_min_s from private.vehicle_eta(vehicle,1000)) then
    raise exception 'ETA inverted';
  end if;

  perform set_config('request.jwt.claim.sub',rider::text,true);
  candidate := public.search_trip(31.22,30.05,31.24,30.05,2)->'vehicles'->0;
  if candidate is null or candidate->>'vehicle_id' <> vehicle::text or candidate->>'can_request' <> 'true'
    then raise exception 'Forward match failed: %', candidate; end if;
  if jsonb_array_length(public.search_trip(31.24,30.05,31.22,30.05,2)->'vehicles') <> 0 then
    raise exception 'Reverse match escaped filter';
  end if;
  if jsonb_array_length(public.search_trip(31.22,30.06,31.24,30.05,2)->'vehicles') <> 0 then
    raise exception 'Tolerance escaped filter';
  end if;
  trip := public.request_seat(vehicle,31.22,30.05,31.24,30.05,2);
  token := public.pickup_alert_token(trip);
  if token is null or public.poll_pickup_alert(token)->>'state' <> 'monitor' then raise exception 'Missing alert capability'; end if;
  if public.get_trip(trip)->>'plate' is not null then raise exception 'Leaked plate before acceptance'; end if;
  perform set_config('wasal.test_request_id',trip::text,true);

  perform set_config('request.jwt.claim.sub',stranger::text,true);
  if public.get_trip(trip) is not null or public.pickup_alert_token(trip) is not null then raise exception 'Leaked another rider trip'; end if;
  perform set_config('request.jwt.claim.sub',driver::text,true);
  update public.vehicle_positions_latest set speed_mps=3 where vehicle_id=vehicle;
  begin
    perform public.accept_request(trip);
    raise exception 'Accepted while moving';
  exception when raise_exception then
    if sqlerrm <> 'STOP_SAFELY' then raise; end if;
  end;
  update public.vehicle_positions_latest set speed_mps=0 where vehicle_id=vehicle;
  perform public.accept_request(trip);
  begin
    perform public.accept_request(trip);
    raise exception 'Accepted the same request twice';
  exception when raise_exception then
    if sqlerrm <> 'REQUEST_CLOSED' then raise; end if;
  end;
  if (select seats_free from public.vehicles where id=vehicle) <> 3 then raise exception 'Seat reservation incorrect'; end if;
  if public.update_seats(100) <> 12 then raise exception 'Capacity did not account for the reservaton'; end if;
  if public.update_seats(-100) <> 0 then raise exception 'Negative seats were permitted'; end if;

  perform set_config('request.jwt.claim.sub',rider::text,true);
  found_trip := public.get_trip(trip);
  if found_trip->>'plate' <> 'TEST' or found_trip->>'driver_first_name' <> 'Driver' then
    raise exception 'Accepted trip identity missing';
  end if;
  if not exists (
    select 1 from jsonb_array_elements(public.search_trip(31.22,30.05,31.24,30.05,1)->'vehicles') result
    where result->>'vehicle_id'=vehicle::text and result->>'can_request'='false' and result->>'seats_free'='0'
  ) then raise exception 'Full vehicle disappeared'; end if;
  begin
    perform public.advance_trip(trip,'cancelled');
    raise exception 'Cancellation accepted without reason';
  exception when raise_exception then
    if sqlerrm <> 'INVALID_TRANSITION' then raise; end if;
  end;
  perform public.advance_trip(trip,'cancelled','plans_changed');
  perform public.advance_trip(trip,'cancelled','plans_changed');
  if (select seats_free from public.vehicles where id=vehicle) <> 2 then raise exception 'Seats not released exactly once'; end if;
  if public.get_trip(trip)->>'plate' is not null or public.poll_pickup_alert(token)->>'state' <> 'stop' then
    raise exception 'Terminal trip still shares identity or alert';
  end if;

  second_trip := public.request_seat(vehicle,31.22,30.05,31.24,30.05,1);
  update public.seat_requests set created_at=now()-interval '121 seconds',expires_at=now()-interval '1 second'
    where id=second_trip;
  if public.get_trip(second_trip)->>'status' <> 'expired' then raise exception 'Expiry waited for cron'; end if;
  perform private.expire_requests();
  if (select status from public.seat_requests where id=second_trip) <> 'expired' then raise exception 'Expiry sweep failed'; end if;
  update public.vehicle_positions_latest set recorded_at=now()-interval '91 seconds' where vehicle_id=vehicle;
  if exists (
    select 1 from jsonb_array_elements(public.search_trip(31.22,30.05,31.24,30.05,1)->'vehicles') result
    where result->>'vehicle_id'=vehicle::text
  ) then raise exception 'Stale vehicle matched'; end if;
  update public.vehicle_positions_latest set recorded_at=clock_timestamp() where vehicle_id=vehicle;

  second_trip := public.request_seat(vehicle,31.22,30.05,31.24,30.05,1);
  token := public.pickup_alert_token(second_trip);
  perform set_config('request.jwt.claim.sub',driver::text,true);
  perform public.accept_request(second_trip);
  perform public.post_positions(shift.id,jsonb_build_array(jsonb_build_object(
    'lng',31.22,'lat',30.05,'heading',90,'speed_mps',0,'recorded_at',clock_timestamp())));
  if (select status from public.seat_requests where id=second_trip) <> 'at_pickup'
    then raise exception 'GPS did not advance trip to pickup'; end if;
  if public.poll_pickup_alert(token)->>'state' <> 'ready'
    then raise exception 'Fresh pickup ETA did not trigger the alert'; end if;
  perform public.advance_trip(second_trip,'onboard');
  if public.poll_pickup_alert(token)->>'state' <> 'stop'
    then raise exception 'Alert monitor did not stop after boarding'; end if;
  perform public.post_positions(shift.id,jsonb_build_array(jsonb_build_object(
    'lng',31.24,'lat',30.05,'heading',90,'speed_mps',0,'recorded_at',clock_timestamp())));
  if (select status from public.seat_requests where id=second_trip) <> 'completed'
    then raise exception 'GPS did not complete trip'; end if;

  perform public.demo_reset();
  if (select seats_free from public.vehicles where id=vehicle) <> 5 then raise exception 'Demo seats not reset'; end if;
  perform public.end_shift();
  if exists(select 1 from public.vehicle_positions_latest where vehicle_id=vehicle) then
    raise exception 'Location remained after end shift';
  end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
do $$
begin
  if (select count(*) from public.seat_requests) <> 3 then raise exception 'Rider RLS hid own requests'; end if;
  if has_table_privilege('authenticated','public.seat_requests','UPDATE') then raise exception 'Direct request updates permitted'; end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
do $$
begin
  if exists(select 1 from public.seat_requests) then raise exception 'Cross-rider RLS leaked requests'; end if;
  if has_schema_privilege('authenticated','private','USAGE') then raise exception 'Leaked private schema'; end if;
end $$;

rollback;
