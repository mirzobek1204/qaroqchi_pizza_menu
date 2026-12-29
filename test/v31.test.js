"use strict";
process.env.QP_STRICT_TEST = "1";
const { test, before, after } = require("node:test"),
  assert = require("node:assert/strict"),
  start = require("./fixture"),
  d = require("../server/services/delivery");
let site;
before(async () => {
  site = await start();
  process.env.GOOGLE_ROUTES_SERVER_KEY = "fixture";
});
after(async () => site?.close());
const r = {
  restaurantLat: d.restaurant.lat,
  restaurantLng: d.restaurant.lng,
  free: 80000,
  fee: 5000,
  perKm: 1000,
  rounding: 1,
  maxMeters: 7000,
  tiers: [],
};
const b = {
  lat: 41.691023,
  lng: 60.745908,
  address: "Sinov 12",
  phone: "+998901234567",
  name: "Sinov Testov",
  mode: "delivery",
  payment: "naqd",
  items: [{ id: 1, sizeId: 1, qty: 1, price: 45000 }],
};
test("One-time restaurant migration preserves overrides and historical records", () => {
  const patch = require("../server/location-upgrade");
  const rows = [
    {
      key: "platform_config",
      value: JSON.stringify({
        restaurantLat: 41.6900375,
        restaurantLng: 60.739171875,
        free: 150000,
      }),
    },
  ];
  const result = Object.fromEntries(patch(rows));
  assert.deepEqual(JSON.parse(result.platform_config), {
    restaurantLat: 41.68721,
    restaurantLng: 60.739834,
    free: 80000,
  });
  assert.deepEqual(
    patch([{ key: "location_v31", value: result.location_v31 }, ...rows]),
    [],
  );
  assert.equal(JSON.parse(result.location_v31)[0][1], rows[0].value);
});
test("Route is DRIVE restaurant to selected point only, never reversed", async () => {
  const result = await d.route(
    r,
    { ...b, origin: { lat: 1, lng: 1 } },
    async (url, options) => {
      const req = JSON.parse(options.body);
      assert.equal(
        url,
        "https://routes.googleapis.com/directions/v2:computeRoutes",
      );
      assert.equal(req.travelMode, "DRIVE");
      assert.equal(req.routingPreference, "TRAFFIC_UNAWARE");
      assert.deepEqual(req.destination.location.latLng, {
        latitude: b.lat,
        longitude: b.lng,
      });
      assert.deepEqual(req.origin.location.latLng, {
        latitude: 41.68721,
        longitude: 60.739834,
      });
      return Response.json({
        routes: [
          {
            distanceMeters:
              req.origin.location.latLng.latitude === b.lat ? 3400 : 2460,
            duration: "300s",
          },
        ],
      });
    },
  );
  assert.deepEqual(result, { meters: 2460, seconds: 300 });
});
test("Missing, swapped-invalid, string and out-of-range coordinates fail", async () => {
  for (const lat of [null, "41", 91, Infinity, NaN])
    await assert.rejects(d.route(r, { ...b, lat }), { status: 400 });
});
for (const [name, transport] of [
  ["quota", () => new Response("", { status: 429 })],
  [
    "timeout",
    () => {
      throw Error();
    },
  ],
  ["no route", () => Response.json({ routes: [] })],
  [
    "zero",
    () => Response.json({ routes: [{ distanceMeters: 0, duration: "1s" }] }),
  ],
])
  test(name + " fails closed", async () =>
    assert.rejects(d.route(r, b, transport), { status: 503 }),
  );
