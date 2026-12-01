import { parseArgs } from "node:util";
import { serverClient } from "./server-client.ts";

const { values } = parseArgs({
  options: {
    user: { type: "string" },
    name: { type: "string" },
    line: { type: "string" },
    plate: { type: "string" },
    seats: { type: "string", default: "5" },
    reset: { type: "boolean" },
  },
});
if (
  !values.user ||
  !values.name ||
  Boolean(values.line) !== Boolean(values.plate)
) {
  throw new Error(
    "Use --user and --name, plus --line and --plate for a driver",
  );
}
const seats = Number(values.seats);
if (!Number.isInteger(seats) || seats < 0)
  throw new Error("Provide a nonnegative seat count");
const client = serverClient();
let lineId: string | null = null;
if (values.line) {
  const { data, error } = await client
    .from("lines")
    .select("id")
    .eq("external_id", values.line)
    .eq("is_pilot", true)
    .single();
  if (error || !data) throw new Error("Pilot route external ID was not found");
  lineId = data.id;
}
const { data, error } = await client.rpc("provision_demo", {
  user_id: values.user,
  first_name: values.name,
  demo_operator: Boolean(values.reset),
  pilot_line: lineId,
  vehicle_plate: values.plate ?? null,
  starting_seats: seats,
});
if (error) throw error;
console.log({ vehicleId: data ?? null, demoReset: Boolean(values.reset) });
