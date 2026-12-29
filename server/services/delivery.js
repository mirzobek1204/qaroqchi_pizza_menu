const { check } = require("./settings");
const cache = new Map();
const valid = (lat, lng) =>
  Number.isFinite(lat) &&
  Number.isFinite(lng) &&
  Math.abs(lat) <= 90 &&
  Math.abs(lng) <= 180;
async function route(r, lat, lng) {
  check(
    valid(lat, lng) && valid(r.restaurantLat, r.restaurantLng),
    "Xaritadan yetkazish manzilini tanlang",
  );
  const key = [r.restaurantLat, r.restaurantLng, lat, lng]
    .map((n) => n.toFixed(6))
    .join(",");
  const old = cache.get(key);
  if (old && old.expires > Date.now()) return old.promise;
  const promise = (async () => {
    const base =
      process.env.ROUTER_URL || "https://routing.openstreetmap.de/routed-car";
    try {
      const url = new URL(
        base.replace(/\/$/, "") +
          "/route/v1/driving/" +
          r.restaurantLng +
          "," +
          r.restaurantLat +
          ";" +
          lng +
          "," +
          lat,
      );
      url.search = "overview=false&alternatives=false&steps=false";
      const response = await fetch(url, {
        signal: AbortSignal.timeout(6000),
        redirect: "error",
      });
      if (!response.ok) throw Error();
      const data = await response.json();
      const meters = data.routes?.[0]?.distance;
      if (
        data.code !== "Ok" ||
        !Number.isFinite(meters) ||
        meters < 0 ||
        data.waypoints?.some((p) => p.distance > 200)
      )
        throw Error();
      return Math.ceil(meters);
    } catch {
      check(
        false,
        "Yo‘l masofasi aniqlanmadi. Manzilni tekshiring va qayta urinib ko‘ring.",
        503,
      );
    }
  })();
  if (cache.size >= 500) cache.delete(cache.keys().next().value);
  cache.set(key, { promise, expires: Date.now() + 300000 });
  try {
    return await promise;
  } catch (e) {
    cache.delete(key);
    throw e;
  }
}
async function delivery(r, b, required = false) {
  if (b.mode === "pickup") return { meters: null, fee: 0, pending: false };
  if (!r.deliveryPerKm) return { meters: null, fee: r.fee, pending: false };
  if (!valid(b.lat, b.lng) && !required)
    return { meters: null, fee: r.fee, pending: true };
  const meters = await route(r, b.lat, b.lng);
  check(
    !r.deliveryMaxKm || meters <= r.deliveryMaxKm * 1000,
    "Manzil yetkazish hududidan tashqarida",
    400,
  );
  return {
    meters,
    fee: Math.max(r.fee, Math.ceil(meters / 1000) * r.deliveryPerKm),
    pending: false,
  };
}
const finalFee = (r, fee, subtotal, free = false) =>
  free || (r.free && subtotal >= r.free) ? 0 : fee;
module.exports = { delivery, finalFee };
