const params = new URLSearchParams(location.hash.slice(1));
const lang = params.get("lang") === "ar" ? "ar" : "en";
document.documentElement.lang = lang;
document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";

const words = {
  en: {
    demo: "Demo preview",
    live: "Read-only trip sharing",
    demoNotice:
      "Simulated movement from the moment this link was created. Updates on the rider’s device stay on that device.",
    liveNotice: "Location updates while the rider’s sharing link is active.",
    waiting: "Waiting for the driver",
    accepted: "Seat reserved",
    approaching: "Vehicle approaching",
    at_pickup: "Vehicle at pickup",
    onboard: "On the way to drop-off",
    ended: "Trip sharing ended",
    closed: "This link has expired, sharing was stopped, or the trip ended.",
    invalid: "Open the full trip link sent from Wasal.",
    retrying: "Waiting for a connection",
    retry: "Trying to reconnect to this trip.",
    pickup: "Pickup",
    dropoff: "Drop-off",
    map: "Vehicle and route",
    noLocation: "Waiting for a vehicle location",
    openMap: "Open vehicle location on OpenStreetMap",
    metres: "m",
    kilometres: "km",
    awayPickup: "from pickup",
    awayDropoff: "from drop-off",
    age: (seconds) => `Updated ${seconds}s ago`,
  },
  ar: {
    demo: "معاينة تجريبية",
    live: "مشاركة الرحلة للعرض فقط",
    demoNotice:
      "حركة تجريبية من وقت إنشاء اللينك. التغييرات على جهاز الراكب بتفضل على جهازه.",
    liveNotice: "الموقع بيتحدّث طول ما لينك المشاركة شغّال.",
    waiting: "مستنّي رد السواق",
    accepted: "تم حجز كرسيك",
    approaching: "العربية في الطريق",
    at_pickup: "العربية عند المحطة",
    onboard: "في الطريق لنقطة النزول",
    ended: "مشاركة الرحلة انتهت",
    closed: "اللينك انتهى، أو المشاركة وقفت، أو الرحلة خلصت.",
    invalid: "افتح لينك الرحلة الكامل اللي اتبعت من وصل.",
    retrying: "مستني الاتصال",
    retry: "بنحاول نتصل بالرحلة تاني.",
    pickup: "نقطة الركوب",
    dropoff: "نقطة النزول",
    map: "العربية وخط السير",
    noLocation: "مستنيين موقع العربية",
    openMap: "افتح موقع العربية على OpenStreetMap",
    metres: "م",
    kilometres: "كم",
    awayPickup: "من نقطة الركوب",
    awayDropoff: "من نقطة النزول",
    age: (seconds) => `اتحدّث من ${seconds} ثانية`,
  },
}[lang];
const statuses = new Set([
  "searching",
  "accepted",
  "approaching",
  "at_pickup",
  "onboard",
]);
const number = new Intl.NumberFormat(lang === "ar" ? "ar-EG" : "en", {
  maximumFractionDigits: 1,
});
const get = (id) => document.getElementById(id);
const write = (id, value) => {
  get(id).textContent = value;
};
const coordinate = (point) =>
  Array.isArray(point) &&
  point.length === 2 &&
  point.every(Number.isFinite) &&
  Math.abs(point[0]) <= 180 &&
  Math.abs(point[1]) <= 90;

function hideTracking(heading, notice) {
  write("heading", heading);
  write("notice", notice);
  get("line").hidden = true;
  get("tracking").hidden = true;
  get("map").replaceChildren();
  get("open-map").removeAttribute("href");
}

function metresBetween(a, b) {
  const radians = Math.PI / 180;
  const lat = (b[1] - a[1]) * radians;
  const lng = (b[0] - a[0]) * radians;
  const inner =
    Math.sin(lat / 2) ** 2 +
    Math.cos(a[1] * radians) *
      Math.cos(b[1] * radians) *
      Math.sin(lng / 2) ** 2;
  return 12_742_000 * Math.asin(Math.sqrt(Math.min(1, inner)));
}

function drawMap(route, pickup, dropoff, vehicle) {
  const svg = get("map");
  const points = [...route, pickup, dropoff, ...(vehicle ? [vehicle] : [])];
  const [west, south] = [0, 1].map((axis) =>
    Math.min(...points.map((point) => point[axis])),
  );
  const [east, north] = [0, 1].map((axis) =>
    Math.max(...points.map((point) => point[axis])),
  );
  const longitudeScale = Math.cos((((south + north) / 2) * Math.PI) / 180);
  const scale = Math.min(
    544 / Math.max(0.001, (east - west) * longitudeScale),
    242 / Math.max(0.001, north - south),
  );
  const project = ([lng, lat]) => [
    320 + (lng - (west + east) / 2) * longitudeScale * scale,
    165 - (lat - (south + north) / 2) * scale,
  ];
  const element = (name, attributes) => {
    const node = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (const [key, value] of Object.entries(attributes))
      node.setAttribute(key, value);
    return node;
  };
  const path = route.map((point) => project(point).join(",")).join(" ");
  const ring = (point, fill, stroke, radius) => {
    const [cx, cy] = project(point);
    return element("circle", {
      cx,
      cy,
      r: radius,
      fill,
      stroke,
      "stroke-width": 4,
    });
  };
  svg.setAttribute("aria-label", words.map);
  svg.replaceChildren(
    element("polyline", {
      points: path,
      fill: "none",
      stroke: "white",
      "stroke-width": 13,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }),
    element("polyline", {
      points: path,
      fill: "none",
      stroke: "#087f73",
      "stroke-width": 7,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    }),
    ring(pickup, "white", "#087f73", 9),
    ring(dropoff, "#0a2e36", "white", 9),
  );
  if (vehicle) {
    const [x, y] = project(vehicle);
    svg.append(
      element("rect", {
        x: x - 15,
        y: y - 28,
        width: 30,
        height: 21,
        rx: 6,
        fill: "#f6ba65",
        stroke: "#0a2e36",
        "stroke-width": 3,
      }),
      element("circle", { cx: x - 8, cy: y - 7, r: 3, fill: "#0a2e36" }),
      element("circle", { cx: x + 8, cy: y - 7, r: 3, fill: "#0a2e36" }),
    );
  }
}

