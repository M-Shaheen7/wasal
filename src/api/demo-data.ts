import type { Coordinate, Line, Network, Stop, Vehicle } from "./types";

const places = {
  tahrir: ["Tahrir Square", "ميدان التحرير", [31.2357, 30.0444]],
  opera: ["Opera Square", "ميدان الأوبرا", [31.2249, 30.0432]],
  dokki: ["Dokki", "الدقي", [31.2125, 30.0385]],
  abdeen: ["Abdeen Square", "ميدان عابدين", [31.2494, 30.0408]],
  ataba: ["Ataba", "العتبة", [31.2469, 30.0522]],
} satisfies Record<string, [string, string, Coordinate]>;

const westStops = ["tahrir", "opera", "dokki"] as const;
const eastStops = ["tahrir", "abdeen", "ataba"] as const;
export const demoRouteStops: Record<string, readonly (keyof typeof places)[]> =
  {
    "demo-west": westStops,
    "demo-east": eastStops,
  };

const lines: Line[] = [
  {
    id: "demo-west",
    type: "microbus",
    code: "M1",
    name_en: "Tahrir to Dokki",
    name_ar: "التحرير إلى الدقي",
    color: "#007E76",
    fare_egp_est: 10,
    coordinates: [
      places.tahrir[2],
      [31.2316, 30.0453],
      [31.2261, 30.0448],
      places.opera[2],
      [31.2183, 30.0411],
      places.dokki[2],
    ],
  },
  {
    id: "demo-east",
    type: "bus",
    code: "B2",
    name_en: "Tahrir to Ataba",
    name_ar: "التحرير إلى العتبة",
    color: "#A55122",
    fare_egp_est: 12,
    coordinates: [
      places.tahrir[2],
      [31.2401, 30.0418],
      [31.2448, 30.0399],
      places.abdeen[2],
      [31.2492, 30.0474],
      places.ataba[2],
    ],
  },
];

function stopAt(id: keyof typeof places): Stop {
  const [name_en, name_ar, coordinates] = places[id];
  return {
    id,
    name_en,
    name_ar,
    coordinates,
    is_safe_pickup: true,
    line_ids: Object.entries(demoRouteStops)
      .filter(([, ids]) => ids.some((stop) => stop === id))
      .map(([lineId]) => lineId),
  };
}

export const demoNetwork: Network = {
  lines,
  stops: (Object.keys(places) as (keyof typeof places)[]).map(stopAt),
};
export const demoPickup = stopAt("tahrir");
export const demoDropoff = stopAt("dokki");
export const demoVehicleId = "demo-driver";
export const demoAccountId = "wasal-local-demo";

export const demoFleet: Vehicle[] = [
  {
    id: demoVehicleId,
    line_id: "demo-west",
    type: "microbus",
    capacity: 14,
    seats_free: 5,
    is_simulated: true,
  },
  {
    id: "demo-microbus",
    line_id: "demo-west",
    type: "microbus",
    capacity: 14,
    seats_free: 7,
    is_simulated: true,
  },
  {
    id: "demo-bus",
    line_id: "demo-east",
    type: "bus",
    capacity: 40,
    seats_free: 12,
    is_simulated: true,
  },
];