test("Unrounded meters, after-discount threshold and tiers", () => {
  for (const [sub, fee] of [
    [79999, 7460],
    [80000, 0],
    [80001, 0],
  ])
    assert.equal(d.tariff(r, 2460, sub).fee, fee);
  assert.equal(d.tariff(r, 2460, 80000, 1).fee, 7460);
  const tiered = {
    ...r,
    rounding: 500,
    tiers: [
      { until: 2460, base: 3000, rate: 1000 },
      { until: 3000, blocked: true },
    ],
  };
  assert.equal(d.tariff(tiered, 2460, 45000).fee, 5500);
  assert.throws(() => d.tariff(tiered, 2461, 90000));
  assert.equal(d.tariff(r, 7000, 80000).fee, 0);
  assert.throws(() => d.tariff(r, 7001, 80000));
});
test("Session, expiry, price, promotion, cart and coordinate binding", () => {
  const q = d.issue("a", r, b, { meters: 2460, seconds: 300 }, 45000, 0, false);
  const check = (body = {}, settings = {}, session = "a") =>
    d.validate(
      session,
      { ...r, ...settings },
      { ...b, deliveryQuote: q, ...body },
      45000,
      0,
      false,
    );
  assert.equal(check(), 7460);
  for (const changed of [
    { deliveryQuote: { ...q, meters: 1 } },
    { deliveryQuote: { ...q, expires: 0 } },
    { lat: 10 },
    { promo: "X" },
    { items: [] },
    { address: "Elsewhere" },
  ])
    assert.throws(() => check(changed));
  assert.throws(() => check({}, { perKm: 10 }));
  assert.throws(() => check({}, {}, "b"));
});
function client() {
  const cookies = new Map();
  return async (path, data) => {
    const res = await fetch(site.url + "/api/" + path, {
      method: data ? "POST" : "GET",
      headers: {
        "Content-Type": "application/json",
        cookie: [...cookies.values()].join("; "),
      },
      body: JSON.stringify(data),
    });
    for (const value of res.headers.getSetCookie())
      cookies.set(value.split("=")[0], value.split(";")[0]);
    return { status: res.status, data: await res.json() };
  };
}
const register = { given: "Sinov", family: "Testov", phone: "901234567" };
test("Registration gate, no OTP, same phone isolation, single-use recovery", async () => {
  const a = client(),
    c = client();
  for (const [path, body] of [
    ["menu"],
    ["orders"],
    ["orders", b],
    ["delivery/quote", b],
  ])
    assert.equal((await a(path, body)).status, 401);
  assert.equal((await a("customer/request-code", register)).status, 404);
  assert.equal(
    (await a("customer/register", { ...register, family: "" })).status,
    400,
  );
  const first = (await a("customer/register", register)).data.id;
  assert.ok(first);
  assert.notEqual((await c("customer/register", register)).data.id, first);
  const updated = (
    await a("customer/profile", {
      action: "address",
      ...b,
      consent: true,
      label: "Uy",
      entrance: "2",
    })
  ).data.customer;
  assert.equal(updated.phone, b.phone);
  assert.equal(updated.addresses[0].entrance, "2");
  assert.equal((await c("customer/me")).data.customer.addresses.length, 0);
  assert.equal(
    (
      await c("customer/profile", {
        action: "remove-address",
        id: updated.addresses[0].id,
      })
    ).status,
    404,
  );
  const changed = (
    await a("customer/profile", {
      name: "Sinov Bek",
      phone: "+998 91 222 11 22",
    })
  ).data.customer;
  assert.equal(changed.phone, "+998912221122");
  assert.equal(changed.verified, false);
  const recovery = (await a("customer/recovery", {})).data.value;
  await a("customer/logout", {});
  assert.equal((await a("menu")).status, 401);
  assert.equal((await a("customer/register", { recovery })).data.id, first);
  assert.equal((await client()("customer/register", { recovery })).status, 403);
});
test("Final quote, concurrent retry, timers, soft delete and financial retention", async (t) => {
  const real = global.fetch;
  t.mock.method(global, "fetch", (url, ...args) =>
    String(url).startsWith("https://routes.googleapis.com/")
      ? Response.json({ routes: [{ distanceMeters: 2460, duration: "360s" }] })
      : real(url, ...args),
  );
  const a = client(),
    admin = client();
  await a("customer/register", register);
  await admin("admin/login", site.credentials);
  const cfg = (await a("menu")).data.restaurant;
  assert.equal(cfg.restaurantLat, r.restaurantLat);
  await require("../server/services/settings").write({
    ...cfg,
    fee: 5000,
    perKm: 1000,
  });
  const deliveryQuote = (await a("delivery/quote", b)).data;
  const order = { ...b, deliveryQuote, total: 52460, key: crypto.randomUUID() };
  assert.equal((await a("orders", { ...order, total: 45000 })).status, 409);
  const results = await Promise.all([a("orders", order), a("orders", order)]);
  assert.deepEqual(results.map((x) => x.status).sort(), [200, 201]);
  const id = results[0].data.id,
    op = (action, extra = {}) =>
      admin("admin/archive", { kind: "orders", ids: [id], action, ...extra });
  assert.equal((await op("hide")).status, 409);
  assert.equal(
    (await admin("admin/orders/" + id + "/estimate", { prep: 15, travel: 10 }))
      .status,
    200,
  );
  for (const status of ["accepted", "preparing", "ready", "delivering", "done"])
    assert.equal((await admin("admin/orders/" + id, { status })).status, 200);
  const history = await a("orders");
  assert.equal(history.data[0].distance_meters, 2460);
  assert.equal(history.data[0].prep_minutes, 15);
  assert.ok(history.data[0].timeline.delivering);
  const sum = async () =>
    (
      await site.db
        .prepare("SELECT SUM(total) AS revenue FROM orders WHERE status='done'")
        .get()
    ).revenue;
  const prior = await sum();
  for (const action of ["archive", "restore", "hide", "unhide", "hide"])
    assert.equal((await op(action)).status, 200);
  const confirm = { confirm: true, password: site.credentials.password };
  assert.equal((await op("remove", confirm)).status, 403);
  process.env.QP_SUPER_ADMIN_ID = String(
    (
      await site.db
        .prepare("SELECT id FROM admins WHERE username=?")
        .get(site.credentials.username)
    ).id,
  );
  assert.equal(
    (await op("remove", { ...confirm, password: "wrong" })).status,
    403,
  );
  assert.equal((await op("remove", confirm)).status, 200);
  assert.equal((await admin("admin/orders/" + id)).status, 404);
  assert.deepEqual(await a("orders"), history);
  assert.equal(await sum(), prior);
  assert.equal((await op("unhide")).status, 409);
});
test("Distance-based delivery promos stay available until route pricing, without bypassing eligibility", async (t) => {
  const real = global.fetch;
  t.mock.method(global, "fetch", (url, ...args) =>
    String(url).startsWith("https://routes.googleapis.com/")
      ? Response.json({ routes: [{ distanceMeters: 2460, duration: "360s" }] })
      : real(url, ...args),
  );
  const a = client(),
    admin = client();
  await a("customer/register", register);
  await admin("admin/login", site.credentials);
  const cfg = (await a("menu")).data.restaurant;
  await require("../server/services/settings").write({
    ...cfg,
    fee: 0,
    perKm: 1000,
    maxMeters: 3000,
  });
  const code = "YOL";
  assert.equal(
    (
      await admin("admin/catalog", {
        action: "promo",
        code,
        type: "free_delivery",
        value: 0,
        minimum: 0,
        public_announcement: true,
      })
    ).status,
    200,
  );
  const offer = (await a("promo/quote", { ...b, code })).data.selected;
  assert.equal(offer.message, undefined);
  assert.equal(offer.promo.type, "free_delivery");
  const q = (await a("delivery/quote", { ...b, promo: code })).data;
  assert.equal(q.base, 2460);
  assert.equal(q.fee, 0);
  const placed = await a("orders", {
    ...b,
    promo: code,
    deliveryQuote: q,
    key: crypto.randomUUID(),
    total: 45000,
  });
  assert.equal(placed.status, 201);
  const other = client();
  await other("customer/register", register);
  assert.deepEqual((await other("orders")).data, []);
  assert.ok((await other("promo/quote", { ...b, code })).data.selected.message);
  assert.equal(
    (await other("delivery/quote", { ...b, promo: code })).status,
    400,
  );
});
