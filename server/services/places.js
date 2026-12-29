"use strict";
const { check, str, current } = require("./settings");
const valid = ([lng, lat]) =>
  Number.isFinite(lat) &&
  Number.isFinite(lng) &&
  Math.abs(lat) <= 90 &&
  Math.abs(lng) <= 180;
const { demoKey, restaurant } = require("./delivery");
const geoKey = () => demoKey() || process.env.GOOGLE_GEOCODING_SERVER_KEY;
function config() {
  const googleKey = demoKey() || process.env.GOOGLE_MAPS_BROWSER_KEY || "";
  const simulation =
    process.env.NODE_ENV === "test" && process.env.QP_MAP_FIXTURE === "1";
  const remote =
    !simulation &&
    process.env.NODE_ENV === "production" &&
    Boolean(process.env.GEOCODER_URL);
  return {
    googleKey,
    reverseV4: Boolean(geoKey()),
    googleMapId: process.env.GOOGLE_MAPS_MAP_ID || "",
    simulation,
    search: simulation || remote || !!googleKey,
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
    : [restaurantLng ?? restaurant.lng, restaurantLat ?? restaurant.lat];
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
  if (op === "reverse" && geoKey()) {
    try {
      const res = await fetch(
        "https://geocode.googleapis.com/v4/geocode/location/" +
          coords[1] +
          "," +
          coords[0] +
          "?languageCode=uz",
        {
          redirect: "error",
          headers: {
            "X-Goog-Api-Key": geoKey(),
            "X-Goog-FieldMask": "results.formattedAddress",
          },
          signal: AbortSignal.any([signal, AbortSignal.timeout(4500)]),
        },
      );
      if (!res.ok) throw Error();
      const street = (await res.json()).results?.[0]?.formattedAddress;
      return street ? [{ street: street.slice(0, 250), coords }] : [];
    } catch {
      check(false, "Ko‘cha aniqlanmadi. Manzilni yozing.", 503);
    }
  }
  if (!search || (!simulation && !process.env.GEOCODER_URL)) return [];
  if (simulation)
    return simulated(op, q, coords).slice(0, op === "suggest" ? 6 : 1);
  try {
    return await photon(op, q, coords, signal);
  } catch {
    check(false, "Qidiruv ishlamadi. Manzilni qo‘lda kiriting.", 503);
  }
}
module.exports = { config, lookup };
