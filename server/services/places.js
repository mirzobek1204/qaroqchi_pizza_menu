"use strict";
const { check, str, current } = require("./settings");
const valid = ([lng, lat]) =>
  Number.isFinite(lat) &&
  Number.isFinite(lng) &&
  Math.abs(lat) <= 90 &&
  Math.abs(lng) <= 180;
function config() {
  const googleKey =
    process.env.GOOGLE_MAPS_BROWSER_KEY ||
    (process.env.NODE_ENV === "development"
      ? process.env.GOOGLE_MAPS_DEMO_KEY
      : "") ||
    "";
  const simulation =
    process.env.NODE_ENV === "test" && process.env.QP_MAP_FIXTURE === "1";
  const remote =
    !simulation &&
    (process.env.NODE_ENV === "production" || !!process.env.GEOCODER_URL);
  return {
    googleKey,
    googleMapId: process.env.GOOGLE_MAPS_MAP_ID || "",
    simulation,
    search: simulation || remote || !!googleKey,
    autocomplete: simulation || !!googleKey || !!process.env.GEOCODER_URL,
    offline: process.env.NODE_ENV === "test" && !simulation,
  };
}
// The local fixture never calls a network service. Coordinates are illustrative.
const examples = [
  ["Sinov ko‘chasi", 12, 60.7401, 41.6908],
  ["Sinov ko‘chasi", 18, 60.741, 41.6892],
  ["Namuna yo‘li", 7, 60.738, 41.6914],
].map(([street, house, lng, lat]) => ({
  street: street + ", " + house,
  city: "Beruniy · sinov",
  coords: [lng, lat],
}));
function simulated(op, q, coords) {
  if (op === "reverse") {
    const match = examples.find(
      (p) =>
        Math.hypot(p.coords[0] - coords[0], p.coords[1] - coords[1]) < 0.0003,
    );
    return match ? [match] : [];
  }
  return examples.filter((p) =>
    q
      .toLowerCase()
      .split(/\s+/)
      .every((word) =>
        (p.street + " " + p.city.split(" · ")[0]).toLowerCase().includes(word),
      ),
  );
}
// An operator-managed Photon-compatible server with autocomplete permission.
async function photon(op, q, coords, signal) {
  const root = new URL(process.env.GEOCODER_URL);
  check(
    root.protocol === "https:" && !root.username && !root.password,
    "Geokoder sozlanmagan",
    503,
  );
  const { restaurantLat, restaurantLng } = await current();
  const reverse = op === "reverse";
  const [lon, lat] = reverse
    ? coords
    : [restaurantLng ?? 60.73917, restaurantLat ?? 41.69004];
  root.pathname =
    root.pathname.replace(/\/$/, "") + (reverse ? "/reverse" : "/api");
  root.search = new URLSearchParams({
    lat,
    lon,
    limit: op === "suggest" ? 6 : 1,
    ...(reverse ? {} : { q }),
  });
  const token = process.env.GEOCODER_TOKEN;
  const response = await fetch(root, {
    redirect: "error",
    signal: AbortSignal.any([signal, AbortSignal.timeout(4000)]),
    headers: token ? { Authorization: "Bearer " + token } : {},
  });
  if (!response.ok) throw Error();
  const { features } = await response.json();
  return features.slice(0, 6).flatMap(({ properties: p, geometry: g }) => {
    if (
      !p ||
      g?.type !== "Point" ||
      !Array.isArray(g.coordinates) ||
      !valid(g.coordinates)
    )
      return [];
    const street = [p.street || p.name, p.housenumber]
      .filter(Boolean)
      .join(", ");
    const city = [p.city || p.district, p.state].filter(Boolean).join(", ");
    return street
      ? [
          {
            street: street.slice(0, 150),
            city: city.slice(0, 90),
            coords: g.coordinates.slice(0, 2),
          },
        ]
      : [];
  });
}
// Public Nominatim is for explicit searches and reverse lookups only (no autocomplete).
// Share one process-wide request slot and cache repeated map selections.
let lastRequest = 0;
let queue = Promise.resolve();
const geoCache = new Map();
async function nominatim(op, q, coords, signal) {
  if (op === "suggest") return [];
  const reverse = op === "reverse";
  const key = reverse
    ? "r:" + coords.map((n) => n.toFixed(5)).join(",")
    : "q:" + q.toLowerCase();
  const cached = geoCache.get(key);
  if (cached && cached.expires > Date.now()) return cached.value;
  const task = queue.then(async () => {
    if (signal.aborted) return [];
    const nowCached = geoCache.get(key);
    if (nowCached && nowCached.expires > Date.now()) return nowCached.value;
    await new Promise((resolve) =>
      setTimeout(resolve, Math.max(0, lastRequest + 1100 - Date.now())),
    );
    if (signal.aborted) return [];
    lastRequest = Date.now();
    const url = new URL(
      "https://nominatim.openstreetmap.org/" + (reverse ? "reverse" : "search"),
    );
    url.search = new URLSearchParams({
      format: "jsonv2",
      addressdetails: "1",
      "accept-language": "uz,ru,en",
      ...(reverse
        ? { lon: coords[0], lat: coords[1], zoom: "18" }
        : {
            q: q + ", Beruniy, Uzbekistan",
            countrycodes: "uz",
            limit: "5",
          }),
    });
    const response = await fetch(url, {
      headers: {
        "User-Agent":
          "QaroqchiPizza/3.1 (+https://qaroqchi-pizza-x9de.onrender.com)",
      },
      signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
      redirect: "error",
    });
    if (!response.ok) throw Error();
    const raw = await response.json();
    const value = (reverse ? [raw] : raw).flatMap((row) => {
      if (!row.address) return [];
      const a = row.address;
      const point = [Number(row.lon), Number(row.lat)];
      if (!valid(point)) return [];
      const street = [
        a.road || a.pedestrian || a.neighbourhood || a.suburb || row.name,
        a.house_number,
      ]
        .filter(Boolean)
        .join(", ");
      const city = a.city || a.town || a.village || a.county || "Beruniy";
      return street
        ? [
            {
              street: street.slice(0, 150),
              city: city.slice(0, 90),
              coords: point,
            },
          ]
        : [];
    });
    if (geoCache.size >= 1000) geoCache.delete(geoCache.keys().next().value);
    geoCache.set(key, { value, expires: Date.now() + 86400000 });
    return value;
  });
  queue = task.catch(() => {});
  return task;
}
async function lookup(body, signal) {
  const { op, coords } = body || {};
  check(["suggest", "forward", "reverse"].includes(op));
  const q = op === "reverse" ? "" : str(body.q, 160);
  check(
    op === "reverse"
      ? Array.isArray(coords) && coords.length === 2 && valid(coords)
      : q.length >= 2,
  );
  const { simulation, search } = config();
  if (!search) return [];
  if (simulation)
    return simulated(op, q, coords).slice(0, op === "suggest" ? 6 : 1);
  try {
    return process.env.GEOCODER_URL
      ? await photon(op, q, coords, signal)
      : await nominatim(op, q, coords, signal);
  } catch {
    check(false, "Qidiruv ishlamadi. Manzilni qo‘lda kiriting.", 503);
  }
}
module.exports = { config, lookup };
