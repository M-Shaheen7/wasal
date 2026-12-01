create extension if not exists pg_cron;
select cron.schedule('wasal-expire-requests', '30 seconds', 'select private.expire_requests()');
select cron.schedule('wasal-purge-locations', '17 * * * *', 'select private.purge_locations()');
