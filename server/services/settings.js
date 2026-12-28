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
function local(t = Date.now()) {
  const d = new Date(t + 5 * 3600000); // Asia/Tashkent (UTC+05)
  return {
    day: d.toISOString().slice(0, 10),
    weekday: d.getUTCDay(),
    time: d.toISOString().slice(11, 16),
  };
}
function until(period, now = Date.now()) {
  if (period === "manual") return null;
  if (period === "today" || period === "tomorrow") {
    const midnight = Date.parse(local(now).day + "T00:00:00+05:00");
    return (
      midnight +
      86400000 +
      (period === "tomorrow"
        ? Number(current().start.slice(0, 2)) * 3600000 +
          Number(current().start.slice(3)) * 60000
        : 0)
    );
  }
  return now + int(period, 1, 1440) * 60000;
}
function current(now = Date.now()) {
  const s = store.getSettings();
  const cfg = JSON.parse(s.platform_config || "{}");
  const r = {
    open: true,
    start: "00:00",
    end: "00:00",
    delivery: true,
    pickup: true,
    fee: Number(s.delivery_fee || 0),
    free: Number(s.free_delivery_from || 0),
    prep: 0,
    phones: JSON.parse(
      s.restaurant_phones || '["+998 91 261 30 00","+998 91 260 30 00"]',
    ),
    address: s.restaurant_address || "Tuman markaziy shifoxonasi yonida",
    instagram: "https://www.instagram.com/qaroqchi_pizza",
    telegram: "https://t.me/qaroqchi_pizza",
    pause: 0,
    busy: 0,
    extra: 0,
    banners: [],
    ...cfg,
  };
  if (s.platform_banners) r.banners = JSON.parse(s.platform_banners);
  const { time, weekday } = local(now);
  if (!cfg.start && s.working_hours) {
    const h = JSON.parse(s.working_hours)[weekday];
    if (h) {
      r.start = h.open;
      r.end = h.close;
      if (h.closed) r.open = false;
    }
  }
  const hours =
    r.start === r.end ||
    (r.start < r.end
      ? time >= r.start && time < r.end
      : time >= r.start || time < r.end);
  r.reason =
    !r.open || (!r.delivery && !r.pickup)
      ? "Buyurtmalar qabul qilinmayapti"
      : r.pause > now
        ? "Buyurtmalar vaqtincha to‘xtatilgan"
        : !hours
          ? "Hozir ish vaqti emas"
          : "";
  r.minutes = r.prep + (r.busy > now ? r.extra : 0);
  r.demo = process.env.DEMO === "1";
  return r;
}
function save(b) {
  const r = {};
  for (const k of ["open", "delivery", "pickup"]) {
    check(typeof b[k] === "boolean");
    r[k] = b[k];
  }
  for (const k of ["start", "end"]) {
    check(/^([01]\d|2[0-3]):[0-5]\d$/.test(str(b[k], 5)));
    r[k] = b[k];
  }
  for (const k of ["fee", "free", "prep", "extra"])
    r[k] = int(b[k], 0, ["prep", "extra"].includes(k) ? 360 : 10000000);
  for (const k of ["busy", "pause"])
    r[k] = b[k] === "keep" ? current()[k] : b[k] ? until(b[k]) : 0;
  r.address = str(b.address, 250, false);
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
  r.banners = current().banners;
  write(r);
}
function write(r) {
  const { reason, minutes, demo, banners, ...cfg } = r;
  db.prepare(
    "INSERT OR REPLACE INTO settings(key,value) VALUES('platform_config',?)",
  ).run(JSON.stringify(cfg));
}
module.exports = { current, save, write, local, until, int, str, check };
