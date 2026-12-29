"use strict";
const { createHmac } = require("node:crypto");
const restaurant = { lat: 41.68721, lng: 60.739834 };
const demoKey = () =>
  process.env.QP_ISOLATED === "1" && process.env.NODE_ENV === "development"
    ? process.env.GOOGLE_MAPS_DEMO_KEY
    : "";
const key = () => demoKey() || process.env.GOOGLE_ROUTES_SERVER_KEY;
const error = "Yo‘l masofasini hisoblab bo‘lmadi. Qayta urinib ko‘ring.";
function requireValid(ok, message = error, status = 409) {
  if (!ok) throw Object.assign(Error(message), { safe: true, status });
}
function point(lat, lng) {
  requireValid(
    Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      Math.abs(lat) <= 90 &&
      Math.abs(lng) <= 180,
    "Xaritadan aniq nuqtani tanlang.",
    400,
  );
  return { location: { latLng: { latitude: lat, longitude: lng } } };
}
function routeBody(r, b) {
  return {
    origin: point(r.restaurantLat, r.restaurantLng),
    destination: point(b.lat, b.lng),
    travelMode: "DRIVE",
    routingPreference: "TRAFFIC_UNAWARE",
    computeAlternativeRoutes: false,
    units: "METRIC",
  };
}
async function route(r, b, transport = fetch) {
  const body = routeBody(r, b);
  requireValid(key(), error, 503);
  try {
    const res = await transport(
      "https://routes.googleapis.com/directions/v2:computeRoutes",
      {
        method: "POST",
        redirect: "error",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": key(),
          "X-Goog-FieldMask": "routes.distanceMeters,routes.duration",
        },
        signal: AbortSignal.timeout(6000),
        body: JSON.stringify(body),
      },
    );
    if (!res.ok) throw Error();
    const result = (await res.json()).routes?.[0];
    if (
      !Number.isSafeInteger(result?.distanceMeters) ||
      result.distanceMeters <= 0 ||
      !/^\d+(\.\d+)?s$/.test(result.duration)
    )
      throw Error();
    return {
      meters: result.distanceMeters,
      seconds: Math.ceil(parseFloat(result.duration)),
    };
  } catch {
    requireValid(false, error, 503);
  }
}
function tariff(r, meters, subtotal, discount = 0, free = false) {
  requireValid(Number.isSafeInteger(meters) && meters > 0);
  const tier = r.tiers?.find((t) => meters <= t.until);
  requireValid(
    (!r.maxMeters || meters <= r.maxMeters) && !tier?.blocked,
    "Bu hududga yetkazib berilmaydi. Boshqa manzilni tanlang yoki olib keting.",
  );
  const step = r.rounding || 1;
  const base =
    Math.ceil(
      ((tier?.base ?? r.fee) * 1000 + meters * (tier?.rate ?? r.perKm ?? 0)) /
        (1000 * step),
    ) * step;
  requireValid(base <= 2147483647, "Tarif miqdorini tekshiring");
  const remaining =
    !base || free || !r.free ? 0 : Math.max(0, r.free - subtotal + discount);
  return { base, remaining, fee: free || (r.free && !remaining) ? 0 : base };
}
function signature(session, r, b, q) {
  const data = [
    session,
    routeBody(r, b),
    b.address,
    b.phone,
    b.items.map((x) => [x.id, x.sizeId, x.qty, x.price]),
    b.promo || "",
    b.bonus || 0,
    r.fee,
    r.free,
    r.minimum,
    r.perKm,
    r.maxMeters,
    r.rounding,
    r.tiers,
    q.base,
    q.remaining,
    q.meters,
    q.seconds,
    q.expires,
    q.subtotal,
    q.discount,
    q.fee,
    q.revision,
  ];
  return createHmac("sha256", process.env.SESSION_SECRET)
    .update(JSON.stringify(data))
    .digest("hex");
}
function issue(session, r, b, path, subtotal, discount, free, revision = 0) {
  const q = {
    ...path,
    ...tariff(r, path.meters, subtotal, discount, free),
    expires: Date.now() + 300000,
    subtotal,
    discount,
    revision,
  };
  return { ...q, signature: signature(session, r, b, q) };
}
function validate(session, r, b, subtotal, discount, free, revision = 0) {
  const q = b.deliveryQuote;
  requireValid(
    q &&
      q.expires > Date.now() &&
      q.subtotal === subtotal &&
      q.discount === discount &&
      q.revision === revision &&
      q.signature === signature(session, r, b, q),
    "Yetkazish narxini qayta tekshiring.",
  );
  const { fee } = tariff(r, q.meters, subtotal, discount, free);
  requireValid(fee === q.fee);
  return fee;
}
module.exports = {
  restaurant,
  demoKey,
  key,
  routeBody,
  route,
  tariff,
  issue,
  validate,
};