function showTrip(trip, demo) {
  if (
    !statuses.has(trip.status) ||
    !coordinate(trip.pickup?.point) ||
    !coordinate(trip.dropoff?.point)
  )
    throw new Error("Invalid trip");
  const onboard = trip.status === "onboard";
  const vehicle = coordinate(trip.position) ? trip.position : null;
  const target = onboard ? trip.dropoff.point : trip.pickup.point;
  const stopName = (stop) => stop[`name_${lang}`];
  write(
    "heading",
    words[trip.status === "searching" ? "waiting" : trip.status],
  );
  write("notice", demo ? words.demoNotice : words.liveNotice);
  write("line", trip.line);
  get("line").hidden = false;
  write("pickup-label", words.pickup);
  write("dropoff-label", words.dropoff);
  write("pickup", stopName(trip.pickup));
  write("dropoff", stopName(trip.dropoff));
  write("map-title", words.map);
  let distanceLabel = "";
  if (vehicle) {
    const metres = metresBetween(vehicle, target);
    const formatted =
      metres >= 1000
        ? `${number.format(metres / 1000)} ${words.kilometres}`
        : `${number.format(Math.round(metres))} ${words.metres}`;
    distanceLabel = `${formatted} ${onboard ? words.awayDropoff : words.awayPickup}`;
  }
  write("distance", distanceLabel);
  const age = Math.max(
    0,
    Math.floor((Date.now() - Date.parse(trip.updated_at)) / 1000),
  );
  write(
    "updated",
    vehicle && Number.isFinite(age)
      ? words.age(number.format(age))
      : words.noLocation,
  );
  const link = get("open-map");
  link.hidden = !vehicle;
  if (vehicle) {
    const [lng, lat] = vehicle;
    link.href = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}`;
    link.textContent = words.openMap;
  } else {
    link.removeAttribute("href");
  }
  const route = Array.isArray(trip.route)
    ? trip.route.filter(coordinate).slice(0, 8000)
    : [];
  drawMap(
    route.length > 1 ? route : [trip.pickup.point, trip.dropoff.point],
    trip.pickup.point,
    trip.dropoff.point,
    vehicle,
  );
  get("tracking").hidden = false;
}

function previewTrip(trip) {
  const now = Date.now();
  if (
    !Number.isFinite(trip.started_at) ||
    !Number.isFinite(trip.expires_at) ||
    now >= Math.min(trip.expires_at, trip.started_at + 300_000)
  ) {
    hideTracking(words.ended, words.closed);
    return;
  }
  if (
    !statuses.has(trip.status) ||
    !coordinate(trip.pickup?.point) ||
    !coordinate(trip.dropoff?.point)
  )
    throw new Error("Invalid demo trip");
  const onboard = trip.status === "onboard";
  const target = onboard ? trip.dropoff.point : trip.pickup.point;
  const start = coordinate(trip.position) ? trip.position : trip.pickup.point;
  const elapsed = Math.max(0, now - trip.started_at);
  const progress = Math.min(1, elapsed / (onboard ? 35_000 : 16_000));
  if (onboard && progress === 1) {
    hideTracking(words.ended, words.closed);
    return;
  }
  const position =
    trip.status === "at_pickup"
      ? target
      : start.map((value, axis) => value + (target[axis] - value) * progress);
  const status = onboard
    ? "onboard"
    : progress === 1 || trip.status === "at_pickup"
      ? "at_pickup"
      : elapsed >= 3500
        ? "approaching"
        : trip.status;
  showTrip(
    { ...trip, position, status, updated_at: new Date(now).toISOString() },
    true,
  );
  setTimeout(() => previewTrip(trip), 1000);
}

async function poll(endpoint, key, token) {
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
      headers: { apikey: key, "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) throw new Error("Trip connection failed");
    const trip = await response.json();
    if (trip.state === "ended") {
      hideTracking(words.ended, words.closed);
      return;
    }
    if (trip.state !== "active") throw new Error("Invalid trip state");
    showTrip(trip, false);
  } catch {
    hideTracking(words.retrying, words.retry);
  }
  setTimeout(() => void poll(endpoint, key, token), 5000);
}

try {
  if (params.has("demo")) {
    write("mode", words.demo);
    previewTrip(JSON.parse(params.get("demo")));
  } else {
    const service = new URL(params.get("service"));
    const key = params.get("key");
    const token = params.get("token");
    if (
      service.protocol !== "https:" ||
      service.username ||
      service.password ||
      service.search ||
      service.hash ||
      !key ||
      !/^[\w.-]+$/.test(key) ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        token,
      )
    )
      throw new Error("Invalid share link");
    write("mode", words.live);
    void poll(
      `${service.href.replace(/\/$/, "")}/rest/v1/rpc/poll_shared_trip`,
      key,
      token,
    );
  }
} catch {
  hideTracking(words.ended, words.invalid);
}
