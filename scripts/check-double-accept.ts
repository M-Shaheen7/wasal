import { createClient } from "@supabase/supabase-js";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    request: { type: "string" },
  },
});
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const token = process.env.WASAL_TEST_DRIVER_ACCESS_TOKEN;
if (!url || !key || !token || !values.request) {
  throw new Error(
    "Provide a dedicated test request ID and a current test driver access token through the environment",
  );
}
function driver() {
  return createClient(url as string, key as string, {
    accessToken: async () => token as string,
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
const results = await Promise.all(
  [driver(), driver()].map((client) =>
    client.rpc("accept_request", { request_id: values.request }),
  ),
);
const successful = results.filter(({ error }) => !error).length;
const rejected = results.filter(({ error }) =>
  error?.message.includes("REQUEST_CLOSED"),
).length;
console.log({ successful, alreadyClosed: rejected });
if (successful !== 1 || rejected !== 1) {
  throw new Error("Expected one acceptance and one REQUEST_CLOSED result");
}
