const deliveryService = require("./delivery");
const store = require("../db");
const { db } = store;
function check(ok, message = "Ma’lumotlarni tekshiring", status = 400) {
  if (!ok) throw Object.assign(new Error(message), { safe: true, status });
}
function str(v, max = 100, required = true) {
  check(
    typeof v === "string" && v.length <= max && (!required || v.trim()),
    "Matn uzunligini tekshiring",
  );
  return v.trim();
}
function int(v, min = 0, max = 10000000) {
  check(Number.isInteger(v) && v >= min && v <= max, "Sonni tekshiring");
  return v;
}
const timeFormat = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Tashkent",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
function local(t = Date.now()) {
  const [day, time] = timeFormat.format(t).split(" ");
  return { day, time, weekday: new Date(day + "T00:00Z").getUTCDay() };
}
function schedule(r, now) {
  const active = r.open && (r.delivery || r.pickup);
  r.reason = !active
    ? "Buyurtma qabul qilish to‘xtatilgan"
    : r.pause > now
      ? "Buyurtmalar vaqtincha to‘xtatilgan"
      : "";
  r.nextOpening = null;
  if (!active) return;
  const candidate = Math.max(now, r.pause || 0);
  const { day, time } = local(candidate);
  const inside =
    !r.automatic ||
    r.start === r.end ||
    (r.start < r.end
      ? time >= r.start && time < r.end
      : time >= r.start || time < r.end);
  if (!inside) {
    r.reason ||= "Restoran hozir yopiq";
    const start = Date.parse(day + "T" + r.start + ":00+05:00");
    r.nextOpening = start > candidate ? start : start + 86400000;
  } else if (candidate > now) r.nextOpening = candidate;
}
function calendarStatus(r, c, now) {
  if (!c || c.override === "off") return;
  const message = c.message || "Restoran hozir yopiq";
  if (
    (!r.delivery && !r.pickup) ||
    c.override === "closed" ||
    (!r.open && c.override !== "open")
  ) {
    r.reason = message;
    r.nextOpening = null;
    return;
  }
  const at = Math.max(now, r.pause || 0);
  if (c.override === "open") {
    r.reason = at > now ? message : "";
    r.nextOpening = at > now ? at : null;
    return;
  }
  const shift = (t) => {
    const { day, weekday } = local(t);
    return c.special.find((x) => x.day === day) || c.week[weekday];
  };
  const day = 86400000;
  const midnight = Date.parse(local(at).day + "T00:00+05:00");
  r.nextOpening = null;
  r.reason = message;
  r.automatic = true;
  r.start = r.end = "";
  for (let i = -1; i <= 108; i++) {
    const date = midnight + i * day,
      h = shift(date);
    if (!h || h.closed) continue;
    const start = Date.parse(local(date).day + "T" + h.start + "+05:00");
    let end = Date.parse(local(date).day + "T" + h.end + "+05:00");
    if (end <= start) end += day;
    if (c.special.some((x) => x.day === local(date + day).day))
      end = Math.min(end, date + day);
    if (end <= at) continue;
    r.start = h.start;
    r.end = h.end;
    if (start <= at && at === now) {
      r.reason = "";
      r.closesAt = end;
    } else r.nextOpening = Math.max(at, start);
    return;
  }
}
async function until(period, now = Date.now()) {
  if (period === "manual") return null;
  if (period === "today" || period === "tomorrow") {
    const start =
      (period === "tomorrow" && (await current(now)).start) || "00:00";
    return Date.parse(local(now).day + "T" + start + ":00+05:00") + 86400000;
  }
  return now + int(period, 1, 1440) * 60000;
}
async function current(now = Date.now(), rows) {
  const s = rows
    ? Object.fromEntries(rows.map((r) => [r.key, r.value]))
    : await store.getSettings();
  const cfg = JSON.parse(s.platform_config || "{}");
  const r = {
    open: true,
    start: "",
    end: "",
    automatic: Boolean(cfg.start && cfg.end),
    delivery: true,
    pickup: true,
    fee: 0, // An explicit platform_config.fee overrides free delivery.
    free: Number(s.free_delivery_from || 80000),
    perKm: 0,
    maxMeters: 0,
    rounding: 1,
    tiers: [],
    prep: 0,
    phones: JSON.parse(
      s.restaurant_phones || '["+998 91 261 30 00","+998 91 260 30 00"]',
    ),
    name: "Qaroqchi Pizza",
    minimum: 0,
    deliveryMinutes: 0,
    address: s.restaurant_address || "Tuman markaziy shifoxonasi yonida",
    mapUrl: "",
    restaurantLat:
      s.restaurant_lat ||
      process.env.RESTAURANT_LAT ||
      deliveryService.restaurant.lat,
    restaurantLng:
      s.restaurant_lng ||
      process.env.RESTAURANT_LNG ||
      deliveryService.restaurant.lng,
    instagram: "https://www.instagram.com/qaroqchi_pizza",
    telegram: "https://t.me/qaroqchi_pizza",
    pause: 0,
    busy: 0,
    extra: 0,
    banners: [],
    ...cfg,
  };
  r.routing = Boolean(
    process.env.NODE_ENV !== "test" ||
    deliveryService.key() ||
    r.maxMeters ||
    r.perKm ||
    r.tiers.length ||
    process.env.GOOGLE_ROUTES_REQUIRED === "1",
  );
  if (s.platform_banners) r.banners = JSON.parse(s.platform_banners);
  for (const key of ["restaurantLat", "restaurantLng"])
    if (r[key] != null) r[key] = Number(r[key]);
  if (
    !Number.isFinite(r.restaurantLat) ||
    !Number.isFinite(r.restaurantLng) ||
    Math.abs(r.restaurantLat) > 90 ||
    Math.abs(r.restaurantLng) > 180
  ) {
    r.restaurantLat = deliveryService.restaurant.lat;
    r.restaurantLng = deliveryService.restaurant.lng;
  }
  const { weekday } = local(now);
  if (!Object.hasOwn(cfg, "start") && s.working_hours) {
    const h = JSON.parse(s.working_hours)[weekday];
    if (h) {
      r.automatic = true;
      r.start = h.open;
      r.end = h.close;
      if (h.closed) r.open = false;
    }
  }
  schedule(r, now);
  calendarStatus(r, JSON.parse(s.calendar || "null"), now);
  r.minutes = r.prep + (r.busy > now ? r.extra : 0);
  r.demo = process.env.DEMO === "1";
  return r;
}
async function save(b) {
  const r = {};
  for (const k of ["open", "delivery", "pickup"]) {
    check(typeof b[k] === "boolean");
    r[k] = b[k];
  }
  const prior = await current();
  r.name = str(b.name ?? prior.name, 80);
  for (const k of ["perKm", "maxMeters", "rounding"])
    r[k] = int(b[k] ?? prior[k], k === "rounding" ? 1 : 0, 1000000);
  const tiers = b.tiers ?? prior.tiers;
  check(Array.isArray(tiers) && tiers.length <= 30);
  r.tiers = tiers.map((t, i) => {
    check(
      t && t.until > (tiers[i - 1]?.until || 0),
      "Masofa chegaralari o‘sib borishi kerak",
    );
    return {
      until: int(t.until, 1, 1000000),
      base: int(t.base),
      rate: int(t.rate, 0, 1000000),
      blocked: t.blocked === true,
    };
  });
  r.minimum = int(b.minimum ?? prior.minimum);
  r.deliveryMinutes = int(b.deliveryMinutes ?? prior.deliveryMinutes, 0, 360);
  r.automatic = b.automatic ?? Boolean(b.start && b.end);
  check(typeof r.automatic === "boolean");
  for (const k of ["start", "end"]) {
    r[k] = str(b[k] ?? "", 5, false);
    check(
      !r[k] || /^([01]\d|2[0-3]):[0-5]\d$/.test(r[k]),
      "Ish vaqtini tekshiring",
    );
  }
  check(
    (r.start && r.end) || (!r.automatic && !r.start && !r.end),
    "Ochilish va yopilish vaqtini kiriting",
  );
  for (const k of ["fee", "free", "prep", "extra"])
    r[k] = int(b[k], 0, ["prep", "extra"].includes(k) ? 360 : 10000000);
  for (const k of ["busy", "pause"])
    r[k] = b[k] === "keep" ? prior[k] : b[k] ? await until(b[k]) : 0;
  r.address = str(b.address, 250, false);
  for (const k of ["restaurantLat", "restaurantLng"]) {
    const value = b[k];
    r[k] = value == null || value === "" ? null : value;
    check(
      r[k] === null ||
        (Number.isFinite(r[k]) &&
          Math.abs(r[k]) <= (k === "restaurantLat" ? 90 : 180)),
      "Koordinatani tekshiring",
    );
  }
  check(
    (r.restaurantLat === null) === (r.restaurantLng === null),
    "Ikkala koordinatani kiriting",
  );
  r.mapUrl = str(b.mapUrl ?? prior.mapUrl, 1000, false);
  if (r.mapUrl) {
    let url;
    try {
      url = new URL(r.mapUrl);
    } catch {}
    check(
      url?.protocol === "https:" &&
        !url.username &&
        !url.password &&
        !url.port &&
        ((["www.google.com", "google.com"].includes(url.hostname) &&
          /^\/maps(\/|$)/.test(url.pathname)) ||
          ["maps.google.com", "maps.app.goo.gl"].includes(url.hostname) ||
          (url.hostname === "goo.gl" && url.pathname.startsWith("/maps/"))),
      "Google Maps havolasini tekshiring",
    );
  }
  check(Array.isArray(b.phones) && b.phones.length <= 5);
  r.phones = b.phones.map((v) => {
    check(
      /^\+998\d{9}$/.test(str(v, 24).replace(/\s/g, "")),
      "Telefon raqamini tekshiring",
    );
    return v;
  });
  for (const k of ["instagram", "telegram"]) {
    r[k] = str(b[k], 160, false);
    check(
      !r[k] ||
        (k === "instagram"
          ? /^https:\/\/(www\.)?instagram\.com\/[\w.]+\/?$/
          : /^https:\/\/t\.me\/[\w]+\/?$/
        ).test(r[k]),
      "Havolani tekshiring",
    );
  }
  await write(r);
}
async function write(r) {
  const { routing, reason, nextOpening, minutes, demo, banners, ...cfg } = r;
  await db
    .prepare(
      "INSERT INTO settings(key,value) VALUES('platform_config',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
    )
    .run(JSON.stringify(cfg));
}
module.exports = {
  calendarStatus,
  current,
  save,
  write,
  local,
  until,
  int,
  str,
  check,
};
