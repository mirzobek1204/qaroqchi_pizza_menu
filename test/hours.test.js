const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");
const start = require("./fixture");
const settings = require("../server/services/settings");
const { DB_PATH } = require("../server/db");
let server, admin, guest;
async function req(path, body, cookie = "", type = "application/json") {
  const response = await fetch(server.url + "/api/" + path, {
    method: body === undefined ? "GET" : "POST",
    headers: { cookie, "content-type": type },
    body: type === "application/json" ? JSON.stringify(body) : body,
  });
  return {
    status: response.status,
    data: await response.json(),
    cookie: response.headers.get("set-cookie")?.split(";")[0],
  };
}
const checkout = () => ({
  key: randomUUID(),
  name: "Sinov",
  phone: "+998900000000",
  mode: "delivery",
  address: "Sinov 123",
  lat: 41,
  lng: 69,
  comment: "Sinov",
  items: [{ id: 1, sizeId: 1, price: 45000, qty: 2 }],
  total: 90000,
  payment: "naqd",
});
before(async () => {
  server = await start();
  guest = (await req("menu")).cookie;
  admin = (await req("admin/login", server.credentials)).cookie;
});
after(() => server.close());
test("Beruniy day boundaries, midnight shifts, pause, manual override and legacy settings", async () => {
  const state = (time, cfg = {}) =>
    settings.current(Date.parse(time + "Z"), [
      {
        key: "platform_config",
        value: JSON.stringify({ start: "21:00", end: "03:00", ...cfg }),
      },
    ]);
  assert.equal(
    settings.local(Date.parse("2026-02-01T19:00:00Z")).time,
    "00:00",
  );
  assert.equal(
    (await state("2026-01-01T15:59")).nextOpening,
    Date.parse("2026-01-01T16:00Z"),
  );
  for (const time of [
    "2026-01-01T16:00",
    "2026-01-01T19:00",
    "2026-01-01T21:59",
  ])
    assert.equal((await state(time)).reason, "");
  const closed = await state("2026-01-01T22:00");
  assert.ok(closed.reason);
  assert.equal(closed.nextOpening, Date.parse("2026-01-02T16:00Z"));
  assert.equal(
    (
      await state("2026-01-01T21:00", {
        pause: Date.parse("2026-01-01T22:01Z"),
      })
    ).nextOpening,
    closed.nextOpening,
  );
  assert.equal(
    (await state("2026-01-01T22:00", { open: false })).nextOpening,
    null,
  );
  assert.equal(
    (await state("2026-01-01T22:00", { automatic: false })).reason,
    "",
  );
  assert.equal((await state("2026-01-01T22:00", { end: "21:00" })).reason, "");
  assert.equal(
    (await state("2026-01-01T13:00", { start: "09:00", end: "18:00" }))
      .nextOpening,
    Date.parse("2026-01-02T04:00Z"),
  );
});
test("Settings API persists, validates location and rejects new orders while closed", async () => {
  const initial = await settings.current();
  const post = (body) => req("admin/settings", { ...initial, ...body }, admin);
  assert.equal(
    (await post({ automatic: true, start: "", end: "" })).status,
    400,
  );
  assert.equal(
    (await post({ restaurantLat: 45, restaurantLng: null })).status,
    400,
  );
  assert.equal(
    (await post({ mapUrl: "https://maps.google.com.example.org/" })).status,
    400,
  );
  const now = Date.now();
  const schedule = {
    automatic: true,
    start: settings.local(now + 3600000).time,
    end: settings.local(now + 7200000).time,
    restaurantLat: 41,
    restaurantLng: 60,
    mapUrl: "https://maps.app.goo.gl/test",
  };
  const original = checkout();
  assert.equal((await req("orders", original, guest)).status, 201);
  assert.equal((await post(schedule)).status, 200);
  assert.equal(
    (await req("orders", checkout(), (await req("menu")).cookie)).status,
    409,
  );
  assert.equal((await req("orders", original, guest)).status, 200);
  const r = (await req("menu")).data.restaurant;
  assert.ok(r.reason && r.nextOpening > now);
  assert.equal(r.mapUrl, schedule.mapUrl);
  if (!server.db.schema) {
    const reopened = new DatabaseSync(DB_PATH, { readOnly: true });
    try {
      const cfg = JSON.parse(
        reopened
          .prepare("SELECT value FROM settings WHERE key='platform_config'")
          .get().value,
      );
      for (const [k, v] of Object.entries(schedule)) assert.equal(cfg[k], v);
      assert.ok(!("nextOpening" in cfg));
    } finally {
      reopened.close();
    }
  }
  assert.equal(
    (await post({ ...schedule, automatic: false, pause: 30 })).status,
    200,
  );
  assert.equal(
    (await req("orders", checkout(), (await req("menu")).cookie)).status,
    409,
  );
  assert.equal(
    (await post({ ...schedule, automatic: false, pause: 0 })).status,
    200,
  );
  assert.equal(
    (await req("orders", checkout(), (await req("menu")).cookie)).status,
    201,
  );
  await post(initial);
});
