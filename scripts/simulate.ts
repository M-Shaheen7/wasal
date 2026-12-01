import { setTimeout as sleep } from "node:timers/promises";
import { serverClient } from "./server-client.ts";

const supabase = serverClient();
let stopped = false;
process.on("SIGINT", () => {
  stopped = true;
});
process.on("SIGTERM", () => {
  stopped = true;
});
const seed = await supabase.rpc("seed_sim_fleet");
if (seed.error) throw seed.error;
if (!seed.data)
  throw new Error(
    "Import a verified pilot network before running the simulator",
  );
console.log(`Starting ${seed.data} SIM vehicles`);
const once = process.argv.includes("--once");
do {
  const start = Date.now();
  const { data, error } = await supabase.rpc("simulator_tick");
  if (error) {
    console.error(`Simulator tick failed: ${error.message}`);
    if (once) process.exitCode = 1;
  } else if (once) console.log({ updated: data });
  if (!once && !stopped) await sleep(Math.max(0, 3000 - (Date.now() - start)));
} while (!once && !stopped);
