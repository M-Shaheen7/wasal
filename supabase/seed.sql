-- Import a team-verified pilot network before seeding vehicles. No Cairo
-- shape, stop, fare, plate or business is asserted by an empty checkout.
select public.seed_sim_fleet();
