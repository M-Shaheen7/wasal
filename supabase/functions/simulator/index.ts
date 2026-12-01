import { createClient } from "npm:@supabase/supabase-js@2";

Deno.serve(async (request) => {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const secret = Deno.env.get("WASAL_SIMULATOR_SECRET");
  if (request.method !== "POST") return new Response(null, { status: 405 });
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response(null, { status: 401 });
  }
  if (!url || !key) return new Response(null, { status: 503 });
  const { data, error } = await createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  }).rpc("simulator_tick");
  if (error) return new Response(null, { status: 500 });
  return Response.json({ updated: data });
});
