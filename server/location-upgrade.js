const { restaurant } = require("./services/delivery");
// Only update the original pair and the old free-delivery default. Preserve later edits.
module.exports = function changes(rows) {
  const s = Object.fromEntries(rows.map((x) => [x.key, x.value]));
  if (s.location_v31) return [];
  const cfg = JSON.parse(s.platform_config || "{}"),
    updates = [];
  const old = (lat, lng) =>
    Number(lat) === 41.6900375 && Number(lng) === 60.739171875;
  if (old(s.restaurant_lat, s.restaurant_lng))
    updates.push(
      ["restaurant_lat", String(restaurant.lat)],
      ["restaurant_lng", String(restaurant.lng)],
    );
  if (
    old(cfg.restaurantLat, cfg.restaurantLng) ||
    (cfg.restaurantLat === null && cfg.restaurantLng === null)
  )
    Object.assign(cfg, {
      restaurantLat: restaurant.lat,
      restaurantLng: restaurant.lng,
    });
  if (cfg.mapUrl?.includes("41.6900375") && cfg.mapUrl.includes("60.739171875"))
    cfg.mapUrl = "";
  if (Number(s.free_delivery_from) === 150000)
    updates.push(["free_delivery_from", "80000"]);
  if (cfg.free === 150000) cfg.free = 80000;
  if (s.platform_config && JSON.stringify(cfg) !== s.platform_config)
    updates.push(["platform_config", JSON.stringify(cfg)]);
  updates.push([
    "location_v31",
    JSON.stringify(updates.map(([k]) => [k, s[k]])),
  ]);
  return updates;
};
